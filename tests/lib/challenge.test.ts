import { describe, expect, it } from 'vitest';
import {
  buildChallengeText,
  buildChallengeUrl,
  compareChallengeResult,
  decodeChallenge,
  encodeChallenge,
  readChallengeFromSearch,
} from '../../src/lib/challenge';
import { buildResultText } from '../../src/lib/share/text-result';
import type { GameResult } from '../../src/ui/views/game';

const baseResult: GameResult = {
  mode: 'practice',
  difficulty: 'medium',
  timeSeconds: 192,
  mistakes: 0,
  hintsUsed: 0,
  score: 1450,
  moves: [],
  startedAt: '2026-11-29T00:00:00Z',
  completedAt: '2026-11-29T00:03:12Z',
  puzzle: Array.from({ length: 9 }, () => Array(9).fill(0)),
};

describe('Challenge a Friend', () => {
  it('encodes and decodes a valid challenge round-trip', () => {
    const token = encodeChallenge({
      seed: 'practice:medium:42',
      difficulty: 'medium',
      targetTime: 192,
      challenger: 'Alex',
    });
    expect(decodeChallenge(token)).toEqual({
      seed: 'practice:medium:42',
      difficulty: 'medium',
      targetTime: 192,
      challenger: 'Alex',
    });
  });

  it('rejects malformed or tampered tokens', () => {
    expect(decodeChallenge('')).toBeNull();
    expect(decodeChallenge('not-valid-base64!!!')).toBeNull();
    const badDiff = btoa(JSON.stringify({ s: 'seed1', d: 'impossible', t: 100, n: 'Alex' }));
    expect(decodeChallenge(badDiff)).toBeNull();
    const badTime = btoa(JSON.stringify({ s: 'seed1', d: 'easy', t: -5, n: 'Alex' }));
    expect(decodeChallenge(badTime)).toBeNull();
  });

  it('builds challenge URL with optional referral code and parses it back', () => {
    const url = buildChallengeUrl(
      { seed: 'random:12345', difficulty: 'hard', targetTime: 245, challenger: 'Mina' },
      'ABC123',
    );
    expect(url).toContain('https://gridnova.pages.dev/?c=');
    expect(url).toContain('&ref=ABC123');
    const parsed = readChallengeFromSearch(new URL(url).search);
    expect(parsed).toEqual({
      seed: 'random:12345',
      difficulty: 'hard',
      targetTime: 245,
      challenger: 'Mina',
    });
  });

  it('builds English-only share text and compares win/tie/loss outcomes', () => {
    const challenge = { seed: 'book:easy:7', difficulty: 'easy' as const, targetTime: 120, challenger: 'Sam' };
    const text = buildChallengeText(challenge);
    expect(text).toContain('GridNova Challenge · Easy');
    expect(text).toContain("Beat Sam's 02:00");

    expect(compareChallengeResult(challenge, 102)).toEqual({
      won: true,
      tied: false,
      diffSeconds: 18,
      message: 'You beat Sam by 00:18!',
    });
    expect(compareChallengeResult(challenge, 120)).toEqual({
      won: true,
      tied: true,
      diffSeconds: 0,
      message: "You tied Sam's 02:00!",
    });
    expect(compareChallengeResult(challenge, 135)).toEqual({
      won: false,
      tied: false,
      diffSeconds: 15,
      message: 'Sam was 00:15 faster — try again?',
    });
  });
});

describe('buildResultText mode-aware formatting', () => {
  it('formats Time Attack with tier and rank', () => {
    const text = buildResultText({
      result: baseResult,
      mode: 'time-attack',
      timeAttackTier: 'rush',
      rank: 3,
      referralCode: 'REF99',
    });
    expect(text).toContain('GridNova Time Attack (Rush)');
    expect(text).toContain('Rank #3');
    expect(text).toContain('https://gridnova.pages.dev/?ref=REF99');
  });

  it('formats Random Mode with streak and optional challenge URL', () => {
    const text = buildResultText({
      result: baseResult,
      mode: 'random',
      streak: 5,
      challengeUrl: 'https://gridnova.pages.dev/?c=test123',
    });
    expect(text).toContain('GridNova Random · Medium');
    expect(text).toContain('Streak 5');
    expect(text).toContain('https://gridnova.pages.dev/?c=test123');
  });
});
