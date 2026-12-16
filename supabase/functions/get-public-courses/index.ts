// supabase/functions/get-public-courses/index.ts
//
// PUBLIC (no auth) — the booking widget's read API. PRD §5.2.
//
// POST {
//   postcode?: string,                 // a UK postcode OR (round 2, G8) a town/area name
//   location?: string,                 // explicit free-text town/area alias for `postcode`
//   lat?: number, lng?: number,        // pre-resolved (skips geocode)
//   radius_miles?: number,             // default from da_settings.course_finder_radius_miles
//   franchisee_id?: string,            // optional: filter to one franchisee's courses
//   limit?: number
// }
// -> {
//   courses: Array<CourseCard>,        // each carries sold_out + spots_remaining
//   territory_status: 'active' | 'vacant' | 'none',
//   suggest_interest_form: boolean,
//   resolved_location?: string         // the place name we matched a town search to
// }
//
// All PUBLIC, SCHEDULED courses are returned, INCLUDING sold-out ones (round 2,
// G4: Feola runs waiting lists and a full schedule reads better than a thin one,
// so a full class stays visible, marked sold out, with booking disabled). The
// `spots_remaining > 0` predicate was dropped from find_nearest_courses in
// migration 048.
//
// Geocoding is done server-side via postcodes.io (free, keyless — replaced
// Google Geocoding 2026-07-30 after Google Cloud billing lapsed). A search term
// that is not a valid postcode is resolved as a place name via the same API's
// /places endpoint (round 2, G8). Best-effort per-IP rate limit (20/min) per
// PRD §12.5.

// deno-lint-ignore-file no-explicit-any

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { lineNumber } from '../_shared/basket.ts';

const UK_POSTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
// The outward half on its own ("SO31", "GU1", "RH10") — a district search.
const OUTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?$/i;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function postcodePrefix(postcode: string): string {
  const cleaned = postcode.trim().toUpperCase().replace(/\s+/g, '');
  if (cleaned.length < 5) return cleaned;
  return cleaned.slice(0, cleaned.length - 3);
}

// --- Best-effort per-isolate rate limit (PRD §12.5: 20 req/min/IP) -----------
// In-memory, per-isolate — not bulletproof across cold starts/regions, but
// throttles the common abuse case. A CDN/WAF is the real defence (noted in PRD).
const RATE_LIMIT = 20;
const WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > RATE_LIMIT;
}

interface RequestBody {
  postcode?: unknown;
  /** Free-text town/area (G8). An alias for `postcode` — either field accepts either kind. */
  location?: unknown;
  lat?: unknown;
  lng?: unknown;
  radius_miles?: unknown;
  franchisee_id?: unknown;
  limit?: unknown;
  booking_token?: unknown;
  /** checkout_recovery link token (migration 066), only with booking_token. */
  resume?: unknown;
  instructor_number?: unknown;
  on_date?: unknown;
}

// Shape one da_course_instances row (+ joined names + ticket types) into a card.
function toCard(r: any) {
  return {
    id: r.id,
    booking_token: r.booking_token ?? null,
    display_name: r.display_name ?? null,
    template_name: r.template_name ?? r.template?.name ?? null,
    template_slug: r.template_slug ?? r.template?.slug ?? null,
    // Class content + suitability, shown before booking (Jenni, M3 feedback §1).
    template_description: r.template_description ?? r.template?.description ?? null,
    // The franchisee's own wording for this one class (G1, migration 045).
    // Absent until that migration lands, hence the `?? null` — the widget falls
    // back to template_description whenever it is null or blank.
    description_override: r.description_override ?? null,
    age_range: r.age_range ?? r.template?.age_range ?? null,
    event_date: r.event_date,
    start_time: r.start_time,
    end_time: r.end_time,
    venue_name: r.venue_name,
    venue_postcode: r.venue_postcode,
    // Home/workplace class delivered at the customer's own address (migration
    // 059). When true the widget asks the customer for their address + parking
    // even on the public flow, where venue_postcode is only the advertised area.
    delivered_at_address: r.delivered_at_address ?? false,
    // Needed so the widget can mirror the create-checkout-session address gate
    // (address required only when public AND delivered_at_address). Present on the
    // /book/:token path; null on public search (which only ever returns public
    // rows, so the widget falls back to the flag). Without it, a public venue
    // class shared by its /book/:token link wrongly demanded a customer address.
    visibility: r.visibility ?? null,
    distance_miles: r.distance_miles == null ? null : Math.round(r.distance_miles * 10) / 10,
    franchisee_name: r.franchisee_name ?? r.franchisee?.name ?? null,
    // The trainer running the class (B6 basket): the widget offers that
    // trainer's own shop items on the booking form, since the whole order is
    // paid to their Stripe account. Same public id get-public-items returns.
    franchisee_id: r.franchisee_id ?? null,
    // Who the customer is booking with (Emma, 27 Aug) + their page on the
    // website (Jenni, same thread; migration 051, backfilled from HQ's list).
    franchisee_business: r.franchisee_business ?? r.franchisee?.business_name ?? null,
    franchisee_website: r.franchisee_website ?? r.franchisee?.website_url ?? null,
    // Trainer photo + bio for the class view's trainer block (migration 052;
    // photo from the portal Profile, bio seeded from the trainer pages).
    franchisee_photo: r.franchisee_photo ?? r.franchisee?.photo_url ?? null,
    franchisee_about: r.franchisee_about ?? r.franchisee?.about_trainer ?? null,
    capacity: r.capacity,
    spots_remaining: r.spots_remaining,
    // Explicit so the widget never has to infer "full" from a number that could
    // in principle go negative (G4).
    sold_out: Number(r.spots_remaining) <= 0,
    ticket_types: Array.isArray(r.ticket_types) ? r.ticket_types : [],
  };
}

// postcodes.io /places returns matches in no useful order, so taking the first
// is wrong: "Guildford" returns a suburban area in Pembrokeshire ahead of the
// Surrey town, which sent customers 200 miles west and found nothing. Rank an
// exact name match first, then by how substantial the settlement is.
const PLACE_TYPE_RANK: Record<string, number> = {
  City: 0,
  Town: 1,
  Village: 2,
  'Suburban Area': 3,
  Hamlet: 4,
  'Other Settlement': 5,
};

function pickBestPlace(places: any[], query: string): any | null {
  if (!Array.isArray(places) || places.length === 0) return null;
  const wanted = query.trim().toLowerCase();
  const scored = places
    .filter((p) => typeof p?.latitude === 'number' && typeof p?.longitude === 'number')
    .map((p, i) => ({
      place: p,
      exact: String(p.name_1 ?? '').toLowerCase() === wanted ? 0 : 1,
      type: PLACE_TYPE_RANK[String(p.local_type ?? '')] ?? 6,
      order: i,
    }));
  if (scored.length === 0) return null;
  scored.sort((a, b) => a.exact - b.exact || a.type - b.type || a.order - b.order);
  return scored[0].place;
}

// postcodes.io /places has towns, not counties, so "Cheshire" finds nothing.
// Only consulted when a place search has already come back empty, so a county
// name that is also a town ("Durham") still searches as the town.
const UK_COUNTIES = new Set([
  'bedfordshire',
  'berkshire',
  'buckinghamshire',
  'cambridgeshire',
  'cheshire',
  'cornwall',
  'cumbria',
  'derbyshire',
  'devon',
  'dorset',
  'county durham',
  'east sussex',
  'essex',
  'gloucestershire',
  'greater london',
  'greater manchester',
  'hampshire',
  'herefordshire',
  'hertfordshire',
  'isle of wight',
  'kent',
  'lancashire',
  'leicestershire',
  'lincolnshire',
  'merseyside',
  'norfolk',
  'north yorkshire',
  'northamptonshire',
  'northumberland',
  'nottinghamshire',
  'oxfordshire',
  'rutland',
  'shropshire',
  'somerset',
  'south yorkshire',
  'staffordshire',
  'suffolk',
  'surrey',
  'tyne and wear',
  'warwickshire',
  'west midlands',
  'west sussex',
  'west yorkshire',
  'east yorkshire',
  'east riding of yorkshire',
  'wiltshire',
  'worcestershire',
  'yorkshire',
  'middlesex',
  'avon',
  'cleveland',
  'humberside',
  'anglesey',
  'gwynedd',
  'conwy',
  'denbighshire',
  'flintshire',
  'powys',
  'ceredigion',
  'pembrokeshire',
  'carmarthenshire',
  'glamorgan',
  'south glamorgan',
  'west glamorgan',
  'mid glamorgan',
  'monmouthshire',
  'gwent',
  'dyfed',
  'clwyd',
  'aberdeenshire',
  'angus',
  'argyll',
  'ayrshire',
  'fife',
  'lanarkshire',
  'lothian',
  'highland',
  'perthshire',
  'dumfries and galloway',
  'scottish borders',
  'antrim',
  'armagh',
  'down',
  'fermanagh',
  'londonderry',
  'tyrone',
]);

function isCountyName(term: string): boolean {
  const t = term
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^county /, '');
  return UK_COUNTIES.has(t) || UK_COUNTIES.has(`county ${t}`);
}

// Today's date in Europe/London ('YYYY-MM-DD') — a 23:30 UTC submission in BST
// is already "tomorrow" in London.
function londonToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    req.headers.get('cf-connecting-ip') ||
    'unknown';
  if (rateLimited(ip)) {
    return jsonResponse({ error: 'Too many requests. Please slow down.' }, 429);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server misconfigured' }, 500);
  }
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  // --- booking_token path: resolve a single course (the /book/:token page) ---
  const bookingToken = typeof body.booking_token === 'string' ? body.booking_token.trim() : '';
  if (bookingToken) {
    // description_override (migration 045) may not exist yet — a select naming a
    // missing column is a hard 400 from PostgREST, so try it first and retry
    // without it rather than breaking every /book/:token page in between.
    const columns = (withOverride: boolean) =>
      `id, booking_token, franchisee_id, display_name,${withOverride ? ' description_override,' : ''} event_date, start_time, end_time, venue_name, venue_postcode, delivered_at_address, capacity, spots_remaining, status, visibility,
         template:da_course_templates ( name, slug, description, age_range ),
         franchisee:da_franchisees ( name, business_name, website_url, photo_url, about_trainer ),
         ticket_types:da_ticket_types ( id, name, price_pence, seats_consumed, session_label, vat_rate, vat_exclusive )`;
    let single = await admin
      .from('da_course_instances')
      .select(columns(true))
      .eq('booking_token', bookingToken)
      .maybeSingle();
    if (single.error) {
      single = await admin
        .from('da_course_instances')
        .select(columns(false))
        .eq('booking_token', bookingToken)
        .maybeSingle();
    }
    if (single.error) {
      console.error('booking_token lookup failed', single.error);
      return jsonResponse({ error: 'Could not load that course' }, 500);
    }
    if (!single.data || (single.data as any).status !== 'scheduled') {
      return jsonResponse(
        { courses: [], territory_status: 'none', suggest_interest_form: false },
        200,
      );
    }
    // Abandoned checkout recovery (migration 066): ?resume=<token> on the
    // /book/:token page re-fills what the customer entered last time. Only for
    // an abandoned (failed) checkout on THIS class, within 14 days; anything
    // else is silently ignored and the page behaves as normal.
    const resumeToken = typeof body.resume === 'string' ? body.resume.trim() : '';
    let resume: Record<string, unknown> | null = null;
    if (/^[0-9a-f]{64}$/.test(resumeToken)) {
      const r = await admin
        .from('da_bookings')
        .select(
          `id, booking_reference, ticket_type_id, quantity, discount_code, service_address, parking_notes, attendee_details, heard_about, heard_about_other, order_id, order_items,
           booked_first_name, booked_last_name,
           customer:da_customers ( first_name, last_name, email, phone, postcode )`,
        )
        .eq('resume_token', resumeToken)
        .eq('course_instance_id', (single.data as any).id)
        .eq('payment_status', 'failed')
        .gt('created_at', new Date(Date.now() - 14 * 86_400_000).toISOString())
        .maybeSingle();
      if (r.error) console.error('resume lookup failed', r.error);
      const d = r.data as any;
      if (d) {
        resume = {
          ticket_type_id: d.ticket_type_id,
          quantity: d.quantity,
          discount_code: d.discount_code ?? '',
          service_address: d.service_address ?? '',
          parking_notes: d.parking_notes ?? '',
          // November batch (migration 073).
          attendee_details: d.attendee_details ?? '',
          heard_about: d.heard_about ?? '',
          heard_about_other: d.heard_about_other ?? '',
          // Migration 074: the name this booking was made under.
          first_name: d.booked_first_name || d.customer?.first_name || '',
          last_name: d.booked_last_name || d.customer?.last_name || '',
          email: d.customer?.email ?? '',
          phone: d.customer?.phone ?? '',
          postcode: d.customer?.postcode ?? '',
        };
        // B6 basket: the token sits on the order's lead line; hand back every
        // ticket line and shop item so the form is restored as it was.
        if (d.order_id) {
          const ol = await admin
            .from('da_bookings')
            .select('ticket_type_id, quantity, booking_reference')
            .eq('order_id', d.order_id);
          if (ol.error) console.error('resume order lines lookup failed', ol.error);
          const leadRef = d.booking_reference as string;
          resume.lines = ((ol.data ?? []) as any[])
            .sort(
              (x, y) =>
                lineNumber(x.booking_reference, leadRef) - lineNumber(y.booking_reference, leadRef),
            )
            .map((l) => ({
              ticket_type_id: l.ticket_type_id,
              quantity: l.quantity,
            }));
          resume.items = (Array.isArray(d.order_items) ? d.order_items : []).map((i: any) => ({
            franchisee_product_id: i.franchisee_product_id,
            quantity: i.quantity,
          }));
        }
      }
    }
    return jsonResponse(
      {
        courses: [toCard(single.data)],
        territory_status: 'none',
        suggest_interest_form: false,
        ...(resume ? { resume } : {}),
      },
      200,
    );
  }

  // --- instructor_number path: the medical form's STATIC-QR resolver ---------
  // "Which class is instructor NNNN running on <date>?" (default: today,
  // Europe/London). Includes PRIVATE classes — attendees at a private class
  // still fill the medical form, and the response only reveals what anyone
  // standing in the room already knows (class name, time, venue).
  const instructorNumber =
    typeof body.instructor_number === 'string' ? body.instructor_number.trim() : '';
  if (instructorNumber) {
    const onDate =
      typeof body.on_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.on_date)
        ? body.on_date
        : londonToday();
    const fr = await admin
      .from('da_franchisees')
      .select('id, name')
      .eq('number', instructorNumber)
      .maybeSingle();
    if (fr.error) {
      console.error('instructor lookup failed', fr.error);
      return jsonResponse({ error: 'Could not look up that instructor' }, 500);
    }
    if (!fr.data) {
      return jsonResponse(
        { courses: [], territory_status: 'none', suggest_interest_form: false },
        200,
      );
    }
    const day = await admin
      .from('da_course_instances')
      .select(
        `id, booking_token, event_date, start_time, end_time, venue_name, venue_postcode, delivered_at_address, capacity, spots_remaining,
         template:da_course_templates ( name, slug )`,
      )
      .eq('franchisee_id', (fr.data as any).id)
      .eq('status', 'scheduled')
      .eq('event_date', onDate)
      .order('start_time', { ascending: true });
    if (day.error) {
      console.error('instructor day lookup failed', day.error);
      return jsonResponse({ error: 'Could not look up classes' }, 500);
    }
    return jsonResponse(
      {
        // Inject the instructor's display name (the confirmation banner's
        // typo-catcher: wrong number → wrong name → attendee corrects it).
        courses: ((day.data ?? []) as any[]).map((r) => ({
          ...toCard(r),
          franchisee_name: (fr.data as any).name ?? null,
        })),
        territory_status: 'none',
        suggest_interest_form: false,
      },
      200,
    );
  }

  // --- Search term: a postcode OR a town/area name (G8) ---------------------
  // `location` and `postcode` are interchangeable: the WordPress embeds and the
  // widget have always sent `postcode`, and customers now type towns into that
  // same box, so both fields accept both kinds of input.
  const searchTerm =
    (typeof body.location === 'string' ? body.location.trim() : '') ||
    (typeof body.postcode === 'string' ? body.postcode.trim() : '');

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // --- Franchisee schedule: franchisee_id with no search term ----------------
  // The Book Online button on a trainer's page of the website opens the widget
  // scoped to that trainer, and the visitor is already on the trainer's page —
  // asking for a postcode before showing anything is friction with no purpose.
  // So: no search term + franchisee_id = the trainer's upcoming public
  // classes, soonest first. Sold-out classes are kept (G4), same as the search
  // path. A call with neither search term nor franchisee_id still 400s below.
  const franchiseeParam = typeof body.franchisee_id === 'string' ? body.franchisee_id.trim() : '';
  if (!searchTerm && franchiseeParam) {
    let fid = franchiseeParam;
    if (!UUID_RE.test(fid)) {
      const byNumber = await admin
        .from('da_franchisees')
        .select('id')
        .eq('number', fid)
        .maybeSingle();
      if (!byNumber.data) {
        // Unknown number → an empty schedule, never every franchisee's classes.
        return jsonResponse(
          { courses: [], territory_status: 'none', suggest_interest_form: false },
          200,
        );
      }
      fid = (byNumber.data as any).id;
    }
    const schedule = await admin
      .from('da_course_instances')
      .select(
        `id, booking_token, franchisee_id, display_name, description_override, event_date, start_time, end_time, venue_name, venue_postcode, delivered_at_address, capacity, spots_remaining,
         template:da_course_templates ( name, slug, description, age_range ),
         franchisee:da_franchisees ( name, business_name, website_url, photo_url, about_trainer ),
         ticket_types:da_ticket_types ( id, name, price_pence, seats_consumed, session_label, vat_rate, vat_exclusive )`,
      )
      .eq('franchisee_id', fid)
      .eq('visibility', 'public')
      .eq('status', 'scheduled')
      .gte('event_date', londonToday())
      .order('event_date', { ascending: true })
      .order('start_time', { ascending: true })
      // A trainer's whole published schedule. The old cap of 50 cut Nicola's
      // 125 classes off at 9 November (TRI-0053); 500 is a safety ceiling only.
      .limit(500);
    if (schedule.error) {
      console.error('franchisee schedule lookup failed', schedule.error);
      return jsonResponse({ error: 'Could not load classes right now' }, 500);
    }
    return jsonResponse(
      {
        courses: ((schedule.data ?? []) as any[]).map(toCard),
        territory_status: 'none',
        suggest_interest_form: false,
      },
      200,
    );
  }

  if (!searchTerm) {
    return jsonResponse({ error: 'A postcode or town is required' }, 400);
  }
  const isPostcode = UK_POSTCODE_RE.test(searchTerm);
  // A bare district ("SO31") is how plenty of people type their postcode.
  // It's not a full postcode and it's not a place name, so it needs its own
  // geocode route — and it IS the territory prefix, no derivation needed.
  const isOutcode = !isPostcode && OUTCODE_RE.test(searchTerm.trim());
  // Only a real postcode has a territory prefix — a town search leaves the
  // territory lookup to the postcode resolved from the matched place.
  let prefix = isPostcode
    ? postcodePrefix(searchTerm)
    : isOutcode
      ? searchTerm.trim().toUpperCase()
      : '';

  // franchisee_id accepts EITHER the internal UUID or the human franchisee
  // number ("0042") — the WordPress embeds use the number, so resolve it.
  let franchiseeId = typeof body.franchisee_id === 'string' ? body.franchisee_id.trim() : null;
  if (franchiseeId && !UUID_RE.test(franchiseeId)) {
    const byNumber = await admin
      .from('da_franchisees')
      .select('id')
      .eq('number', franchiseeId)
      .maybeSingle();
    // Unknown number → keep the unmatchable string so the filter returns
    // nothing (never silently fall back to ALL franchisees' courses).
    franchiseeId = (byNumber.data as any)?.id ?? franchiseeId;
  }
  const limit =
    typeof body.limit === 'number' && Number.isInteger(body.limit) && body.limit > 0
      ? Math.min(body.limit, 500)
      : 50;

  // --- Resolve radius from settings (fallback 15) ---------------------------
  let radiusMiles =
    typeof body.radius_miles === 'number' && body.radius_miles > 0 ? body.radius_miles : 0;
  if (!radiusMiles) {
    const setting = await admin
      .from('da_settings')
      .select('value')
      .eq('key', 'course_finder_radius_miles')
      .maybeSingle();
    radiusMiles = Number((setting.data as any)?.value) || 15;
  }

  // --- Resolve lat/lng (geocode if not provided) ----------------------------
  // Two postcodes.io endpoints, both free and keyless:
  //   /postcodes/{pc} -> { result: { latitude, longitude, ... } }
  //   /places?q=&limit=1 -> { result: [ { name_1, outcode, latitude, longitude } ] }
  // The places endpoint returns an ARRAY (verified against the live API), and a
  // no-match is a 200 with an empty array, not a 404.
  let lat = typeof body.lat === 'number' ? body.lat : NaN;
  let lng = typeof body.lng === 'number' ? body.lng : NaN;
  let resolvedLocation: string | null = null;
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    if (isOutcode) {
      // District search: /outcodes/{outcode} -> the district's centroid.
      try {
        const geo = await fetch(`https://api.postcodes.io/outcodes/${encodeURIComponent(prefix)}`);
        if (geo.status === 404) {
          return jsonResponse({ error: `Could not locate ${searchTerm}` }, 404);
        }
        const payload = (await geo.json()) as any;
        const result = payload?.result;
        if (
          !geo.ok ||
          typeof result?.latitude !== 'number' ||
          typeof result?.longitude !== 'number'
        ) {
          return jsonResponse({ error: `Could not locate ${searchTerm}` }, 404);
        }
        lat = result.latitude;
        lng = result.longitude;
      } catch (err) {
        console.error('outcode geocode failed', err);
        return jsonResponse({ error: 'Could not look up that postcode right now' }, 502);
      }
    } else if (isPostcode) {
      try {
        const geo = await fetch(
          `https://api.postcodes.io/postcodes/${encodeURIComponent(searchTerm)}`,
        );
        if (geo.status === 404) {
          return jsonResponse({ error: `Could not locate postcode ${searchTerm}` }, 404);
        }
        const payload = (await geo.json()) as any;
        const result = payload?.result;
        if (
          !geo.ok ||
          typeof result?.latitude !== 'number' ||
          typeof result?.longitude !== 'number'
        ) {
          return jsonResponse({ error: `Could not locate postcode ${searchTerm}` }, 404);
        }
        lat = result.latitude;
        lng = result.longitude;
      } catch (err) {
        console.error('geocode failed', err);
        return jsonResponse({ error: 'Could not look up that postcode right now' }, 502);
      }
    } else {
      // Town/area search (G8).
      try {
        const geo = await fetch(
          `https://api.postcodes.io/places?q=${encodeURIComponent(searchTerm)}&limit=10`,
        );
        const payload = (await geo.json()) as any;
        const place = pickBestPlace(
          Array.isArray(payload?.result) ? payload.result : [],
          searchTerm,
        );
        if (
          !geo.ok ||
          !place ||
          typeof place.latitude !== 'number' ||
          typeof place.longitude !== 'number'
        ) {
          return jsonResponse(
            {
              error: isCountyName(searchTerm)
                ? `${searchTerm} is a county, which is too wide an area to search. Please enter your postcode or town.`
                : `We could not find ${searchTerm}. Please try a postcode.`,
            },
            404,
          );
        }
        lat = place.latitude;
        lng = place.longitude;
        resolvedLocation =
          typeof place.name_1 === 'string' && place.name_1.trim()
            ? place.name_1.trim()
            : searchTerm;
        // The place's outcode ("RG1") is the territory prefix for this search.
        if (typeof place.outcode === 'string' && place.outcode.trim()) {
          prefix = place.outcode.trim().toUpperCase();
        }
      } catch (err) {
        console.error('place lookup failed', err);
        return jsonResponse({ error: 'Could not look up that place right now' }, 502);
      }
    }
  }

  // --- Territory status ------------------------------------------------------
  // `prefix` is empty only when a town search was handed pre-resolved lat/lng,
  // so there is no outcode to look up — that is 'none', not a wasted query.
  const territory = prefix
    ? await admin
        .from('da_territories')
        .select(
          'status, franchisee_id, franchisee:da_franchisees ( name, business_name, email, phone, website_url, photo_url, about_trainer )',
        )
        .eq('postcode_prefix', prefix)
        .maybeSingle()
    : { data: null };
  // Who owns the searched area, regardless of status: a franchisee for active
  // territories, the HQ holding row for vacant ones. Scopes online classes.
  const territoryOwnerId: string | null = (territory.data as any)?.franchisee_id ?? null;
  const territoryStatus: 'active' | 'vacant' | 'none' = territory.data
    ? (territory.data as any).status === 'active'
      ? 'active'
      : 'vacant'
    : 'none';
  // The searched area's own franchisee (active territories only). The widget
  // uses this when a search finds nothing: instead of a dead-end "check back
  // soon", the customer gets the local trainer's contact details for a bespoke
  // class. These are the trainer's public business details, the same ones on
  // their page of the website.
  const territoryFranchisee =
    territoryStatus === 'active' ? ((territory.data as any).franchisee ?? null) : null;
  const localFranchisee = territoryFranchisee
    ? {
        name: territoryFranchisee.name ?? null,
        business_name: territoryFranchisee.business_name ?? null,
        email: territoryFranchisee.email ?? null,
        phone: territoryFranchisee.phone ?? null,
        website_url: territoryFranchisee.website_url ?? null,
        photo_url: territoryFranchisee.photo_url ?? null,
        about_trainer: territoryFranchisee.about_trainer ?? null,
      }
    : null;

  // --- Nearest courses (PostGIS) --------------------------------------------
  const nearest = await admin.rpc('find_nearest_courses', {
    search_lat: lat,
    search_lng: lng,
    radius_miles: radiusMiles,
  });
  if (nearest.error) {
    console.error('find_nearest_courses failed', nearest.error);
    return jsonResponse({ error: 'Could not search for courses right now' }, 500);
  }

  // Public and scheduled. Optional franchisee filter. Sold-out classes are
  // DELIBERATELY kept (G4) — they render marked "Sold out" with booking
  // disabled, in their normal date/distance position.
  const rows = ((nearest.data ?? []) as any[]).filter(
    (r) =>
      r.visibility === 'public' &&
      r.status === 'scheduled' &&
      (!franchiseeId || r.franchisee_id === franchiseeId),
  );

  // The RPC returns the trainer's personal name only — the cards also carry
  // the business name and page link (Emma/Jenni, 27 Aug), so enrich the kept
  // rows from da_franchisees in one query before shaping.
  const kept = rows.slice(0, limit);

  // The RPC doesn't return delivered_at_address either. Without it a home
  // class found by postcode search showed no address box, while checkout still
  // required one, so the customer couldn't book (TRI-0050).
  if (kept.length > 0) {
    const ci = await admin
      .from('da_course_instances')
      .select('id, delivered_at_address')
      .in(
        'id',
        kept.map((r) => r.id),
      );
    const homeIds = new Set(
      ((ci.data ?? []) as any[]).filter((c) => c.delivered_at_address === true).map((c) => c.id),
    );
    for (const r of kept) r.delivered_at_address = homeIds.has(r.id);
  }

  const franchiseeIds = [...new Set(kept.map((r) => r.franchisee_id).filter(Boolean))];
  if (franchiseeIds.length > 0) {
    const fr = await admin
      .from('da_franchisees')
      .select('id, business_name, website_url, photo_url, about_trainer')
      .in('id', franchiseeIds);
    const byId = new Map(((fr.data ?? []) as any[]).map((f) => [f.id, f]));
    for (const r of kept) {
      const f = byId.get(r.franchisee_id);
      if (f) {
        r.franchisee_business = f.business_name;
        r.franchisee_website = f.website_url;
        r.franchisee_photo = f.photo_url;
        r.franchisee_about = f.about_trainer;
      }
    }
  }

  // toCard already resolves description_override, sold_out and the rounded
  // distance — the RPC's column names match the fields it reads.
  const courses = kept.map(toCard);

  // Suggest the interest form when the searched area has no active franchisee
  // and the search found nothing bookable. A schedule made up entirely of
  // sold-out classes still counts as "nothing they can book", so the interest
  // form stays on offer. (Group-size threshold is applied client-side per
  // da_settings.interest_form_min_attendees.)
  const bookable = courses.filter((c) => !c.sold_out);
  const suggestInterestForm = bookable.length === 0 && territoryStatus !== 'active';

  // --- The territory owner's own classes, whatever the distance -------------
  // (Hannah, 9 Sep: her patch is ~790 sq miles, so a customer 20 miles from
  // her venue but INSIDE her territory saw an empty finder.) A search in a
  // claimed territory always lists that owner's public classes, appended
  // after the radius results with their real distance. Only the owner's own
  // classes, only in their own patch — the 15-mile radius and everyone
  // else's protection are unchanged. ACTIVE territories only: the vacant pool
  // is one HQ row holding ~1,900 districts, and boosting HQ's in-person
  // classes there put a Bromley class in a Caithness search (502 miles).
  if (territoryStatus === 'active' && territoryOwnerId && !franchiseeId) {
    const seen = new Set(courses.map((c: any) => c.id));
    const own = await admin
      .from('da_course_instances')
      .select(
        `id, booking_token, franchisee_id, display_name, description_override, event_date, start_time, end_time, venue_name, venue_postcode, delivered_at_address, capacity, spots_remaining, lat, lng,
         template:da_course_templates!inner ( name, slug, description, age_range, is_online ),
         franchisee:da_franchisees ( name, business_name, website_url, photo_url, about_trainer ),
         ticket_types:da_ticket_types ( id, name, price_pence, seats_consumed, session_label, vat_rate, vat_exclusive )`,
      )
      .eq('franchisee_id', territoryOwnerId)
      .eq('visibility', 'public')
      .eq('status', 'scheduled')
      .eq('template.is_online', false)
      .gte('event_date', londonToday())
      .order('event_date', { ascending: true })
      // The owner's whole schedule, not just the next 30 (TRI-0053).
      .limit(500);
    if (own.error) {
      console.error('territory-owner classes lookup failed', own.error);
    } else {
      for (const r of (own.data ?? []) as any[]) {
        if (seen.has(r.id)) continue;
        // Real distance from the searched point (haversine) so the customer
        // can judge the trip; null when the class has no coordinates.
        if (typeof r.lat === 'number' && typeof r.lng === 'number') {
          const rad = (d: number) => (d * Math.PI) / 180;
          const dLat = rad(r.lat - lat);
          const dLng = rad(r.lng - lng);
          const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(rad(lat)) * Math.cos(rad(r.lat)) * Math.sin(dLng / 2) ** 2;
          r.distance_miles = 2 * 6371 * Math.asin(Math.sqrt(a)) * 0.621371;
        }
        courses.push(toCard(r));
      }
    }
  }

  // --- Online classes (migration 053, territory-scoped per Jenni 2 Sep) -----
  // Online classes have no venue, but they are NOT national: a franchisee's
  // online class belongs to their patch, so it only appears in searches whose
  // territory THEY own (and on their own franchisee-scoped surfaces). In
  // vacant areas the owner is the HQ holding row, so HQ's online classes show
  // there. No owner resolvable → no online classes. The interest-form
  // suggestion above deliberately ignores them either way: it is about LOCAL
  // in-person provision.
  const onlineOwnerId = franchiseeId ?? territoryOwnerId;
  if (onlineOwnerId) {
    const online = await admin
      .from('da_course_instances')
      .select(
        `id, booking_token, display_name, description_override, event_date, start_time, end_time, venue_name, venue_postcode, delivered_at_address, capacity, spots_remaining, franchisee_id,
         template:da_course_templates!inner ( name, slug, description, age_range, is_online ),
         franchisee:da_franchisees ( name, business_name, website_url, photo_url, about_trainer ),
         ticket_types:da_ticket_types ( id, name, price_pence, seats_consumed, session_label, vat_rate, vat_exclusive )`,
      )
      .eq('template.is_online', true)
      .eq('franchisee_id', onlineOwnerId)
      .eq('visibility', 'public')
      .eq('status', 'scheduled')
      .gte('event_date', londonToday())
      .order('event_date', { ascending: true })
      .order('start_time', { ascending: true })
      .limit(20);
    if (online.error) {
      // Additive — a failure here must never break the local search.
      console.error('online classes lookup failed', online.error);
    } else {
      courses.push(...((online.data ?? []) as any[]).map(toCard));
    }
  }

  return jsonResponse(
    {
      courses,
      territory_status: territoryStatus,
      suggest_interest_form: suggestInterestForm,
      ...(resolvedLocation ? { resolved_location: resolvedLocation } : {}),
      ...(localFranchisee ? { local_franchisee: localFranchisee } : {}),
    },
    200,
  );
});
