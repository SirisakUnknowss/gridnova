// =====================================================================
// Challenge a Friend — deterministic same-seed async duel via URL
// =====================================================================
import { DIFFICULTIES, type Difficulty } from '@engine/types';
import { formatTime } from './format';
import { SITE_URL } from './share/text-result';

export interface FriendChallenge {
  seed: string;
  difficulty: Difficulty;
  targetTime: number;
  challenger: string;
}

const VALID_DIFFS = new Set<string>(DIFFICULTIES);
const MAX_SEED_LEN = 80;
const MAX_NAME_LEN = 24;

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(token: string): string | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (token.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function sanitizeChallengerName(name?: string): string {
  const trimmed = (name ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LEN);
  return trimmed || 'A friend';
}

export function encodeChallenge(challenge: FriendChallenge): string {
  const payload = {
    s: challenge.seed.slice(0, MAX_SEED_LEN),
    d: challenge.difficulty,
    t: Math.max(1, Math.round(challenge.targetTime)),
    n: sanitizeChallengerName(challenge.challenger),
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeChallenge(token: string): FriendChallenge | null {
  if (!token || token.length > 320) return null;
  const raw = fromBase64Url(token);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<{ s: unknown; d: unknown; t: unknown; n: unknown }>;
    if (typeof parsed.s !== 'string' || parsed.s.length === 0 || parsed.s.length > MAX_SEED_LEN) return null;
    if (typeof parsed.d !== 'string' || !VALID_DIFFS.has(parsed.d)) return null;
    if (typeof parsed.t !== 'number' || !Number.isFinite(parsed.t) || parsed.t < 1 || parsed.t > 86400) return null;
    const challenger = typeof parsed.n === 'string' ? sanitizeChallengerName(parsed.n) : 'A friend';
    return {
      seed: parsed.s,
      difficulty: parsed.d as Difficulty,
      targetTime: Math.round(parsed.t),
      challenger,
    };
  } catch {
    return null;
  }
}

export function readChallengeFromSearch(search: string): FriendChallenge | null {
  const params = new URLSearchParams(search);
  const token = params.get('c');
  if (!token) return null;
  return decodeChallenge(token);
}

export function buildChallengeUrl(challenge: FriendChallenge, referralCode?: string): string {
  const token = encodeChallenge(challenge);
  const code = referralCode?.trim();
  const refParam = code && code !== '—' && code !== 'GRIDNOVA' ? `&ref=${encodeURIComponent(code)}` : '';
  return `${SITE_URL}?c=${token}${refParam}`;
}

const DIFF_LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  'easy-medium': 'Easy-Medium',
  medium: 'Medium',
  'medium-hard': 'Medium-Hard',
  hard: 'Hard',
  'hard-expert': 'Hard-Expert',
  expert: 'Expert',
};

export function difficultyLabel(difficulty: Difficulty): string {
  return DIFF_LABELS[difficulty] ?? difficulty;
}

export function buildChallengeText(challenge: FriendChallenge, referralCode?: string): string {
  const url = buildChallengeUrl(challenge, referralCode);
  return [
    `GridNova Challenge · ${difficultyLabel(challenge.difficulty)}`,
    `Beat ${sanitizeChallengerName(challenge.challenger)}'s ${formatTime(challenge.targetTime)} on the exact same board!`,
    url,
  ].join('\n');
}

export interface ChallengeOutcome {
  won: boolean;
  tied: boolean;
  diffSeconds: number;
  message: string;
}

export function compareChallengeResult(challenge: FriendChallenge, timeSeconds: number): ChallengeOutcome {
  const target = Math.max(1, Math.round(challenge.targetTime));
  const actual = Math.max(0, Math.round(timeSeconds));
  const challenger = sanitizeChallengerName(challenge.challenger);
  if (actual < target) {
    const diff = target - actual;
    return {
      won: true,
      tied: false,
      diffSeconds: diff,
      message: `You beat ${challenger} by ${formatTime(diff)}!`,
    };
  }
  if (actual === target) {
    return {
      won: true,
      tied: true,
      diffSeconds: 0,
      message: `You tied ${challenger}'s ${formatTime(target)}!`,
    };
  }
  const diff = actual - target;
  return {
    won: false,
    tied: false,
    diffSeconds: diff,
    message: `${challenger} was ${formatTime(diff)} faster — try again?`,
  };
}
