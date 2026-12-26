import { beforeEach, afterEach, expect, it, vi } from 'vitest';

const KEY = 'gn_guest_progress_v1';

beforeEach(() => {
  vi.resetModules();
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

// Fresh modules stand in for a page reload; the boot code gives guests 100 coins first.
async function visit() {
  vi.resetModules();
  const { useStore } = await import('../../src/state/store');
  const { keepGuestProgress } = await import('../../src/lib/guest-progress');
  useStore.setState({ coins: 100 });
  keepGuestProgress();
  return useStore;
}
const progress = (store: Awaited<ReturnType<typeof visit>>) => {
  const { coins, xp, level } = store.getState();
  return { coins, xp, level };
};

it('starts a new player with the normal defaults', async () => {
  expect(progress(await visit())).toEqual({ coins: 100, xp: 0, level: 1 });
});

it('brings coins, XP and level back on the next visit', async () => {
  const first = await visit();
  first.setState({ coins: 202 });
  first.setState({ xp: 183, level: 3 });
  first.setState({ coins: 302 });
  expect(progress(await visit())).toEqual({ coins: 302, xp: 183, level: 3 });
});

it('keeps a balance that was spent down to zero', async () => {
  (await visit()).setState({ coins: 0 });
  expect(progress(await visit()).coins).toBe(0);
});

it('does not write when something else in the store changes', async () => {
  const store = await visit();
  const setItem = vi.spyOn(localStorage, 'setItem');
  store.setState({ hearts: 2 });
  expect(setItem).not.toHaveBeenCalled();
});

it.each([
  '{broken', 'null', '[]', '{"coins":50}',
  '{"coins":-5,"xp":0,"level":2}', '{"coins":"900","xp":0,"level":2}',
  '{"coins":5,"xp":0,"level":0}', '{"coins":5,"xp":0,"level":101}', '{"coins":1e999,"xp":0,"level":2}',
])('ignores a damaged save: %s', async (raw) => {
  localStorage.setItem(KEY, raw);
  expect(progress(await visit())).toEqual({ coins: 100, xp: 0, level: 1 });
});

it('still runs when storage is blocked', async () => {
  vi.stubGlobal('localStorage', { getItem: () => { throw new Error(); }, setItem: () => { throw new Error(); } });
  const store = await visit();
  store.setState({ coins: 150 });
  expect(store.getState().coins).toBe(150);
});

it('takes spent coins off the balance and remembers it next visit', async () => {
  const store = await visit();
  const { spendGuestCoins } = await import('../../src/lib/guest-progress');
  store.setState({ coins: 350, xp: 40, level: 3 });
  expect(spendGuestCoins(50)).toEqual({ ok: true, balance: 300 });
  expect(spendGuestCoins(300)).toEqual({ ok: true, balance: 0 });
  expect(progress(await visit())).toEqual({ coins: 0, xp: 40, level: 3 });
});

it('refuses to spend more than the balance or a non-positive amount', async () => {
  const store = await visit();
  const { spendGuestCoins } = await import('../../src/lib/guest-progress');
  for (const amount of [101, 0, -50, 1.5, NaN, Infinity]) expect(spendGuestCoins(amount).ok).toBe(false);
  expect(store.getState().coins).toBe(100);
});
