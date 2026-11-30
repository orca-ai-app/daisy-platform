/**
 * Franchisee course-detail queries and mutations — Wave 7B.
 *
 * Covers:
 *  - useCourseInstance(id)      — single course instance + template + ticket types
 *  - useCourseTicketTypes(id)   — ticket types for a course (live-updating panel)
 *  - useUpdateCourseInstance()  — POST to update-course-instance EF
 *  - useCancelCourseInstance()  — POST to cancel-course-instance EF
 *  - useCreateTicketType()      — POST to create-ticket-type EF
 *  - useUpdateTicketType()      — POST to update-ticket-type EF
 *  - useDeleteTicketType()      — POST to delete-ticket-type EF
 *
 * RLS: anon client + RLS, no client-side franchisee_id filter — the
 * database enforces row-level scoping.
 *
 * Money: integer pence throughout (use formatPence from @/lib/format).
 * Dates: raw 'YYYY-MM-DD' strings; never pass through a Date constructor.
 *
 * Key factory: franchiseeKeys (frozen contract in ./queryKeys).
 */

import { withBookedName } from '@/lib/bookedName';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { franchiseeKeys } from '../queryKeys';
import type { CourseInstance, TicketType } from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TABLE_MISSING_CODES = new Set(['42P01', 'PGRST205']);

function isTableMissing(code: string | null | undefined): boolean {
  return TABLE_MISSING_CODES.has(code ?? '');
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

async function getSessionToken(): Promise<string> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('You must be signed in.');
  return token;
}

async function callEdgeFunction<T>(
  functionName: string,
  body: Record<string, unknown>,
): Promise<T> {
  const token = await getSessionToken();
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${functionName}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let message = `${functionName} failed (${res.status})`;
    let requestId: string | undefined;
    try {
      const errBody = (await res.json()) as { error?: string; request_id?: string };
      if (errBody.error) message = errBody.error;
      if (typeof errBody.request_id === 'string') requestId = errBody.request_id;
    } catch {
      // body was not JSON
    }
    const err = new Error(message);
    if (requestId) (err as Error & { request_id?: string }).request_id = requestId;
    throw err;
  }
  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Projected shape returned by useCourseInstance
// ---------------------------------------------------------------------------

export interface CourseInstanceWithTemplate extends CourseInstance {
  template: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    is_online?: boolean;
  } | null;
}

// ---------------------------------------------------------------------------
// useCourseInstance
// ---------------------------------------------------------------------------

export function useCourseInstance(id: string | undefined) {
  return useQuery<CourseInstanceWithTemplate | null>({
    enabled: !!id && isUuid(id ?? ''),
    queryKey: franchiseeKeys.course(id ?? ''),
    queryFn: async () => {
      if (!id) return null;

      const { data, error } = await supabase
        .from('da_course_instances')
        .select(
          `id,
           created_at,
           updated_at,
           franchisee_id,
           template_id,
           territory_id,
           event_date,
           start_time,
           end_time,
           venue_name,
           venue_address,
           venue_postcode,
           lat,
           lng,
           visibility,
           capacity,
           spots_remaining,
           price_pence,
           bespoke_details,
           status,
           stripe_payment_link,
           booking_token,
           out_of_territory,
           out_of_territory_warning,
           cancellation_reason,
           display_name,
           venue_tbc,
           delivered_at_address,
           description_override,
           joining_details,
           template:da_course_templates ( id, name, slug, description, is_online )`,
        )
        .eq('id', id)
        .maybeSingle();

      if (error) {
        if (isTableMissing(error.code)) return null;
        throw error;
      }
      if (!data) return null;

      return data as unknown as CourseInstanceWithTemplate;
    },
  });
}

// ---------------------------------------------------------------------------
// useCourseTicketTypes
// ---------------------------------------------------------------------------

export function useCourseTicketTypes(courseInstanceId: string | undefined) {
  return useQuery<TicketType[]>({
    enabled: !!courseInstanceId && isUuid(courseInstanceId ?? ''),
    queryKey: franchiseeKeys.courseTicketTypes(courseInstanceId ?? ''),
    queryFn: async () => {
      if (!courseInstanceId) return [];

      const { data, error } = await supabase
        .from('da_ticket_types')
        .select(
          'id, created_at, course_instance_id, name, price_pence, seats_consumed, max_available, sort_order, session_label, vat_rate',
        )
        .eq('course_instance_id', courseInstanceId)
        .order('sort_order', { ascending: true, nullsFirst: false });

      if (error) {
        if (isTableMissing(error.code)) return [];
        throw error;
      }
      return (data ?? []) as TicketType[];
    },
  });
}

// ---------------------------------------------------------------------------
// useUpdateCourseInstance
// ---------------------------------------------------------------------------

export interface CourseInstanceUpdateFields {
  /** Unpublish/publish (Sep 2026): private hides from the finder, public re-lists. */
  visibility?: 'public' | 'private';
  /** Private operational notes (Sep 2026) — never shown to customers. */
  bespoke_details?: string | null;
  event_date?: string;
  start_time?: string;
  end_time?: string;
  venue_name?: string | null;
  venue_address?: string | null;
  /** Null only for private venue-TBC courses (migration 040). */
  venue_postcode?: string | null;
  capacity?: number;
  price_pence?: number;
  /** Customer-facing class name override (migration 040). */
  display_name?: string | null;
  /** Venue not yet confirmed — private courses only (migration 040). */
  venue_tbc?: boolean;
  /**
   * Class runs at the customer's own address (home/workplace), so the booking
   * flow captures the customer's address even on the public flow (migration
   * 059). Always true for private classes.
   */
  delivered_at_address?: boolean;
  /**
   * Customer-facing class description (migration 045 / G1). Null falls back to
   * the template description.
   */
  description_override?: string | null;
  /** Joining details emailed only to bookers (migration 064): sign-in, parking, Zoom link. */
  joining_details?: string | null;
}

interface UpdateCourseInstanceArgs {
  id: string;
  fields: CourseInstanceUpdateFields;
  /**
   * NTH-14: when true and any date/time/venue field actually changed, the EF
   * queues one 'course_updated' email per confirmed booking.
   */
  notify_attendees?: boolean;
}

export function useUpdateCourseInstance(): UseMutationResult<
  CourseInstance,
  Error,
  UpdateCourseInstanceArgs
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, fields, notify_attendees }) =>
      callEdgeFunction<CourseInstance>('update-course-instance', {
        id,
        fields,
        notify_attendees: notify_attendees ?? false,
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: franchiseeKeys.course(variables.id) });
      void queryClient.invalidateQueries({ queryKey: franchiseeKeys.courses() });
      void queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}

// ---------------------------------------------------------------------------
// useCancelCourseInstance
// ---------------------------------------------------------------------------

interface CancelCourseInstanceArgs {
  id: string;
  fields: { cancellation_reason: string };
}

interface CancelCourseInstanceResponse {
  instance: CourseInstance;
  bookings_affected: number;
  already_cancelled?: boolean;
}

export function useCancelCourseInstance(): UseMutationResult<
  CancelCourseInstanceResponse,
  Error,
  CancelCourseInstanceArgs
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, fields }) =>
      callEdgeFunction<CancelCourseInstanceResponse>('cancel-course-instance', { id, fields }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: franchiseeKeys.course(variables.id) });
      void queryClient.invalidateQueries({ queryKey: franchiseeKeys.courses() });
      void queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}

// ---------------------------------------------------------------------------
// Bookings count for cancel confirmation
// ---------------------------------------------------------------------------

export function useCourseBookingsCount(courseInstanceId: string | undefined) {
  return useQuery<number>({
    enabled: !!courseInstanceId,
    queryKey: [...franchiseeKeys.course(courseInstanceId ?? ''), 'bookings-count'] as const,
    queryFn: async () => {
      if (!courseInstanceId) return 0;
      const { count, error } = await supabase
        .from('da_bookings')
        .select('id', { count: 'exact', head: true })
        .eq('course_instance_id', courseInstanceId);
      if (error) {
        if (isTableMissing(error.code)) return 0;
        throw error;
      }
      return count ?? 0;
    },
  });
}

// ---------------------------------------------------------------------------
// How many customers a date/time/venue change will email (TRI-0092)
// ---------------------------------------------------------------------------

/**
 * Mirrors update-course-instance: one course_updated email per CONFIRMED
 * booking, once per order. Abandoned, failed and cancelled bookings are never
 * emailed, so they must not be counted in the save-time dialog either.
 */
export function countChangeEmails(
  rows: Array<{ id: string; order_id: string | null; booking_status: string }>,
): number {
  const orders = new Set<string>();
  for (const r of rows) {
    if (r.booking_status === 'confirmed') orders.add(r.order_id ?? r.id);
  }
  return orders.size;
}

export function useCourseChangeEmailCount(courseInstanceId: string | undefined) {
  return useQuery<number>({
    enabled: !!courseInstanceId,
    queryKey: [...franchiseeKeys.course(courseInstanceId ?? ''), 'change-email-count'] as const,
    queryFn: async () => {
      if (!courseInstanceId) return 0;
      const { data, error } = await supabase
        .from('da_bookings')
        .select('id, order_id, booking_status')
        .eq('course_instance_id', courseInstanceId)
        .eq('booking_status', 'confirmed');
      if (error) {
        if (isTableMissing(error.code)) return 0;
        throw error;
      }
      return countChangeEmails(
        (data ?? []) as Array<{ id: string; order_id: string | null; booking_status: string }>,
      );
    },
  });
}

// ---------------------------------------------------------------------------
// Ticket-type mutations
// ---------------------------------------------------------------------------

export interface TicketTypeInput {
  name: string;
  price_pence: number;
  seats_consumed: number;
  max_available: number | null;
  /** VAT rate the price includes (e.g. 20), or null for none. */
  vat_rate?: number | null;
  /** Per-ticket session details shown to customers, or null. */
  session_label?: string | null;
  /** Migration 055: displayed ex-VAT + VAT; price stays gross. */
  vat_exclusive?: boolean;
}

interface CreateTicketTypeArgs {
  course_instance_id: string;
  ticket_type: TicketTypeInput;
  /**
   * F6: the Edge Function rejects a £0.00 ticket unless this is explicitly
   * true, so an accidental free ticket cannot reach the booking page.
   */
  allow_free?: boolean;
}

interface UpdateTicketTypeArgs {
  id: string;
  fields: Partial<TicketTypeInput>;
  /** F6: explicit confirmation that a £0.00 price is intentional. */
  allow_free?: boolean;
}

interface DeleteTicketTypeArgs {
  id: string;
}

export function useCreateTicketType(): UseMutationResult<TicketType, Error, CreateTicketTypeArgs> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ course_instance_id, ticket_type, allow_free }) =>
      callEdgeFunction<TicketType>('create-ticket-type', {
        course_instance_id,
        ticket_type,
        allow_free: allow_free === true,
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: franchiseeKeys.courseTicketTypes(variables.course_instance_id),
      });
    },
  });
}

export function useUpdateTicketType(): UseMutationResult<TicketType, Error, UpdateTicketTypeArgs> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, fields, allow_free }) =>
      callEdgeFunction<TicketType>('update-ticket-type', {
        id,
        fields,
        allow_free: allow_free === true,
      }),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({
        queryKey: franchiseeKeys.courseTicketTypes(data.course_instance_id),
      });
    },
  });
}

export function useDeleteTicketType(): UseMutationResult<void, Error, DeleteTicketTypeArgs> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id }) => callEdgeFunction<void>('delete-ticket-type', { id }),
    onSuccess: () => {
      // Invalidate all ticket-type queries — we don't hold the instance id at
      // the call site easily, so blow the whole franchisee cache key subtree.
      void queryClient.invalidateQueries({ queryKey: franchiseeKeys.courses() });
    },
  });
}

// ---------------------------------------------------------------------------
// Status-to-variant helper (mirrors the HQ pattern)
// ---------------------------------------------------------------------------

import type { CourseInstanceStatus } from './types';

export function courseInstanceStatusVariant(
  s: CourseInstanceStatus,
): 'active' | 'paid' | 'terminated' {
  if (s === 'cancelled') return 'terminated';
  if (s === 'completed') return 'paid';
  return 'active';
}

// ---------------------------------------------------------------------------
// useCourseDeclarations — medical declarations for one class (Lucy, Sep 2026)
//
// NEVER selects declaration_data (encrypted, HQ-only). The trainer sees who
// filled the form, photo consent, and the non-sensitive medical_flagged
// indicator ("speak to the attendee") computed at submission.
//
// certificate_email (migration 065) is set only when the attendee ticked
// "Email me about my certificate". It is the only address this card shows.
//
// form_version + trainer_contact_opt_in (migration 067, B7): on the new form
// the server copies the attendee's email into certificate_email, so this
// query still never reads attendee_email. The card shows that email and the
// "future classes" choice for form_version 2 rows only; older rows look
// exactly as before. RLS (franchisee_own) limits rows to the caller's own.
// ---------------------------------------------------------------------------

export interface CourseDeclarationRow {
  id: string;
  created_at: string;
  attendee_name: string;
  photo_consent: boolean | null;
  medical_flagged: boolean | null;
  certificate_email: string | null;
  /** 1 = old form, 2 = B7 form (migration 067). */
  form_version: number;
  /** B7 form only: happy to hear about future classes and be asked for a review. */
  trainer_contact_opt_in: boolean;
}

export function useCourseDeclarations(courseInstanceId: string | undefined) {
  return useQuery<CourseDeclarationRow[]>({
    enabled: !!courseInstanceId,
    queryKey: [...franchiseeKeys.course(courseInstanceId ?? ''), 'declarations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('da_medical_declarations')
        .select(
          'id, created_at, attendee_name, photo_consent, medical_flagged, certificate_email, form_version, trainer_contact_opt_in',
        )
        .eq('course_instance_id', courseInstanceId!)
        .order('created_at', { ascending: true });
      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') return [];
        throw error;
      }
      return (data ?? []) as CourseDeclarationRow[];
    },
  });
}

// ---------------------------------------------------------------------------
// useCourseBookings — who's booked on ONE class (Feola, Sep 2026)
// ---------------------------------------------------------------------------

export interface CourseBookingRow {
  id: string;
  booking_reference: string;
  quantity: number;
  payment_status: string;
  booking_status: string;
  customer: { first_name: string; last_name: string; email: string | null } | null;
  ticket_type: { name: string } | null;
  /** November batch (migration 073): names/emails the booker gave. */
  attendee_details?: string | null;
}

export function useCourseBookings(courseInstanceId: string | undefined) {
  return useQuery<CourseBookingRow[]>({
    enabled: !!courseInstanceId,
    queryKey: [...franchiseeKeys.course(courseInstanceId ?? ''), 'bookings-list'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('da_bookings')
        .select(
          `id, booking_reference, quantity, payment_status, booking_status, attendee_details,
           booked_first_name, booked_last_name,
           customer:da_customers ( first_name, last_name, email ),
           ticket_type:da_ticket_types ( name )`,
        )
        .eq('course_instance_id', courseInstanceId!)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return ((data ?? []) as unknown as CourseBookingRow[]).map(withBookedName);
    },
  });
}
