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
