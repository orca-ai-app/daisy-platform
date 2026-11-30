import { describe, it, expect } from 'vitest';
import { countChangeEmails } from './courseDetailQueries';

describe('countChangeEmails (TRI-0092)', () => {
  it('ignores abandoned and cancelled bookings', () => {
    expect(
      countChangeEmails([
        { id: 'a', order_id: null, booking_status: 'confirmed' },
        { id: 'b', order_id: null, booking_status: 'confirmed' },
        { id: 'c', order_id: null, booking_status: 'cancelled' },
        { id: 'd', order_id: null, booking_status: 'pending' },
      ]),
    ).toBe(2);
  });
  it('counts an order with several ticket lines once', () => {
    expect(
      countChangeEmails([
        { id: 'a', order_id: 'o1', booking_status: 'confirmed' },
        { id: 'b', order_id: 'o1', booking_status: 'confirmed' },
        { id: 'c', order_id: null, booking_status: 'confirmed' },
      ]),
    ).toBe(2);
  });
  it('is zero when nobody has a confirmed booking', () => {
    expect(countChangeEmails([{ id: 'a', order_id: null, booking_status: 'cancelled' }])).toBe(0);
  });
});
