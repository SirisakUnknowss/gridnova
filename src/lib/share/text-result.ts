import type { GameResult } from '@ui/views/game';
import { formatTime } from '@lib/format';

// Exported so every share text uses the same string. Keep the scheme: LINE,
// Facebook and Messenger only auto-link a bare domain inconsistently, so
// "gridnova.pages.dev" pastes as plain text nobody can tap.
export const SITE_URL = 'https://gridnova.pages.dev/';

/** Date of Daily Puzzle #1 — the numbering anchor (UTC). */
const DAILY_EPOCH = Date.UTC(2026, 4, 27); // 2026-05-27


const DIFF_LABEL: Record<string, string> = {
  easy: 'Easy',
  'easy-medium': 'Easy-Medium',
  medium: 'Medium',
  'medium-hard': 'Medium-Hard',
  hard: 'Hard',
  'hard-expert': 'Hard-Expert',
  expert: 'Expert',
};

/** Daily puzzle number for a YYYY-MM-DD date, 1-based. */
export function dailyNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return 0;
  const days = Math.round((Date.UTC(y, m - 1, d) - DAILY_EPOCH) / 86_400_000);
  return days + 1;
}


export interface TextResultOptions {
  result: GameResult;
  /** Game mode override for Time Attack, Random, Monthly, or Book modes. */
  mode?: 'daily' | 'practice' | 'time-attack' | 'random' | 'monthly' | 'book';
  /** YYYY-MM-DD — required for the Daily puzzle number. */
  date?: string;
  rank?: number;
  streak?: number;
  timeAttackTier?: 'sprint' | 'rush' | 'marathon';
  referralCode?: string;
  /** Optional Challenge a Friend URL replacing the plain site link. */
  challengeUrl?: string;
}

export type TextResultInput = TextResultOptions;

const TIER_LABEL: Record<'sprint' | 'rush' | 'marathon', string> = {
  sprint: 'Sprint',
  rush: 'Rush',
  marathon: 'Marathon',
};

export function buildShareUrl(referralCode?: string): string {
  const code = referralCode?.trim();
  return code && code !== '—' && code !== 'GRIDNOVA' ? `${SITE_URL}?ref=${code}` : SITE_URL;
}

/**
 * Build the shareable result text. Kept deliberately short: a header line,
 * one stat line, and the link.
 */
export function buildResultText({
  result,
  mode,
  date,
  rank,
  streak,
  timeAttackTier,
  referralCode,
  challengeUrl,
}: TextResultOptions): string {
  const effectiveMode = mode ?? result.mode;
  const isDaily = effectiveMode === 'daily';
  const n = isDaily && date ? dailyNumber(date) : 0;
  const diffLabel = DIFF_LABEL[result.difficulty] ?? result.difficulty;

  let header: string;
  if (isDaily && n > 0) {
    header = `GridNova Daily #${n} · ${diffLabel}`;
  } else if (effectiveMode === 'time-attack') {
    const tier = timeAttackTier ? ` (${TIER_LABEL[timeAttackTier]})` : '';
    header = `GridNova Time Attack${tier}`;
  } else if (effectiveMode === 'random') {
    header = `GridNova Random · ${diffLabel}`;
  } else if (effectiveMode === 'monthly') {
    header = 'GridNova Monthly Challenge';
  } else if (effectiveMode === 'book') {
    header = `GridNova Book Mode · ${diffLabel}`;
  } else {
    header = `GridNova · ${diffLabel}`;
  }

  const stats: string[] = [`Time ${formatTime(result.timeSeconds)}`];
  if (result.mistakes === 0 && result.hintsUsed === 0) stats.push('Perfect');
  else if (result.mistakes === 0) stats.push('No mistakes');
  else stats.push(`Mistakes ${result.mistakes}`);
  if (rank && rank > 0) stats.push(`Rank #${rank}`);
  if (effectiveMode === 'random' && streak && streak > 0) stats.push(`Streak ${streak}`);

  return [
    header,
    '',
    stats.join('  ·  '),
    challengeUrl ?? buildShareUrl(referralCode),
  ].join('\n');
}
