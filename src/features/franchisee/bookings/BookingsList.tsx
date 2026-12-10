/**
 * /franchisee/bookings — franchisee's own booking list (Wave 9A).
 *
 * DataTable with joined customer name/email, course label + date, ticket type,
 * total, payment_status pill, booking_status pill. Filters: payment_status,
 * booking_status, date range (presets + custom). Search by booking reference.
 *
 * Reads via anon client + RLS (da_bookings.franchisee_own policy).
 * No client-side franchisee_id filter.
 */

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { exportBookingsCsv } from '../exportCsv';
import { PageHeader, DataTable, StatusPill, EmptyState, FieldHelp } from '@/components/daisy';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import AddBookingDialog from '@/features/bookings/AddBookingDialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatPence } from '@/lib/format';
import type { BookingStatus, PaymentStatus } from '@/types/franchisee';
import type { StatusVariant } from '@/components/daisy/StatusPill';
import {
  useOwnBookings,
  type OwnBookingListRow,
  type OwnBookingsFilters,
  type DateRangeFilter,
} from './bookingsQueries';

// ---------------------------------------------------------------------------
// Filter option constants
// ---------------------------------------------------------------------------

const PAYMENT_OPTIONS: ReadonlyArray<{ value: PaymentStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All payments' },
  { value: 'pending', label: 'Pending' },
  { value: 'paid', label: 'Paid' },
  { value: 'manual', label: 'Manual' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'failed', label: "Didn't finish paying" },
];

const BOOKING_OPTIONS: ReadonlyArray<{ value: BookingStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'attended', label: 'Attended' },
  { value: 'no_show', label: 'No show' },
  { value: 'cancelled', label: 'Cancelled' },
];

const DATE_OPTIONS: ReadonlyArray<{ value: DateRangeFilter; label: string }> = [
  { value: 'all', label: 'All time' },
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'last-30-days', label: 'Last 30 days' },
  { value: 'custom', label: 'Custom range' },
];

// ---------------------------------------------------------------------------
// Status helpers — mirror the HQ bookings conventions exactly
// ---------------------------------------------------------------------------

function bookingStatusVariant(s: BookingStatus): StatusVariant {
  if (s === 'cancelled') return 'terminated';
  if (s === 'no_show') return 'failed';
  if (s === 'attended') return 'paid';
  return 'active';
}

function paymentStatusVariant(p: PaymentStatus): StatusVariant {
  return p === 'refunded' ? 'manual' : p;
}

// 'failed' is a checkout the customer left before paying, not a declined card (TRI-0081).
function paymentStatusLabel(p: PaymentStatus): string {
  return p === 'failed' ? "Didn't finish" : p;
}

// ---------------------------------------------------------------------------
// Date formatting — splits the 'YYYY-MM-DD' string on '-' to avoid UTC drift
// ---------------------------------------------------------------------------

function formatDate(d: string | null): string {
  if (!d) return '-';
  const parts = d.split('-');
  if (parts.length !== 3) return d;
  const [y, m, day] = parts.map(Number);
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, m - 1, day)));
  } catch {
    return d;
  }
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

function buildColumns(): ColumnDef<OwnBookingListRow>[] {
  return [
    {
      accessorKey: 'booking_reference',
      meta: { mobileLabel: 'Reference' },
      header: () => (
        <span className="inline-flex items-center gap-1">
          Reference
          <FieldHelp>
            A unique code for each booking. Search for it to find a booking quickly.
          </FieldHelp>
        </span>
      ),
      cell: ({ row }) => (
        <span className="text-daisy-ink-soft font-mono text-[13px] font-bold">
          {row.original.booking_reference}
        </span>
      ),
    },
    {
      id: 'customer',
      header: 'Customer',
      accessorFn: (row) =>
        `${row.customer_first_name} ${row.customer_last_name} ${row.customer_email}`,
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span className="font-semibold">
            {row.original.customer_first_name} {row.original.customer_last_name}
          </span>
          <span className="text-daisy-muted text-[12px]">{row.original.customer_email}</span>
        </span>
      ),
    },
    {
      id: 'course',
      header: 'Course',
      accessorFn: (row) => `${row.course_template_name ?? ''} ${row.course_event_date ?? ''}`,
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span className="font-semibold">{row.original.course_template_name ?? '-'}</span>
          <span className="text-daisy-muted text-[12px]">
            {formatDate(row.original.course_event_date)}
            {row.original.course_start_time
              ? `, ${row.original.course_start_time.slice(0, 5)}`
              : ''}
          </span>
          {row.original.course_venue_name ? (
            <span className="text-daisy-muted text-[12px]">{row.original.course_venue_name}</span>
          ) : null}
        </span>
      ),
    },
    {
      id: 'ticket_type',
      meta: { mobileLabel: 'Ticket' },
      header: () => (
        <span className="inline-flex items-center gap-1">
          Ticket
          <FieldHelp>Which ticket the customer chose, for example Single or Family.</FieldHelp>
        </span>
      ),
      accessorFn: (row) => row.ticket_type_name ?? '',
      cell: ({ row }) => (
        <span className="text-daisy-ink-soft text-[13px]">
          {row.original.ticket_type_name ?? '-'}
        </span>
      ),
    },
    {
      accessorKey: 'total_price_pence',
      header: 'Total',
      cell: ({ row }) => (
        <span className="font-semibold">{formatPence(row.original.total_price_pence)}</span>
      ),
    },
    {
      accessorKey: 'payment_status',
      meta: { mobileLabel: 'Payment' },
      header: () => (
        <span className="inline-flex items-center gap-1">
          Payment
          <FieldHelp>
            Manual means you marked it paid yourself, for example by cash or cheque. Pending means
            payment has not arrived yet. Didn&apos;t finish means the customer left the payment page
            before paying, so nothing was charged and the place was released.
          </FieldHelp>
        </span>
      ),
      cell: ({ row }) => (
        <StatusPill variant={paymentStatusVariant(row.original.payment_status)}>
          {paymentStatusLabel(row.original.payment_status)}
        </StatusPill>
      ),
    },
    {
      accessorKey: 'booking_status',
      meta: { mobileLabel: 'Booking' },
      header: () => (
        <span className="inline-flex items-center gap-1">
          Booking
          <FieldHelp>No show means the customer booked but did not attend.</FieldHelp>
        </span>
      ),
      cell: ({ row }) => (
        <StatusPill variant={bookingStatusVariant(row.original.booking_status)}>
          {row.original.booking_status.replace('_', ' ')}
        </StatusPill>
      ),
    },
  ];
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function BookingsList() {
  const navigate = useNavigate();

  const [addOpen, setAddOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | 'all'>('all');
  const [bookingStatus, setBookingStatus] = useState<BookingStatus | 'all'>('all');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const filters: OwnBookingsFilters = {
    search,
    paymentStatus,
    bookingStatus,
    dateRange,
    fromDate: dateRange === 'custom' ? fromDate || undefined : undefined,
    toDate: dateRange === 'custom' ? toDate || undefined : undefined,
  };

  const { rows, totalCount, isLoading, error } = useOwnBookings(filters);

  const columns = useMemo(() => buildColumns(), []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="My bookings"
        subtitle="Bookings for your courses. Click a row to view detail, mark as paid, add notes, or cancel."
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="primary">{totalCount} total</Badge>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              Add booking
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void exportBookingsCsv()
                  .then((n) => toast.success(`Downloaded ${n} bookings as CSV`))
                  .catch(() => toast.error('Export failed — please try again'));
              }}
            >
              Download CSV
            </Button>
          </div>
        }
      />

      <AddBookingDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={(bookingId) => navigate(`/franchisee/bookings/${bookingId}`)}
      />

      {/* Filter bar */}
      <div className="flex flex-wrap items-end gap-3">
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email or reference…"
          className="h-10 max-w-sm flex-1 rounded-full"
          aria-label="Search bookings"
        />
        <Select
          value={paymentStatus}
          onValueChange={(v) => setPaymentStatus(v as PaymentStatus | 'all')}
        >
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAYMENT_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={bookingStatus}
          onValueChange={(v) => setBookingStatus(v as BookingStatus | 'all')}
        >
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BOOKING_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={dateRange} onValueChange={(v) => setDateRange(v as DateRangeFilter)}>
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DATE_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {dateRange === 'custom' ? (
          <>
            <div className="flex flex-col gap-1">
              <label className="text-daisy-muted text-[10px] font-bold tracking-wider uppercase">
                From
              </label>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-10 w-[150px]"
                aria-label="From date"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-daisy-muted text-[10px] font-bold tracking-wider uppercase">
                To
              </label>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-10 w-[150px]"
                aria-label="To date"
              />
            </div>
          </>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-[8px] border border-[#FDEAE5] bg-[#FDEAE5]/40 p-4 text-sm text-[#8A2A2A]">
          Could not load bookings: {error.message}
        </div>
      ) : null}

      <DataTable<OwnBookingListRow>
        columns={columns}
        data={rows}
        isLoading={isLoading}
        searchable={false}
        onRowClick={(row) => navigate(`/franchisee/bookings/${row.id}`)}
        emptyState={
          <EmptyState
            title="No bookings found"
            body="Try widening the filters or date range. Bookings appear here once a customer completes a booking for one of your courses."
          />
        }
      />
    </div>
  );
}
