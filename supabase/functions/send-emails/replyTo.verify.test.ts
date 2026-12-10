// December batch: replying to the trainer's new-booking email reaches the
// customer; customer emails still reply to the trainer.
import { describe, it, expect } from 'vitest';
import { bookingReplyTo } from './templates';

describe('bookingReplyTo', () => {
  it('sends the trainer’s replies to the customer', () => {
    expect(bookingReplyTo(true, 'amber@example.com', 'guildford@daisyfirstaid.com')).toBe(
      'amber@example.com',
    );
  });

  it('sends the customer’s replies to the trainer', () => {
    expect(bookingReplyTo(false, 'amber@example.com', 'guildford@daisyfirstaid.com')).toBe(
      'guildford@daisyfirstaid.com',
    );
  });

  it('leaves Reply-To unset when the address is missing or blank', () => {
    expect(bookingReplyTo(true, null, 'guildford@daisyfirstaid.com')).toBeNull();
    expect(bookingReplyTo(true, '  ', 'guildford@daisyfirstaid.com')).toBeNull();
    expect(bookingReplyTo(false, 'amber@example.com', undefined)).toBeNull();
  });
});
