// =====================================================================
// Daily streak milestones.
//
// Display only: the amounts below mirror the price map inside
// claim_streak_milestone() (supabase/migrations/20261218140000_*.sql),
// which is what actually pays. Keep the two in step.
// =====================================================================

export const STREAK_MILESTONE_COINS: Record<number, number> = {
  3: 100,
  7: 300,
  14: 700,
  30: 1800,
  50: 3000,
  100: 7000,
  200: 15000,
  365: 30000,
};

export const STREAK_MILESTONES: number[] = Object.keys(STREAK_MILESTONE_COINS)
  .map(Number)
  .sort((a, b) => a - b);

export function isStreakMilestone(streak: number): boolean {
  return streak in STREAK_MILESTONE_COINS;
}

/** The next milestone a player is working toward, or null past the last one. */
export function nextStreakMilestone(streak: number): { days: number; coins: number; remaining: number } | null {
  const days = STREAK_MILESTONES.find(m => m > streak);
  if (days === undefined) return null;
  return { days, coins: STREAK_MILESTONE_COINS[days], remaining: days - streak };
}

export type StreakStatus = 'safe' | 'at-risk' | 'none';

/**
 * What a player's streak is worth right now.
 *
 * current_streak in the database is whatever the last Daily left there, so it
 * keeps reading 6 long after a streak broke — only the date it was last
 * extended says whether it is still alive.
 *
 * `safe`: today's Daily is done. `at-risk`: alive, but it ends at the next UTC
 * midnight unless they play. `none`: nothing to lose.
 */
export function streakStatus(
  streak: number,
  lastDailyPlayed: string | null,
  today: string,
): { status: StreakStatus; days: number } {
  if (!streak || !lastDailyPlayed) return { status: 'none', days: 0 };
  if (lastDailyPlayed === today) return { status: 'safe', days: streak };
  if (lastDailyPlayed === previousUtcDate(today)) return { status: 'at-risk', days: streak };
  return { status: 'none', days: 0 };
}

export function previousUtcDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Could this player be offered their streak back?
 *
 * A cheap local check so Home only asks the server when there is plausibly
 * something to sell: the streak was worth keeping and exactly one day was
 * missed. The server decides for real — it also knows when they last bought one.
 */
export function canOfferRestore(
  streak: number,
  lastDailyPlayed: string | null,
  today: string,
): boolean {
  if (streak < 3 || !lastDailyPlayed) return false;
  return lastDailyPlayed === previousUtcDate(previousUtcDate(today));
}
