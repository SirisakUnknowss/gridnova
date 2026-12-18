import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import type { GameInProgress } from '../../src/lib/local-db';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../../src/lib/supabase', () => ({ supabase: { rpc } }));
vi.mock('../../src/lib/api', () => ({ getSessionId: () => 'guest-a' }));

beforeEach(() => {
  vi.resetModules();
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, value: string) => store.set(k, value),
  });
  rpc.mockReset().mockReturnValue({ abortSignal: async () => ({ data: false, error: null }) });
});
afterEach(() => { vi.unstubAllGlobals(); });

it('offers a first game once and preserves completion across reload', async () => {
  const first = await import('../../src/lib/first-play');
  expect(await first.newGuest([])).toBe(true);
  first.rememberStart();
  vi.resetModules();
  expect(await (await import('../../src/lib/first-play')).newGuest([])).toBe(false);
});

it('excludes prior server history even when no local board remains', async () => {
  localStorage.setItem('sudoku_session_id_v1', 'guest-a');
  rpc.mockReturnValueOnce({ abortSignal: async () => ({ data: true }) });
  const { newGuest } = await import('../../src/lib/first-play');
  expect(await newGuest([])).toBe(false);
  expect(rpc).toHaveBeenCalledWith('guest_has_played', { p_session_id: 'guest-a' });
});

it('any pending game suppresses Play Now and only normal Practice can be resumed by this shortcut', async () => {
  const { newGuest, savedPractice } = await import('../../src/lib/first-play');
  const saved = { mode: 'practice', level: 'medium', started_at: 1 } as GameInProgress;
  const other: GameInProgress[] = [{ ...saved, mode: 'daily' }, { ...saved, origin: 'book' }, { ...saved, origin: 'random' }];
  expect(await newGuest(other)).toBe(false);
  expect(savedPractice(other)).toBeUndefined();
  const recent = { ...saved, started_at: 2 };
  expect(savedPractice([...other, saved, recent])).toBe(recent);
});

it('separates click from board and suppresses repeated steps on reload', async () => {
  const { milestone } = await import('../../src/lib/first-play');
  milestone('visit');
  milestone('eligible');
  milestone('click');
  milestone('click');
  milestone('signup');
  await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
  vi.resetModules();
  const next = await import('../../src/lib/first-play');
  next.milestone('visit');
  next.milestone('click');
  next.milestone('board');
  next.milestone('easy');
  next.milestone('three');
  next.milestone('win');
  next.milestone('signup');
  await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(8));
  expect(rpc.mock.calls.map(([, args]) => args.p_step)).toEqual([
    'visit', 'eligible', 'click', 'board', 'easy', 'three', 'win', 'signup',
  ]);
});

it('resumes only today’s regular Daily from an article', async () => {
  const { savedForLink } = await import('../../src/lib/first-play');
  const today = '2026-12-18';
  const daily = { mode: 'daily', date: today } as GameInProgress;
  const other: GameInProgress[] = [{ ...daily, origin: 'monthly' }, { ...daily, date: '2026-12-17' }];
  expect(savedForLink(other, 'daily', today)).toBeUndefined();
  expect(savedForLink([...other, daily], 'daily', today)).toBe(daily);
});

it('preserves matching practice progress without opening another mode', async () => {
  const { savedForLink } = await import('../../src/lib/first-play');
  const game = { mode: 'practice', level: 'medium', started_at: 1 } as GameInProgress;
  const games: GameInProgress[] = [game, { ...game, origin: 'book', started_at: 2 }, { ...game, level: 'hard', started_at: 3 }];
  expect(savedForLink(games, 'medium', '')).toBe(game);
  expect(savedForLink(games, 'easy', '')).toBeUndefined();
});
