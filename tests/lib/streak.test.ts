import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { STREAK_MILESTONE_COINS, canOfferRestore, isStreakMilestone, nextStreakMilestone, streakStatus } from '../../src/lib/streak';

describe('streak milestones', () => {
  it('matches the price map the server pays from', () => {
    const sql = readFileSync('supabase/migrations/20261218140000_streak_milestone_rewards.sql', 'utf8');
    const map = Object.fromEntries(
      [...sql.matchAll(/when\s+(\d+)\s+then\s+(\d+)/g)].map(m => [Number(m[1]), Number(m[2])]),
    );
    expect(map).toEqual(STREAK_MILESTONE_COINS);
  });

  it('knows which streaks pay', () => {
    expect(isStreakMilestone(7)).toBe(true);
    expect(isStreakMilestone(8)).toBe(false);
    expect(isStreakMilestone(0)).toBe(false);
  });

  it('points at the next milestone', () => {
    expect(nextStreakMilestone(0)).toEqual({ days: 3, coins: 100, remaining: 3 });
    expect(nextStreakMilestone(7)).toEqual({ days: 14, coins: 700, remaining: 7 });
    expect(nextStreakMilestone(13)).toEqual({ days: 14, coins: 700, remaining: 1 });
  });

  it('runs out after the last one', () => {
    expect(nextStreakMilestone(365)).toBeNull();
    expect(nextStreakMilestone(400)).toBeNull();
  });
});

describe('streak status', () => {
  const today = '2026-12-18';

  it('is safe once today is played', () => {
    expect(streakStatus(6, today, today)).toEqual({ status: 'safe', days: 6 });
  });

  it('is at risk the day after', () => {
    expect(streakStatus(6, '2026-12-17', today)).toEqual({ status: 'at-risk', days: 6 });
  });

  it('treats a stale streak as gone', () => {
    // current_streak still reads 6 in the database until the next Daily.
    expect(streakStatus(6, '2026-12-01', today)).toEqual({ status: 'none', days: 0 });
  });

  it('crosses a month boundary', () => {
    expect(streakStatus(3, '2026-11-30', '2026-12-01')).toEqual({ status: 'at-risk', days: 3 });
  });

  it('has nothing to say without a streak', () => {
    expect(streakStatus(0, null, today)).toEqual({ status: 'none', days: 0 });
    expect(streakStatus(5, null, today)).toEqual({ status: 'none', days: 0 });
  });
});

describe('streak restore eligibility', () => {
  const today = '2026-12-21';

  it('offers a restore after exactly one missed day', () => {
    expect(canOfferRestore(12, '2026-12-19', today)).toBe(true);
  });

  it('says nothing while the streak is still alive', () => {
    expect(canOfferRestore(12, '2026-12-20', today)).toBe(false);
    expect(canOfferRestore(12, today, today)).toBe(false);
  });

  it('gives up after two missed days', () => {
    expect(canOfferRestore(12, '2026-12-18', today)).toBe(false);
  });

  it('leaves short streaks alone', () => {
    expect(canOfferRestore(2, '2026-12-19', today)).toBe(false);
    expect(canOfferRestore(0, null, today)).toBe(false);
  });

  it('crosses a month boundary', () => {
    expect(canOfferRestore(5, '2026-11-29', '2026-12-01')).toBe(true);
  });
});
