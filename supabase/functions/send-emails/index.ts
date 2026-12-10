// supabase/functions/send-emails/index.ts
//
// CRON — drains due da_email_sequences rows and sends them via Postmark. PRD §5.6.
// Scheduled hourly by pg_cron (migration 029) which calls this URL via pg_net
// with Authorization: Bearer <CRON_SECRET>.
//
// POST {} (Bearer CRON_SECRET) -> { processed, sent, failed }
//
// Most rows belong to a booking. Rows carrying product_sale_id instead
// (sellable items, migration 044 — product_purchase_confirmation to the buyer,
// and product_sale_notification to the trainer, migration 071) resolve via
// da_product_sales → product + franchisee + customer, and render the code
// templates.
//
// For each pending row due now: load booking + customer + course + franchisee,
// render the template — da_email_templates row (HQ-editable blocks, migrations
// 030/031) when one exists, else the code fallback in templates.ts — and POST
// to Postmark with open tracking + a signed List-Unsubscribe. Marketing rows
// for opted-out customers are cancelled, not sent. Success → status='sent'
// (+ provider_message_id for webhook correlation); failure → status='failed'
// + activity row (HQ resends manually — no auto retry).

// deno-lint-ignore-file no-explicit-any

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import {
  buildVatBlockHtml,
  buildServiceBlockHtml,
  buildServiceBlockText,
  buildBookingLinkHtml,
  buildBookingLinkText,
  bookingReplyTo,
  buildExtrasBlockHtml,
  buildExtrasBlockText,
  renderTemplate,
  type TemplateContext,
} from './templates.ts';
import { renderBlocks, fillMerge, type EmailBlock } from '../_shared/emailBlocks.ts';
import { buildUnsubscribeUrl } from '../_shared/unsubscribeToken.ts';
import { processBroadcast } from '../_shared/broadcastSender.ts';
import { logSystem } from '../_shared/log.ts';
import { heardAboutLabel } from '../_shared/bookerExtras.ts';
import { checkEmailHealth } from './health.ts';
import { RECOVERY_DELAY_MINUTES, newResumeToken, recoverySkipReason } from './recovery.ts';
import {
  buildOrderBlock,
  orderIsCancelled,
  orderSeatsNeeded,
  orderTotalPence,
  orderVat,
  type OrderLineView,
} from './order.ts';
import { isOrderLead, lineNumber, type OrderItemSnapshot } from '../_shared/basket.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/**
 * The "Where" line: venue name, then the street address and postcode when the
 * franchisee has entered them, so a customer can find the place (TRI-0026).
 * Parts already contained in the name are not repeated.
 */
function venueLine(
  ci:
    | {
        venue_name?: string | null;
        venue_address?: string | null;
        venue_postcode?: string | null;
      }
    | null
    | undefined,
): string {
  const parts: string[] = [];
  for (const raw of [ci?.venue_name, ci?.venue_address, ci?.venue_postcode]) {
    const p = (raw ?? '').trim();
    if (!p) continue;
    if (parts.some((q) => q.toLowerCase().includes(p.toLowerCase()))) continue;
    parts.push(p);
  }
  return parts.join(', ');
}

/** Public booking site, where the /book/:token page lives. */
const BOOKING_SITE = 'https://booking.daisyfirstaid.com';

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function formatDate(d: string | null): string {
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(Date.UTC(y, m - 1, day)));
  } catch {
    return d;
  }
}

async function sendViaPostmark(
  token: string,
  from: string,
  to: string,
  replyTo: string | null,
  subject: string,
  html: string,
  text: string,
  metadata?: Record<string, string>,
  unsubscribeUrl?: string,
  messageStream = 'outbound',
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  try {
    const res = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Postmark-Server-Token': token,
      },
      body: JSON.stringify({
        // Display name matters: without it, Postmark's sender-signature name
        // (a person) shows as the sender. Customers should see the brand.
        From: `Daisy First Aid <${from}>`,
        To: to,
        ReplyTo: replyTo ?? undefined,
        Subject: subject,
        HtmlBody: html,
        TextBody: text,
        TrackOpens: true,
        Metadata: metadata,
        Headers: unsubscribeUrl
          ? [
              { Name: 'List-Unsubscribe', Value: `<${unsubscribeUrl}>` },
              // RFC 8058 one-click: mail apps POST to the link, which acts at
              // once; a plain visit only shows a button (unsubscribe fn).
              { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' },
            ]
          : undefined,
        // Marketing (journey) mail goes on the 'broadcasts' stream per Postmark
        // policy; transactional stays on 'outbound'.
        MessageStream: messageStream,
      }),
    });
    if (res.ok) {
      const body = (await res.json().catch(() => ({}))) as { MessageID?: string };
      return { ok: true, messageId: body.MessageID };
    }
    const body = await res.text();
    return { ok: false, error: `Postmark ${res.status}: ${body.slice(0, 200)}` };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
  const authHeader = req.headers.get('Authorization') ?? req.headers.get('authorization') ?? '';
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice('bearer '.length).trim()
    : '';
  if (!cronSecret || token !== cronSecret) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const postmarkToken = Deno.env.get('POSTMARK_SERVER_TOKEN') ?? '';
  const fromEmail = Deno.env.get('POSTMARK_FROM_EMAIL') ?? 'bookings@team.daisyfirstaid.com';
  if (!supabaseUrl || !serviceRoleKey) return jsonResponse({ error: 'Server misconfigured' }, 500);
  if (!postmarkToken) return jsonResponse({ error: 'POSTMARK_SERVER_TOKEN not set' }, 500);
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

  // HQ-editable templates (migrations 030/031) — one load per invocation.
  // Keys without a row fall back to the code templates in templates.ts.
  const templatesRes = await admin
    .from('da_email_templates')
    .select('template_key, subject, preheader, blocks, is_marketing');
  if (templatesRes.error) {
    console.error('send-emails: template load failed', templatesRes.error);
    return jsonResponse({ error: 'Could not load templates' }, 500);
  }
  const dbTemplates = new Map<string, any>(
    (templatesRes.data ?? []).map((t: any) => [t.template_key, t]),
  );

  // Global opt-out set (da_email_suppressions) — checked for marketing sends
  // alongside the per-customer flag (covers unsubs that came in via list links
  // or spam complaints before the customer row existed).
  const suppressionsRes = await admin.from('da_email_suppressions').select('email');
  if (suppressionsRes.error) {
    console.error('send-emails: suppression load failed', suppressionsRes.error);
    return jsonResponse({ error: 'Could not load suppressions' }, 500);
  }
  const suppressed = new Set<string>(
    (suppressionsRes.data ?? []).map((r: any) => (r.email as string).toLowerCase()),
  );

  let sent = 0;
  let failed = 0;
  let cancelled = 0;
  let processed = 0;

  // Drain until empty (bounded): re-select each page since every processed row
  // leaves 'pending'. The old single limit(100) silently lagged on busy days.
  const PAGE_SIZE = 100;
  const MAX_PAGES = 10;
  for (let page = 0; page < MAX_PAGES; page++) {
    const due = await admin
      .from('da_email_sequences')
      .select('id, template_key, customer_id, booking_id, product_sale_id')
      .eq('status', 'pending')
      .lte('scheduled_for', new Date().toISOString())
      .order('scheduled_for', { ascending: true })
      .limit(PAGE_SIZE);
    if (due.error) {
      console.error('send-emails: select failed', due.error);
      return jsonResponse({ error: 'Could not load the queue' }, 500);
    }
    const rows = (due.data ?? []) as any[];
    if (rows.length === 0) break;
    processed += rows.length;
    if (page === MAX_PAGES - 1 && rows.length === PAGE_SIZE) {
      await logSystem(admin, {
        level: 'warn',
        source: 'send-emails',
        message: `queue not fully drained after ${MAX_PAGES * PAGE_SIZE} rows — backlog building`,
      });
    }

    for (const row of rows) {
      try {
        // --- Product-sale rows (migration 044) -----------------------------
        // A sellable-item purchase has no booking, so it resolves via
        // da_product_sales → product + franchisee + customer instead. Handled
        // first and separately; the booking join below would find nothing.
        if (row.product_sale_id) {
          const sale = await admin
            .from('da_product_sales')
            .select(
              `id, quantity, total_pence, delivery_address,
               product:da_products ( name, kind, fulfilment_url, fulfilment_notes ),
               franchisee:da_franchisees ( name, email, booking_email_message ),
               customer:da_customers ( first_name, last_name, email, phone )`,
            )
            .eq('id', row.product_sale_id)
            .maybeSingle();
          if (sale.error || !sale.data) throw new Error('product sale load failed');
          const s = sale.data as any;

          // product_sale_notification (migration 071) is the trainer's alert
          // for a standalone shop order and goes to the franchisee; the
          // purchase confirmation goes to the buyer.
          const toFranchisee = row.template_key === 'product_sale_notification';
          const recipient = toFranchisee ? s.franchisee?.email : s.customer?.email;
          if (!recipient) throw new Error('no recipient email');

          // Both keys are transactional — never suppressed, and never sent on
          // the broadcasts stream.
          const saleCtx: TemplateContext = {
            first_name: s.customer?.first_name ?? 'there',
            customer_name: `${s.customer?.first_name ?? ''} ${s.customer?.last_name ?? ''}`.trim(),
            template_name: s.product?.name ?? 'your order',
            event_date: '',
            start_time: '',
            venue: '',
            franchisee_name: s.franchisee?.name ?? 'Daisy First Aid',
            franchisee_email: s.franchisee?.email ?? '',
            booking_reference: '',
            // The trainer's alert carries no unsubscribe: the buyer's link
            // would unsubscribe the buyer, and the alert must not be turned off.
            unsubscribe_url: toFranchisee ? '' : await buildUnsubscribeUrl(row.customer_id),
            product_name: s.product?.name ?? 'your order',
            product_quantity: String(s.quantity ?? 1),
            // Decides the access wording: e-learning access is arranged by
            // hand, so the buyer is told details follow separately (F8).
            product_kind: s.product?.kind ?? 'physical',
            fulfilment_url: s.product?.fulfilment_url ?? '',
            fulfilment_notes: s.product?.fulfilment_notes ?? '',
            // The franchisee's own message, if they have written one (G2).
            // Blank on the trainer's alert: they wrote it.
            booking_email_message: toFranchisee ? '' : (s.franchisee?.booking_email_message ?? ''),
            // Trainer's alert only: who bought, and what they paid.
            customer_email: toFranchisee ? (s.customer?.email ?? '') : '',
            customer_phone: toFranchisee ? (s.customer?.phone ?? '') : '',
            // TRI-0084: where to post a physical item bought on its own.
            delivery_address: s.delivery_address ?? '',
            amount_paid: toFranchisee
              ? `£${(Math.round(s.total_pence ?? 0) / 100).toFixed(2)}`
              : '',
          };

          const saleTmpl = renderTemplate(row.template_key, saleCtx);
          if (!saleTmpl) throw new Error(`no template for key ${row.template_key}`);

          const saleResult = await sendViaPostmark(
            postmarkToken,
            fromEmail,
            recipient,
            toFranchisee ? null : (s.franchisee?.email ?? null),
            saleTmpl.subject,
            saleTmpl.html,
            saleTmpl.text,
            { sequence_id: row.id, template_key: row.template_key },
            saleCtx.unsubscribe_url || undefined,
            'outbound',
          );
          if (!saleResult.ok) throw new Error(saleResult.error ?? 'Postmark send failed');

          await admin
            .from('da_email_sequences')
            .update({
              status: 'sent',
              sent_at: new Date().toISOString(),
              provider_message_id: saleResult.messageId ?? null,
            })
            .eq('id', row.id);
          sent++;
          continue;
        }

        // Load booking → customer, course instance + template, franchisee.
        const booking = await admin
          .from('da_bookings')
          .select(
            `id, booking_reference, booking_status, payment_status, total_price_pence, quantity, discount_code, service_address, parking_notes,
           attendee_details, heard_about, heard_about_other,
           created_at, customer_id, course_instance_id, resume_token, order_id, order_items,
           booked_first_name, booked_last_name,
           customer:da_customers ( first_name, last_name, email, marketing_opt_out ),
           course_instance:da_course_instances (
             event_date, start_time, venue_name, venue_address, venue_postcode, status,
             joining_details, spots_remaining, booking_token,
             template:da_course_templates ( name )
           ),
           ticket_type:da_ticket_types ( name, vat_rate, vat_exclusive, seats_consumed ),
           franchisee:da_franchisees ( name, business_name, email, booking_email_message, vat_number, stripe_connected )`,
          )
          .eq('id', row.booking_id)
          .maybeSingle();
        if (booking.error || !booking.data) throw new Error('booking load failed');
        const b = booking.data as any;

        // B6 basket (migration 068): a multi-line order's emails are queued on
        // its lead line only, and speak for every line and shop item in it.
        let orderLines: OrderLineView[] = [];
        let orderItems: OrderItemSnapshot[] = [];
        if (b.order_id) {
          const ol = await admin
            .from('da_bookings')
            .select(
              `id, booking_reference, quantity, total_price_pence, booking_status,
               ticket_type:da_ticket_types ( name, vat_rate, seats_consumed )`,
            )
            .eq('order_id', b.order_id);
          if (ol.error) throw new Error('order lines load failed');
          const raw = (ol.data ?? []) as any[];
          const leadRef =
            raw.find((l) => l.id === b.order_id)?.booking_reference ?? b.booking_reference;
          orderLines = raw
            .sort(
              (x, y) =>
                lineNumber(x.booking_reference, leadRef) - lineNumber(y.booking_reference, leadRef),
            )
            .map((l) => ({
              booking_reference: l.booking_reference,
              quantity: l.quantity ?? 1,
              total_price_pence: l.total_price_pence ?? 0,
              booking_status: l.booking_status,
              ticket_name: l.ticket_type?.name ?? 'Ticket',
              seats_consumed: l.ticket_type?.seats_consumed ?? 1,
              vat_rate: l.ticket_type?.vat_rate ?? null,
            }));
          orderItems = Array.isArray(b.order_items) ? (b.order_items as OrderItemSnapshot[]) : [];
        }
        const isOrder = orderLines.length > 0;

        // Abandoned checkout recovery (migration 066). The booking is cancelled
        // by definition, so this runs before the lifecycle gate, with its own
        // guards checked at send time. Any "no" cancels the row for good.
        let resumeUrl = '';
        if (row.template_key === 'checkout_recovery') {
          const others = await admin
            .from('da_bookings')
            .select('id, payment_status, created_at, order_id')
            .eq('customer_id', b.customer_id)
            .eq('course_instance_id', b.course_instance_id)
            .neq('id', row.booking_id);
          if (others.error) throw new Error('recovery: other bookings load failed');
          // The other lines of this same abandoned order are not "another
          // booking": they were written a moment after the lead.
          const otherRows = ((others.data ?? []) as any[]).filter(
            (o) => !b.order_id || o.order_id !== b.order_id,
          );
          const hasOtherBooking = otherRows.some(
            (o) =>
              o.payment_status !== 'failed' ||
              new Date(o.created_at).getTime() > new Date(b.created_at).getTime(),
          );
          let alreadyNudged = false;
          if (otherRows.length > 0) {
            const nudged = await admin
              .from('da_email_sequences')
              .select('id')
              .eq('template_key', 'checkout_recovery')
              .eq('status', 'sent')
              .in(
                'booking_id',
                otherRows.map((o) => o.id),
              )
              .limit(1);
            if (nudged.error) throw new Error('recovery: nudge history load failed');
            alreadyNudged = (nudged.data ?? []).length > 0;
          }
          const email = (b.customer?.email ?? '').toLowerCase();
          const skip = recoverySkipReason(
            {
              paymentStatus: b.payment_status,
              courseStatus: b.course_instance?.status ?? null,
              eventDate: b.course_instance?.event_date ?? null,
              startTime: b.course_instance?.start_time ?? null,
              spotsRemaining: b.course_instance?.spots_remaining ?? 0,
              seatsNeeded: isOrder
                ? orderSeatsNeeded(orderLines)
                : (b.quantity ?? 1) * (b.ticket_type?.seats_consumed ?? 1),
              stripeConnected: b.franchisee?.stripe_connected === true,
              suppressed: b.customer?.marketing_opt_out === true || suppressed.has(email),
              hasOtherBooking,
              alreadyNudged,
            },
            new Date(),
          );
          if (skip || !b.resume_token || !b.course_instance?.booking_token) {
            await admin.from('da_email_sequences').update({ status: 'cancelled' }).eq('id', row.id);
            await logSystem(admin, {
              level: 'info',
              source: 'send-emails',
              entityType: 'booking',
              entityId: row.booking_id,
              message: `checkout recovery not sent for ${b.booking_reference}: ${skip ?? 'no resume link'}`,
            });
            cancelled++;
            continue;
          }
          resumeUrl = `${BOOKING_SITE}/book/${encodeURIComponent(b.course_instance.booking_token)}?resume=${encodeURIComponent(b.resume_token)}`;
        }

        // Lifecycle gate: a cancelled booking (or a cancelled class) must not
        // keep emailing the customer — without this, the "class starts in 1
        // hour" reminder and a year of recaps still fired after cancellation.
        // Cancel the row (mirrors the suppression path) rather than failing it.
        // An order counts as cancelled only once every line is.
        const bookingCancelled = isOrder
          ? orderIsCancelled(orderLines)
          : b.booking_status === 'cancelled';
        if (
          row.template_key !== 'checkout_recovery' &&
          (bookingCancelled || b.course_instance?.status === 'cancelled')
        ) {
          await admin.from('da_email_sequences').update({ status: 'cancelled' }).eq('id', row.id);
          cancelled++;
          continue;
        }

        // new_booking_notification goes to the franchisee; everything else to the customer.
        const toFranchisee = row.template_key === 'new_booking_notification';
        const recipient = toFranchisee ? b.franchisee?.email : b.customer?.email;
        if (!recipient) throw new Error('no recipient email');

        const dbTemplate = dbTemplates.get(row.template_key);

        // The order block rides on the confirmation and the franchisee alert.
        const wantsOrderBlock =
          isOrder &&
          (row.template_key === 'booking_confirmation' ||
            row.template_key === 'new_booking_notification');
        const orderBlock = wantsOrderBlock
          ? buildOrderBlock(orderLines, orderItems, toFranchisee ? 'franchisee' : 'customer')
          : { html: '', text: '' };
        const orderVatFigures = isOrder
          ? orderVat([
              ...orderLines
                .filter((l) => l.booking_status !== 'cancelled')
                .map((l) => ({ grossPence: l.total_price_pence, vatRate: l.vat_rate })),
              ...orderItems.map((i) => ({
                grossPence: i.unit_price_pence * i.quantity,
                vatRate: i.vat_rate,
              })),
            ])
          : null;

        // Suppression: opted-out customers get no marketing emails. Their queued
        // marketing rows are cancelled (not failed); transactional still sends.
        // Keys without a DB row are the transactional set — never suppressed.
        if (
          !toFranchisee &&
          dbTemplate?.is_marketing &&
          (b.customer?.marketing_opt_out || suppressed.has(recipient.toLowerCase()))
        ) {
          await admin.from('da_email_sequences').update({ status: 'cancelled' }).eq('id', row.id);
          cancelled++;
          continue;
        }

        const ctx: TemplateContext = {
          // Migration 074: this booking's own name, not the contact's latest.
          first_name: b.booked_first_name || b.customer?.first_name || 'there',
          customer_name: `${b.booked_first_name || b.customer?.first_name || ''} ${
            b.booked_last_name || b.customer?.last_name || ''
          }`.trim(),
          template_name: b.course_instance?.template?.name ?? 'your class',
          event_date: formatDate(b.course_instance?.event_date ?? null),
          start_time: (b.course_instance?.start_time ?? '').slice(0, 5),
          venue: venueLine(b.course_instance),
          // Migration 064: per-class joining details (venue sign-in, parking,
          // Zoom link). Rendered on the confirmation, both reminders and the
          // course-updated email; blank everywhere else.
          joining_details: b.course_instance?.joining_details ?? '',
          resume_url: resumeUrl,
          franchisee_name: b.franchisee?.name ?? 'Daisy First Aid',
          franchisee_email: b.franchisee?.email ?? '',
          booking_reference: b.booking_reference,
          // Never on the trainer's own alert: it is the CUSTOMER's signed link,
          // so a trainer clicking Unsubscribe (or their mail app's button,
          // via List-Unsubscribe) would unsubscribe their customer.
          unsubscribe_url: toFranchisee ? '' : await buildUnsubscribeUrl(row.customer_id),
          // Franchisee alert only: what was paid, for what, with any code —
          // so the alert is actionable without opening the portal (Feola,
          // Hannah, launch week).
          amount_paid: toFranchisee
            ? isOrder
              ? [
                  `£${(orderTotalPence(orderLines, orderItems) / 100).toFixed(2)}` +
                    (b.payment_status === 'pending' ? ' (awaiting payment)' : ''),
                  'see the order below',
                  b.discount_code ? `code ${b.discount_code}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : [
                  `£${(Math.round(b.total_price_pence ?? 0) / 100).toFixed(2)}` +
                    (b.payment_status === 'pending' ? ' (awaiting payment)' : ''),
                  b.quantity > 1
                    ? `${b.quantity} × ${b.ticket_type?.name ?? 'places'}`
                    : (b.ticket_type?.name ?? ''),
                  b.discount_code ? `code ${b.discount_code}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
            : '',
          order_block_html: orderBlock.html,
          order_block_text: orderBlock.text,
          // The franchisee's own message (G2), rendered by the code
          // booking_confirmation template. It is deliberately blank on
          // new_booking_notification: that one goes TO the franchisee, who
          // wrote the message in the first place.
          //
          // NOTE: booking_confirmation has no da_email_templates row (migration
          // 031 seeds only the marketing journey), so the code template below
          // is what actually runs. If HQ ever authors a block set for this key,
          // renderBlocks takes over and the message would need a block of its
          // own — it is not a {{merge}} field, by design (free customer-visible
          // text must be escaped, not substituted).
          booking_email_message: toFranchisee ? '' : (b.franchisee?.booking_email_message ?? ''),
          // VAT receipt block (migration 055) — only when the ticket carries a
          // VAT rate. Lets business customers reclaim without chasing invoices.
          // Private/home/workplace booking (migration 058): the franchisee alert
          // carries the customer's class address + parking so the trainer knows
          // where to go. Franchisee alert only; empty for public venue classes
          // and never on the customer-facing confirmation.
          service_block_html: toFranchisee
            ? buildServiceBlockHtml(b.service_address, b.parking_notes)
            : '',
          service_block_text: toFranchisee
            ? buildServiceBlockText(b.service_address, b.parking_notes)
            : '',
          // November batch (migration 073): trainer-only, never on the
          // customer's own emails.
          extras_block_html: toFranchisee
            ? buildExtrasBlockHtml(
                b.attendee_details,
                heardAboutLabel(b.heard_about, b.heard_about_other),
              )
            : '',
          extras_block_text: toFranchisee
            ? buildExtrasBlockText(
                b.attendee_details,
                heardAboutLabel(b.heard_about, b.heard_about_other),
              )
            : '',
          // TRI-0089: a link into the portal, never the customer's details.
          booking_link_html: toFranchisee ? buildBookingLinkHtml(row.booking_id) : '',
          booking_link_text: toFranchisee ? buildBookingLinkText(row.booking_id) : '',
          vat_block_html: toFranchisee
            ? ''
            : isOrder
              ? orderVatFigures
                ? buildVatBlockHtml({
                    totalPricePence: null,
                    vatRate: null,
                    businessName: b.franchisee?.business_name ?? b.franchisee?.name ?? '',
                    vatNumber: b.franchisee?.vat_number ?? null,
                    bookingReference: b.booking_reference,
                    order: orderVatFigures,
                  })
                : ''
              : buildVatBlockHtml({
                  totalPricePence: b.total_price_pence,
                  vatRate: b.ticket_type?.vat_rate ?? null,
                  businessName: b.franchisee?.business_name ?? b.franchisee?.name ?? '',
                  vatNumber: b.franchisee?.vat_number ?? null,
                  bookingReference: b.booking_reference,
                }),
        };

        let tmpl: { subject: string; html: string; text: string } | null;
        if (dbTemplate) {
          const rendered = renderBlocks(
            (dbTemplate.blocks ?? []) as EmailBlock[],
            ctx,
            dbTemplate.preheader ?? undefined,
          );
          tmpl = { subject: fillMerge(dbTemplate.subject, ctx), ...rendered };
        } else {
          tmpl = renderTemplate(row.template_key, ctx);
        }
        if (!tmpl) throw new Error(`no template for key ${row.template_key}`);

        const replyTo = bookingReplyTo(toFranchisee, b.customer?.email, b.franchisee?.email);
        const result = await sendViaPostmark(
          postmarkToken,
          fromEmail,
          recipient,
          replyTo,
          tmpl.subject,
          tmpl.html,
          tmpl.text,
          { sequence_id: row.id, template_key: row.template_key },
          ctx.unsubscribe_url,
          dbTemplate?.is_marketing ? 'broadcasts' : 'outbound',
        );

        if (result.ok) {
          await admin
            .from('da_email_sequences')
            .update({
              status: 'sent',
              sent_at: new Date().toISOString(),
              provider_message_id: result.messageId ?? null,
            })
            .eq('id', row.id);
          sent++;
        } else {
          throw new Error(result.error ?? 'Postmark send failed');
        }
      } catch (err) {
        failed++;
        await admin.from('da_email_sequences').update({ status: 'failed' }).eq('id', row.id);
        await admin
          .from('da_activities')
          .insert({
            actor_type: 'system',
            actor_id: null,
            entity_type: 'email_sequence',
            entity_id: row.id,
            action: 'email_failed',
            metadata: { template_key: row.template_key, error: String(err).slice(0, 300) },
            description: `Email ${row.template_key} failed to send`,
          })
          .then((r: { error: unknown }) => {
            if (r.error) console.error('email_failed activity insert failed', r.error);
          });
      }
    }
  }

  // --- Expire stale pending checkouts (migration 035) ------------------------
  // create-checkout-session sets expires_at to 31 minutes (Stripe's default
  // would otherwise be 24 HOURS), so anything still 'pending' at 35+ minutes
  // was abandoned. Release its seat hold and close the booking
  // (payment failed, booking cancelled) so spots go back on sale.
  const stale = await admin
    .from('da_bookings')
    .select(
      'id, booking_reference, course_instance_id, reserved_seats, customer_id, stripe_checkout_session_id, order_id',
    )
    .eq('payment_status', 'pending')
    .not('reserved_seats', 'is', null)
    .lt('created_at', new Date(Date.now() - 35 * 60_000).toISOString());
  if (stale.error) {
    console.error('send-emails: stale pending select failed', stale.error);
    await logSystem(admin, {
      level: 'error',
      source: 'send-emails',
      message: `expiry sweep skipped — stale pending select failed: ${stale.error.message}`,
    });
  } else {
    for (const b of (stale.data ?? []) as any[]) {
      // CLAIM FIRST, release after: atomically flip pending → failed/cancelled
      // (clearing reserved_seats) and only release the hold when we actually
      // won the row. Releasing first raced the webhook — a payment landing in
      // that window kept its booking but lost its seats (oversell).
      const close = await admin
        .from('da_bookings')
        .update({ payment_status: 'failed', booking_status: 'cancelled', reserved_seats: null })
        .eq('id', b.id)
        .eq('payment_status', 'pending')
        .select('id');
      if (close.error) {
        await logSystem(admin, {
          level: 'error',
          source: 'send-emails',
          entityType: 'booking',
          entityId: b.id,
          message: `expiry close failed for booking ${b.booking_reference}`,
          context: { error: close.error.message },
        });
        continue;
      }
      if (!close.data || close.data.length === 0) {
        // Webhook won the race — booking was finalised between select and
        // claim. Its hold is the real decrement now; nothing to release.
        continue;
      }
      // Queue the one recovery email (migration 066), for online checkouts
      // only. Guards run again at send time. Never lets the sweep fail. A
      // basket order gets ONE, on its lead line, whose resume link restores
      // every line (B6); its other lines just release their places.
      if (b.stripe_checkout_session_id && b.customer_id && isOrderLead(b)) {
        try {
          const tok = await admin
            .from('da_bookings')
            .update({ resume_token: newResumeToken() })
            .eq('id', b.id)
            .select('id');
          if (tok.error) throw new Error(tok.error.message);
          const q = await admin.from('da_email_sequences').insert({
            customer_id: b.customer_id,
            booking_id: b.id,
            template_key: 'checkout_recovery',
            sequence_day: 0,
            scheduled_for: new Date(Date.now() + RECOVERY_DELAY_MINUTES * 60_000).toISOString(),
            status: 'pending',
          });
          // 23505 = already queued (unique per booking): fine.
          if (q.error && q.error.code !== '23505') throw new Error(q.error.message);
        } catch (err) {
          await logSystem(admin, {
            level: 'warn',
            source: 'send-emails',
            entityType: 'booking',
            entityId: b.id,
            message: `checkout recovery not queued for ${b.booking_reference}`,
            context: { error: String(err).slice(0, 300) },
          });
        }
      }
      const rel = await admin.rpc('release_spots', {
        instance_id: b.course_instance_id,
        seats: b.reserved_seats,
      });
      if (rel.error) {
        // Booking is closed but the seats didn't go back on sale — loud error;
        // rerunning won't retry (reserved_seats cleared), so HQ must act.
        await logSystem(admin, {
          level: 'error',
          source: 'send-emails',
          entityType: 'booking',
          entityId: b.id,
          message: `HOLD NOT RELEASED for expired booking ${b.booking_reference} — ${b.reserved_seats} seat(s) stuck; add them back on the course`,
          context: { error: rel.error.message, course_instance_id: b.course_instance_id },
        });
      } else {
        await logSystem(admin, {
          level: 'info',
          source: 'send-emails',
          entityType: 'booking',
          entityId: b.id,
          message: `expired abandoned checkout ${b.booking_reference}, released ${b.reserved_seats} seat(s)`,
        });
      }
    }
  }

  // --- One-off broadcasts: drain due scheduled ones + resume any stuck run ---
  // (status 'sending' with no progress for 10+ minutes = a crashed/timed-out
  // invocation; processBroadcast only touches 'pending' recipients, so
  // resuming is safe).
  let broadcastsProcessed = 0;
  const dueBroadcasts = await admin
    .from('da_email_broadcasts')
    .select('id, status, scheduled_for, updated_at')
    .or(
      `and(status.eq.scheduled,scheduled_for.lte.${new Date().toISOString()}),` +
        `and(status.eq.sending,updated_at.lt.${new Date(Date.now() - 10 * 60 * 1000).toISOString()})`,
    );
  if (dueBroadcasts.error) {
    console.error('send-emails: broadcast select failed', dueBroadcasts.error);
  } else {
    for (const b of (dueBroadcasts.data ?? []) as any[]) {
      try {
        await processBroadcast(admin, postmarkToken, fromEmail, b.id);
        broadcastsProcessed++;
      } catch (err) {
        console.error(`send-emails: broadcast ${b.id} failed`, err);
        await admin
          .from('da_activities')
          .insert({
            actor_type: 'system',
            actor_id: null,
            entity_type: 'email_broadcast',
            entity_id: b.id,
            action: 'broadcast_failed',
            metadata: { error: String(err).slice(0, 300) },
            description: 'Scheduled broadcast failed to send',
          })
          .then((r: { error: unknown }) => {
            if (r.error) console.error('broadcast_failed activity insert failed', r.error);
          });
      }
    }
  }

  // Delivery health snapshot + escalation (migration 057) — never throws.
  const health = await checkEmailHealth(admin);

  // Heartbeat: one info row per run — the HQ dashboard's cron-staleness tile
  // reads the newest of these.
  await logSystem(admin, {
    level: 'info',
    source: 'send-emails',
    message: 'run complete',
    context: { processed, sent, failed, cancelled, broadcasts: broadcastsProcessed, health },
  });

  return jsonResponse({ processed, sent, failed, cancelled, broadcasts: broadcastsProcessed }, 200);
});
