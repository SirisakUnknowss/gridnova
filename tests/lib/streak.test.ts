import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { STREAK_MILESTONE_COINS, isStreakMilestone, nextStreakMilestone } from '../../src/lib/streak';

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
