// Email templates for the send-emails cron. One entry per da_email_sequences
// template_key (migration 044). Variables are filled with simple {{mustache}}
// substitution. PLACEHOLDER COPY: the structure, subjects and variables are
// final; the body wording is sensible-default and is replaced verbatim with
// Jenni's real Kartra copy when provided (docs/M3-email-journey.md).

export interface TemplateContext {
  first_name: string;
  customer_name: string;
  template_name: string;
  event_date: string; // already formatted for display
  start_time: string;
  venue: string;
  franchisee_name: string;
  franchisee_email: string;
  booking_reference: string;
  unsubscribe_url: string;
  /**
   * Composed payment summary for the franchisee alert, e.g.
   * "£90.00 · 2 × Couples · code SAVE10". Empty for customer-facing keys.
   */
  amount_paid?: string;
  // Sellable items (migration 044) — set only for product_purchase_confirmation,
  // which resolves via da_product_sales rather than a booking.
  product_name?: string;
  product_quantity?: string;
  /**
   * product_sale_notification only (migration 071): the buyer's contact
   * details for the trainer's alert, so they can set the buyer up without
   * opening the portal. Free text, escaped at render time.
   */
  customer_email?: string;
  customer_phone?: string;
  /**
   * Product-sale keys only (migration 072, TRI-0084): the UK delivery address
   * Stripe collected for a physical item bought on its own, one line per
   * address line. Empty when none was collected. Escaped at render time.
   */
  delivery_address?: string;
  /**
   * da_products.kind for the purchased item. Decides whether the buyer is told
   * their access details follow separately (e-learning) or that their
   * instructor will be in touch (physical). Missing = treated as physical.
   */
  product_kind?: string;
  /** E-learning access link. Empty string for physical products. */
  fulfilment_url?: string;
  fulfilment_notes?: string;
  /**
   * The franchisee's own message (migration 046, G2), rendered in its own
   * block on the confirmation emails. Empty string when they have not set one.
   *
   * NOT a {{mustache}} variable: it is customer-visible free text, so it is
   * escaped and inserted as markup rather than substituted into a template
   * string, which would let an apostrophe or angle bracket break the HTML.
   */
  booking_email_message?: string;
  /** Per-class joining details (migration 064): sign-in, parking, Zoom link. */
  joining_details?: string;
  /**
   * Pre-rendered VAT receipt block (migration 055). Built in index.ts from the
   * booking's ticket + franchisee; empty string when the ticket has no VAT
   * rate. Already-escaped HTML, appended after the franchisee message.
   */
  vat_block_html?: string;
  /**
   * Pre-rendered "where the class runs" block for the franchisee's new-booking
   * alert (migration 058): the customer's address and any parking/access notes
   * for a private/home/workplace booking. Built in index.ts, already escaped;
   * empty string for public venue classes. HTML and plain-text variants.
   */
  service_block_html?: string;
  service_block_text?: string;
  /**
   * November batch (migration 073): "Who's coming" and "Heard about us" for
   * the franchisee's new-booking alert. Built in index.ts, already escaped;
   * empty when the booker gave neither.
   */
  extras_block_html?: string;
  extras_block_text?: string;
  /**
   * new_booking_notification only (TRI-0089): a link straight to the booking
   * in the portal, so the trainer gets to the customer's contact details in
   * one click. The details themselves never go in the email.
   */
  booking_link_html?: string;
  booking_link_text?: string;
  /**
   * checkout_recovery only (migration 066): the class's /book/:token page with
   * ?resume=<token>, which re-fills the customer's details. Built in index.ts.
   */
  resume_url?: string;
  /**
   * B6 basket (migration 068): the "Your order" block listing every ticket line
   * and shop item, built in index.ts (order.ts) and already escaped. Set only
   * on booking_confirmation and new_booking_notification for a multi-line
   * order; empty for a plain single booking, whose emails are unchanged.
   */
  order_block_html?: string;
  order_block_text?: string;
}

/**
 * "Where the class runs" block for the franchisee's new-booking alert
 * (migration 058). A private/home/workplace booking carries the customer's
 * address and optional parking notes; a trainer needs both to turn up. Returns
 * an empty string when there is no address (public venue class), so callers can
 * concatenate it unconditionally. Customer free text is escaped.
 */
export function buildServiceBlockHtml(
  address: string | null | undefined,
  parking: string | null | undefined,
): string {
  const addr = (address ?? '').trim();
  if (!addr) return '';
  const park = (parking ?? '').trim();
  const parkLine = park ? `<br/><strong>Parking / access:</strong> ${escapeHtml(park)}` : '';
  return `<p><strong>Class address:</strong> ${escapeHtml(addr)}${parkLine}</p>`;
}

/**
 * "Who's coming" and "Heard about us" for the franchisee's new-booking alert
 * (migration 073). Empty when the booker gave neither. Customer free text is
 * escaped and keeps its line breaks.
 */
export function buildExtrasBlockHtml(
  attendeeDetails: string | null | undefined,
  heardAbout: string,
): string {
  const who = (attendeeDetails ?? '').trim();
  const parts: string[] = [];
  if (who) {
    parts.push(`<strong>Who's coming:</strong><br/>${escapeHtml(who).split('\n').join('<br/>')}`);
  }
  if (heardAbout) parts.push(`<strong>Heard about us:</strong> ${escapeHtml(heardAbout)}`);
  return parts.length ? `<p>${parts.join('<br/>')}</p>` : '';
}

/**
 * Reply-To for a booking email (December batch, Chris 10 Dec 2026). The
 * trainer's new-booking email replies to the customer, so one click reaches
 * them; the address itself stays out of the email body (TRI-0089). Customer
 * emails reply to the trainer.
 */
export function bookingReplyTo(
  toFranchisee: boolean,
  customerEmail: string | null | undefined,
  franchiseeEmail: string | null | undefined,
): string | null {
  const email = (toFranchisee ? customerEmail : franchiseeEmail)?.trim();
  return email ? email : null;
}

export const PORTAL_URL = 'https://app.daisyfirstaid.com';

/** The franchisee's own booking page. Signed-out, the portal returns here after sign-in. */
export function portalBookingUrl(bookingId: string): string {
  return `${PORTAL_URL}/franchisee/bookings/${encodeURIComponent(bookingId)}`;
}

export function buildBookingLinkHtml(bookingId: string | null | undefined): string {
  if (!bookingId) return '';
  const url = escapeHtml(portalBookingUrl(bookingId));
  return `<p><a href="${url}" style="color:${DAISY_BLUE};font-weight:bold">View this booking in the portal</a><br/><span style="font-size:13px;color:#5a7a8f">The customer's email address and phone number are on the booking.</span></p>`;
}

export function buildBookingLinkText(bookingId: string | null | undefined): string {
  if (!bookingId) return '';
  return `\n\nView this booking in the portal (customer's email and phone are there):\n${portalBookingUrl(bookingId)}`;
}

export function buildExtrasBlockText(
  attendeeDetails: string | null | undefined,
  heardAbout: string,
): string {
  const who = (attendeeDetails ?? '').trim();
  let out = '';
  if (who) out += `\nWho's coming:\n${who}`;
  if (heardAbout) out += `\nHeard about us: ${heardAbout}`;
  return out;
}

export function buildServiceBlockText(
  address: string | null | undefined,
  parking: string | null | undefined,
): string {
  const addr = (address ?? '').trim();
  if (!addr) return '';
  const park = (parking ?? '').trim();
  return `\nClass address: ${addr}${park ? `\nParking / access: ${park}` : ''}`;
}

/**
 * VAT receipt block for VAT-rated tickets (migration 055): gross, ex-VAT and
 * VAT amounts plus the franchisee's VAT number, so a business customer's
 * accountant can reclaim from the confirmation email alone.
 */
export function buildVatBlockHtml(input: {
  totalPricePence: unknown;
  vatRate: unknown;
  businessName: string;
  vatNumber: string | null;
  bookingReference: string;
  /**
   * B6 basket: the whole order's figures (send-emails/order.ts orderVat). When
   * set, it replaces totalPricePence + vatRate; `rate` is null when the order
   * mixes VAT rates, and the row then reads just "VAT".
   */
  order?: { gross: number; vat: number; rate: number | null } | null;
}): string {
  let gross: number | null;
  let rate: number | null;
  let vat: number;
  if (input.order) {
    gross = input.order.gross;
    rate = input.order.rate;
    vat = input.order.vat;
  } else {
    gross = typeof input.totalPricePence === 'number' ? input.totalPricePence : null;
    rate = typeof input.vatRate === 'number' && input.vatRate > 0 ? input.vatRate : null;
    if (gross == null || rate == null) return '';
    vat = gross - Math.round(gross / (1 + rate / 100));
  }
  const ex = gross - vat;
  const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;
  const vatNoLine = input.vatNumber
    ? `<tr><td style="padding:2px 12px 2px 0;color:#5a7a8f">VAT number</td><td style="padding:2px 0;color:#1a4359">${escapeHtml(input.vatNumber)}</td></tr>`
    : '';
  return `<div style="border-top:1px solid #e2edf3;margin-top:24px;padding-top:16px">
      <p style="color:#5a7a8f;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;margin:0 0 8px">VAT receipt</p>
      <table style="font-size:13px;border-collapse:collapse">
        <tr><td style="padding:2px 12px 2px 0;color:#5a7a8f">Supplier</td><td style="padding:2px 0;color:#1a4359">${escapeHtml(input.businessName)}</td></tr>
        ${vatNoLine}
        <tr><td style="padding:2px 12px 2px 0;color:#5a7a8f">Reference</td><td style="padding:2px 0;color:#1a4359">${escapeHtml(input.bookingReference)}</td></tr>
        <tr><td style="padding:2px 12px 2px 0;color:#5a7a8f">Amount ex VAT</td><td style="padding:2px 0;color:#1a4359">${gbp(ex)}</td></tr>
        <tr><td style="padding:2px 12px 2px 0;color:#5a7a8f">${rate == null ? 'VAT' : `VAT @ ${rate}%`}</td><td style="padding:2px 0;color:#1a4359">${gbp(vat)}</td></tr>
        <tr><td style="padding:2px 12px 2px 0;color:#5a7a8f;font-weight:700">Total paid</td><td style="padding:2px 0;color:#1a4359;font-weight:700">${gbp(gross)}</td></tr>
      </table>
    </div>`;
}

function fill(s: string, ctx: TemplateContext): string {
  return s.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => (ctx as any)[k] ?? '');
}

const DAISY_BLUE = '#006FAC';

/** Escape free text before it goes anywhere near an HTML body. */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * The franchisee's own message as a visually separated block (G2). Returns an
 * empty string when they have not written one, so callers can concatenate it
 * unconditionally. Line breaks are preserved.
 */
function franchiseeMessageHtml(ctx: TemplateContext): string {
  const msg = (ctx.booking_email_message ?? '').trim();
  if (!msg) return '';
  const body = escapeHtml(msg).replace(/\r?\n/g, '<br/>');
  return `<div style="border-top:1px solid #e2edf3;margin-top:24px;padding-top:16px">
      <p style="color:#5a7a8f;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;margin:0 0 8px">A note from ${escapeHtml(
        ctx.franchisee_name,
      )}</p>
      <p style="margin:0">${body}</p>
    </div>`;
}

/**
 * Per-class joining details (migration 064) as a highlighted block. Escaped,
 * line breaks kept, and web links made clickable (a Zoom link must be one tap).
 * Appended after fill(), like the franchisee message, so "{{" in the text is
 * never treated as a merge field.
 */
function joiningDetailsHtml(ctx: TemplateContext): string {
  const msg = (ctx.joining_details ?? '').trim();
  if (!msg) return '';
  const body = escapeHtml(msg)
    .replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:${DAISY_BLUE}">${u}</a>`)
    .replace(/\r?\n/g, '<br/>');
  return `<div style="background:#edf5fa;border-radius:10px;margin-top:20px;padding:14px 16px">
      <p style="color:${DAISY_BLUE};font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;margin:0 0 8px">Joining details</p>
      <p style="margin:0">${body}</p>
    </div>`;
}

/** Plain-text counterpart of joiningDetailsHtml. */
function joiningDetailsText(ctx: TemplateContext): string {
  const msg = (ctx.joining_details ?? '').trim();
  return msg ? `\n\nJoining details:\n${msg}` : '';
}

/** Plain-text counterpart of franchiseeMessageHtml. */
function franchiseeMessageText(ctx: TemplateContext): string {
  const msg = (ctx.booking_email_message ?? '').trim();
  if (!msg) return '';
  return `\n\n---\nA note from ${ctx.franchisee_name}:\n${msg}`;
}

/**
 * `extraHtml` is already-escaped markup (the franchisee's own message) that
 * must NOT go through fill() — see franchiseeMessageHtml. Callers therefore
 * fill the rest of the body first and pass this in last.
 */
function wrap(
  title: string,
  bodyHtml: string,
  ctx: TemplateContext,
  reason?: string,
  extraHtml = '',
  signoffHtml?: string,
): string {
  return `<!doctype html><html><body style="margin:0;background:#f5f9fb;font-family:Poppins,Arial,sans-serif;color:#1a4359">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="background:#fff;border-radius:14px;padding:28px">
      <h1 style="font-family:Quicksand,Arial,sans-serif;color:${DAISY_BLUE};font-size:22px;margin:0 0 16px">${title}</h1>
      ${bodyHtml}
      ${extraHtml}
      <p style="color:#5a7a8f;font-size:13px;margin-top:24px">${signoffHtml ?? `Warm wishes,<br/>${ctx.franchisee_name} &amp; the Daisy First Aid team`}</p>
    </div>
    <p style="color:#9bb0bd;font-size:11px;text-align:center;margin-top:16px">
      ${reason ?? "You're receiving this because you booked a Daisy First Aid class."}
      ${ctx.unsubscribe_url ? `<a href="${ctx.unsubscribe_url}" style="color:#9bb0bd">Unsubscribe</a>.` : ''}
    </p>
  </div></body></html>`;
}

interface RawTemplate {
  subject: string;
  // bodyHtml is the inner content; wrapped with Daisy branding at render time.
  bodyHtml: string;
  text: string;
}

/** Customer emails about the class itself that carry its joining details. */
const JOINING_DETAILS_KEYS = new Set([
  'booking_confirmation',
  'day_before_reminder',
  'medical_reminder',
  'course_updated',
]);

const TEMPLATES: Record<string, RawTemplate> = {
  booking_confirmation: {
    subject: 'Your Daisy First Aid booking is confirmed ({{booking_reference}})',
    bodyHtml: `<p>Hi {{first_name}},</p>
      <p>Thank you for booking <strong>{{template_name}}</strong>. Your place is confirmed.</p>
      <p><strong>When:</strong> {{event_date}} at {{start_time}}<br/>
      <strong>Where:</strong> {{venue}}<br/>
      <strong>Reference:</strong> {{booking_reference}}</p>
      {{order_block_html}}
      <p>We look forward to seeing you. If you need anything, just reply to this email.</p>`,
    text: `Hi {{first_name}},\n\nThank you for booking {{template_name}}. Your place is confirmed.\n\nWhen: {{event_date}} at {{start_time}}\nWhere: {{venue}}\nReference: {{booking_reference}}{{order_block_text}}\n\nWe look forward to seeing you.\n\n{{franchisee_name}} & the Daisy First Aid team`,
  },
  new_booking_notification: {
    subject: 'New booking: {{template_name}} ({{booking_reference}})',
    bodyHtml: `<p>A new booking has come in.</p>
      <p><strong>Customer:</strong> {{customer_name}}<br/>
      <strong>Course:</strong> {{template_name}}<br/>
      <strong>When:</strong> {{event_date}} at {{start_time}}<br/>
      <strong>Where:</strong> {{venue}}<br/>
      <strong>Amount paid:</strong> {{amount_paid}}<br/>
      <strong>Reference:</strong> {{booking_reference}}</p>
      {{order_block_html}}
      {{service_block_html}}
      {{extras_block_html}}
      {{booking_link_html}}`,
    text: `New booking.\n\nCustomer: {{customer_name}}\nCourse: {{template_name}}\nWhen: {{event_date}} at {{start_time}}\nWhere: {{venue}}\nAmount paid: {{amount_paid}}\nReference: {{booking_reference}}{{order_block_text}}{{service_block_text}}{{extras_block_text}}{{booking_link_text}}`,
  },
  day_before_reminder: {
    subject: 'See you tomorrow — {{template_name}} ({{booking_reference}})',
    bodyHtml: `<p>Hi {{first_name}},</p>
      <p>A quick reminder that your <strong>{{template_name}}</strong> class is tomorrow.</p>
      <p><strong>When:</strong> {{event_date}} at {{start_time}}<br/>
      <strong>Where:</strong> {{venue}}<br/>
      <strong>Reference:</strong> {{booking_reference}}</p>
      <p>We look forward to seeing you. If anything has changed and you can't make it, just reply to this email.</p>`,
    text: `Hi {{first_name}},\n\nA quick reminder that your {{template_name}} class is tomorrow.\n\nWhen: {{event_date}} at {{start_time}}\nWhere: {{venue}}\nReference: {{booking_reference}}\n\nWe look forward to seeing you. If anything has changed and you can't make it, just reply to this email.\n\n{{franchisee_name}} & the Daisy First Aid team`,
  },
  medical_reminder: {
    subject: 'Reminder: your Daisy First Aid class is soon',
    bodyHtml: `<p>Hi {{first_name}},</p>
      <p>Just a quick reminder that your <strong>{{template_name}}</strong> class is coming up at {{start_time}} ({{event_date}}), at {{venue}}.</p>
      <p>If you haven't completed your medical declaration yet, your instructor will have a QR code at the venue.</p>`,
    text: `Hi {{first_name}},\n\nReminder: your {{template_name}} class is at {{start_time}} on {{event_date}}, at {{venue}}.\n\nYour instructor will have a QR code for your medical declaration at the venue.`,
  },
  course_updated: {
    subject: 'Update to your Daisy First Aid booking ({{booking_reference}})',
    bodyHtml: `<p>Hi {{first_name}},</p>
      <p>The details of your <strong>{{template_name}}</strong> class have changed. Here are the updated details:</p>
      <p><strong>When:</strong> {{event_date}} at {{start_time}}<br/>
      <strong>Where:</strong> {{venue}}<br/>
      <strong>Reference:</strong> {{booking_reference}}</p>
      <p>Your place is still confirmed. If the new details don't work for you, just reply to this email and we'll sort it out.</p>`,
    text: `Hi {{first_name}},\n\nThe details of your {{template_name}} class have changed. Here are the updated details:\n\nWhen: {{event_date}} at {{start_time}}\nWhere: {{venue}}\nReference: {{booking_reference}}\n\nYour place is still confirmed. If the new details don't work for you, just reply to this email.\n\n{{franchisee_name}} & the Daisy First Aid team`,
  },
  checkout_recovery: {
    subject: 'Your place on {{template_name}} is still available',
    bodyHtml: `<p>Hi {{first_name}},</p>
      <p>You started booking <strong>{{template_name}}</strong> but didn't get as far as paying, so nothing has been charged. There are still places available.</p>
      <p><strong>When:</strong> {{event_date}} at {{start_time}}<br/>
      <strong>Where:</strong> {{venue}}</p>
      <p style="margin:22px 0"><a href="{{resume_url}}" style="display:inline-block;background:#006FAC;color:#ffffff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:600">Finish my booking</a></p>
      <p>Your details are already filled in. If you've changed your mind, there's nothing you need to do.</p>`,
    text: `Hi {{first_name}},\n\nYou started booking {{template_name}} but didn't get as far as paying, so nothing has been charged. There are still places available.\n\nWhen: {{event_date}} at {{start_time}}\nWhere: {{venue}}\n\nFinish your booking here: {{resume_url}}\n\nYour details are already filled in. If you've changed your mind, there's nothing you need to do.\n\n{{franchisee_name}} & the Daisy First Aid team`,
  },
  post_course_welcome: {
    subject: 'Thank you for coming to your Daisy First Aid class',
    bodyHtml: `<p>Hi {{first_name}},</p>
      <p>Thank you for joining us for <strong>{{template_name}}</strong>. We hope you found it useful and feel more confident.</p>
      <p>Over the coming months we'll send you short refreshers on the key topics, so the skills stay fresh.</p>`,
    text: `Hi {{first_name}},\n\nThank you for joining us for {{template_name}}. Over the coming months we'll send short refreshers so your skills stay fresh.`,
  },
};

// The recap / refresher series share a simple structure — one topical reminder.
const RECAP_TOPICS: Record<string, { subject: string; topic: string }> = {
  recap_anaphylaxis: {
    subject: 'Refresher: Anaphylaxis',
    topic: 'recognising and responding to anaphylaxis',
  },
  recap_choking: { subject: 'Refresher: Choking', topic: 'helping a choking baby or child' },
  recap_head_injuries: {
    subject: 'Refresher: Head injuries',
    topic: 'assessing and managing head injuries',
  },
  recap_cpr: { subject: 'Refresher: CPR', topic: 'CPR for babies and children' },
  recap_febrile_convulsions: {
    subject: 'Refresher: Febrile convulsions',
    topic: 'what to do during a febrile convulsion',
  },
  recap_burns: { subject: 'Refresher: Burns', topic: 'treating burns and scalds' },
  quiz_general: {
    subject: 'A quick Daisy First Aid quiz',
    topic: 'a short quiz to test your knowledge',
  },
  refresher: {
    subject: 'Time for a Daisy First Aid refresher',
    topic: 'refreshing everything you learned',
  },
  refresher_elearning_option: {
    subject: 'Keep your skills current with an online refresher',
    topic: 'an online refresher option',
  },
};

// Sellable items (migration 044). Built here rather than in TEMPLATES because
// the body branches by kind: an e-learning buyer needs to know how access will
// reach them, whereas a physical buyer needs to know it's coming from their
// instructor.
//
// F8 (Hannah + Feola, round 2): this email used to promise instant access and
// show a "Start now" button. That is factually wrong. Access is MANUAL — the
// franchisee buys licence keys and enrols the customer through elearnhere,
// which will not happen on an evening or at a weekend. Their own established
// wording promises details "within 48 hours", so that is what we say. A
// fulfilment_url, when HQ has set one on a network item, is offered as an
// extra below that message; it never replaces it and it is never a button, so
// the default promise stays honest. Never assume fulfilment_url is present — a
// physical product has none, and a franchisee's own e-learning item never has
// one at all.
const PRODUCT_PURCHASE_SUBJECT = 'Your Daisy First Aid order is confirmed';

function renderProductPurchase(ctx: TemplateContext): {
  subject: string;
  html: string;
  text: string;
} {
  const productName = ctx.product_name || ctx.template_name || 'your order';
  const quantity = ctx.product_quantity && ctx.product_quantity !== '1' ? ctx.product_quantity : '';
  const line = quantity ? `${quantity} × ${productName}` : productName;
  const url = ctx.fulfilment_url ?? '';
  const notes = ctx.fulfilment_notes ?? '';
  const isElearning = ctx.product_kind === 'elearning';

  let accessHtml: string;
  let accessText: string;
  if (isElearning) {
    accessHtml = `<p>Your access details will be emailed to you separately, usually within 48 hours. We set your account up by hand, so it may take a little longer over a weekend or a bank holiday.</p>
      <p>You do not need to do anything in the meantime.</p>${
        url
          ? `\n      <p style="font-size:13px;color:#5a7a8f">The course lives here for when you are ready: <a href="${escapeHtml(
              url,
            )}" style="color:${DAISY_BLUE}">${escapeHtml(url)}</a></p>`
          : ''
      }`;
    accessText = `Your access details will be emailed to you separately, usually within 48 hours. We set your account up by hand, so it may take a little longer over a weekend or a bank holiday. You do not need to do anything in the meantime.${
      url ? `\n\nThe course lives here for when you are ready:\n${url}` : ''
    }`;
  } else if ((ctx.delivery_address ?? '').trim()) {
    // TRI-0084: the address was collected at checkout, so don't imply the
    // buyer will be asked for it again.
    const addr = (ctx.delivery_address ?? '').trim();
    accessHtml = `<p>Your instructor will post this to you at:<br/>${addr
      .split('\n')
      .map(escapeHtml)
      .join('<br/>')}</p>`;
    accessText = `Your instructor will post this to you at:\n${addr}`;
  } else {
    accessHtml = `<p>Your instructor will be in touch about getting this to you.</p>`;
    accessText = 'Your instructor will be in touch about getting this to you.';
  }

  const notesHtml = notes ? `<p>${escapeHtml(notes)}</p>` : '';

  const bodyHtml = `<p>Hi ${escapeHtml(ctx.first_name)},</p>
      <p>Thank you for your order. Here's what you bought:</p>
      <p><strong>${escapeHtml(line)}</strong></p>
      ${accessHtml}
      ${notesHtml}
      <p>If you need anything at all, just reply to this email.</p>`;

  const text = `Hi ${ctx.first_name},\n\nThank you for your order. Here's what you bought:\n\n${line}\n\n${accessText}${
    notes ? `\n\n${notes}` : ''
  }\n\nIf you need anything at all, just reply to this email.\n\n${ctx.franchisee_name} & the Daisy First Aid team`;

  return {
    subject: fill(PRODUCT_PURCHASE_SUBJECT, ctx),
    html: wrap(
      PRODUCT_PURCHASE_SUBJECT,
      bodyHtml,
      ctx,
      "You're receiving this because you bought this from Daisy First Aid.",
      // The franchisee's own message (G2) rides on this email too.
      franchiseeMessageHtml(ctx),
    ),
    text: text + franchiseeMessageText(ctx),
  };
}

// The trainer's alert for a standalone online shop order (migration 071).
// Before this, nothing told the trainer a shop order had landed, so e-learning
// buyers, promised access "within 48 hours", waited until someone happened to
// look. Goes TO the franchisee, so it carries the buyer's contact details, a
// plain "Kind regards" sign-off (as new_booking_notification) and no
// unsubscribe link: the buyer's link would unsubscribe the buyer, and this is
// a transactional business alert the trainer must not be able to turn off.
// Basket items bought with a class are covered by new_booking_notification.
function renderProductSaleNotification(ctx: TemplateContext): {
  subject: string;
  html: string;
  text: string;
} {
  const productName = ctx.product_name || 'shop item';
  const customerName = ctx.customer_name || 'A customer';
  const email = ctx.customer_email ?? '';
  const phone = ctx.customer_phone ?? '';
  const quantity = ctx.product_quantity || '1';
  const amount = ctx.amount_paid ?? '';
  const isElearning = ctx.product_kind === 'elearning';
  const address = (ctx.delivery_address ?? '').trim();
  const subject = `New shop order: ${productName} (${customerName})`;

  const elearningLine =
    'This customer has been told their e-learning access details will follow within 48 hours. Please set them up on elearnhere.';
  // TRI-0084: a physical item bought on its own comes with a delivery address.
  const physicalLine = address
    ? 'Please post it to the address above.'
    : 'Please get in touch with the customer about getting this to them.';
  const addressHtml = address
    ? `<p><strong>Post to:</strong><br/>${address.split('\n').map(escapeHtml).join('<br/>')}</p>`
    : '';
  const addressText = address ? `\n\nPost to:\n${address}` : '';

  const bodyHtml = `<p>A new order has come in from your online shop.</p>
      <p><strong>Product:</strong> ${escapeHtml(productName)}<br/>
      <strong>Quantity:</strong> ${escapeHtml(quantity)}<br/>
      <strong>Amount paid:</strong> ${escapeHtml(amount)}</p>
      <p><strong>Customer:</strong> ${escapeHtml(customerName)}<br/>
      <strong>Email:</strong> ${email ? `<a href="mailto:${escapeHtml(email)}" style="color:${DAISY_BLUE}">${escapeHtml(email)}</a>` : 'not given'}<br/>
      <strong>Phone:</strong> ${phone ? escapeHtml(phone) : 'not given'}</p>
      ${addressHtml}
      ${
        isElearning
          ? `<p style="background:#edf5fa;border-radius:10px;padding:14px 16px"><strong>${elearningLine}</strong></p>`
          : `<p>${physicalLine}</p>`
      }
      <p style="font-size:13px;color:#5a7a8f">You can also find this order in the portal under Merchandise, on the Sales tab.</p>`;

  const text = `A new order has come in from your online shop.\n\nProduct: ${productName}\nQuantity: ${quantity}\nAmount paid: ${amount}\n\nCustomer: ${customerName}\nEmail: ${email || 'not given'}\nPhone: ${phone || 'not given'}${addressText}\n\n${
    isElearning ? elearningLine : physicalLine
  }\n\nYou can also find this order in the portal under Merchandise, on the Sales tab.\n\nKind regards,\nDaisy First Aid`;

  return {
    subject,
    html: wrap(
      'New shop order',
      bodyHtml,
      { ...ctx, unsubscribe_url: '' },
      "You're receiving this because a customer bought from your Daisy First Aid shop.",
      '',
      'Kind regards,<br/>Daisy First Aid',
    ),
    text,
  };
}

export function renderTemplate(
  key: string,
  ctx: TemplateContext,
): { subject: string; html: string; text: string } | null {
  if (key === 'product_purchase_confirmation') return renderProductPurchase(ctx);
  if (key === 'product_sale_notification') return renderProductSaleNotification(ctx);

  const recap = RECAP_TOPICS[key];
  if (recap) {
    const bodyHtml = `<p>Hi {{first_name}},</p>
      <p>A little while ago you came to your Daisy First Aid class. Here's a short refresher on <strong>${recap.topic}</strong>, so it stays fresh in your mind.</p>
      <p>If you'd like to book another class or a refresher session, just reply to this email.</p>`;
    const text = `Hi {{first_name}},\n\nHere's a short refresher on ${recap.topic}, so it stays fresh. To book another class, just reply.\n\n${ctx.franchisee_name} & the Daisy First Aid team`;
    return {
      subject: fill(recap.subject, ctx),
      html: fill(wrap(recap.subject, bodyHtml, ctx), ctx),
      text: fill(text, ctx),
    };
  }
  const t = TEMPLATES[key];
  if (!t) return null;

  // The franchisee's own message (G2) rides on the booking confirmation — the
  // one email every customer definitely reads. It is appended AFTER fill() has
  // run on the template so the message text is never treated as a template
  // itself (a customer-visible "{{" would otherwise blank out).
  const wantsFranchiseeMessage = key === 'booking_confirmation';
  // VAT receipt (migration 055) rides on the confirmation too, after the
  // franchisee's message. Pre-rendered + escaped in index.ts; '' when no VAT.
  const vatHtml = wantsFranchiseeMessage ? (ctx.vat_block_html ?? '') : '';
  // Per-class joining details (migration 064) ride on every customer email
  // about the class itself, above the franchisee's own note.
  const wantsJoining = JOINING_DETAILS_KEYS.has(key);
  const messageHtml =
    (wantsJoining ? joiningDetailsHtml(ctx) : '') +
    (wantsFranchiseeMessage ? franchiseeMessageHtml(ctx) : '') +
    vatHtml;
  const messageText =
    (wantsJoining ? joiningDetailsText(ctx) : '') +
    (wantsFranchiseeMessage ? franchiseeMessageText(ctx) : '');

  // The franchisee's own business alert should not be signed "With love" from
  // themselves (Danielle, go-live day) — a plain professional sign-off instead.
  const signoff =
    key === 'new_booking_notification' ? 'Kind regards,<br/>Daisy First Aid' : undefined;

  return {
    subject: fill(t.subject, ctx),
    html: wrap(
      fill(t.subject.replace(/\s*\(\{\{booking_reference\}\}\)/, ''), ctx),
      fill(t.bodyHtml, ctx),
      ctx,
      key === 'checkout_recovery'
        ? "You're receiving this because you started a booking with Daisy First Aid."
        : key === 'new_booking_notification'
          ? "You're receiving this because a customer booked one of your Daisy First Aid classes."
          : undefined,
      messageHtml,
      signoff,
    ),
    text: fill(t.text, ctx) + messageText,
  };
}
