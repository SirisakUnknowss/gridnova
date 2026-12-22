import { describe, expect, it } from 'vitest';
import { reminderOfferDue } from '../../src/lib/retention-prompts';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 22);

describe('reminderOfferDue', () => {
  it('asks the first time', () => expect(reminderOfferDue(null, now)).toBe(true));
  it('waits a week before asking again', () => {
    expect(reminderOfferDue(`1:${now - 6 * DAY}`, now)).toBe(false);
    expect(reminderOfferDue(`1:${now - 7 * DAY}`, now)).toBe(true);
  });
  it('stops for good after three refusals', () => expect(reminderOfferDue(`3:${now - 90 * DAY}`, now)).toBe(false));
  it('recovers from a corrupt value', () => expect(reminderOfferDue('oops', now)).toBe(true));
});
