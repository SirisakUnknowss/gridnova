import { useStore } from '@state/store';

// The server keeps coins, XP and level for accounts only. The CrazyGames build
// has no accounts, so without this every visit there starts over at level 1.
const KEY = 'gn_guest_progress_v1';
const MAX_LEVEL = 100;

interface GuestProgress { coins: number; xp: number; level: number }

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

export function loadGuestProgress(): GuestProgress | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<GuestProgress> | null;
    if (!saved || !isCount(saved.coins) || !isCount(saved.xp) || !isCount(saved.level)) return null;
    if (saved.level < 1 || saved.level > MAX_LEVEL) return null;
    return { coins: saved.coins, xp: saved.xp, level: saved.level };
  } catch {
    return null; // Unreadable or blocked storage: play on with a fresh start.
  }
}

export function keepGuestProgress(): () => void {
  const saved = loadGuestProgress();
  if (saved) useStore.setState(saved);
  return useStore.subscribe(({ coins, xp, level }, prev) => {
    if (coins === prev.coins && xp === prev.xp && level === prev.level) return;
    try { localStorage.setItem(KEY, JSON.stringify({ coins, xp, level })); } catch { /* Keep this session usable without storage. */ }
  });
}

/** Takes coins from the on-device balance. Same result shape as the spend_coins RPC. */
export function spendGuestCoins(amount: number): { ok: boolean; balance: number; reason?: string } {
  const { coins } = useStore.getState();
  if (!isCount(amount) || !amount || coins < amount) return { ok: false, balance: coins, reason: 'insufficient_coins' };
  const balance = coins - amount;
  useStore.setState({ coins: balance });
  return { ok: true, balance };
}
