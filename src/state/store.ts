// =====================================================================
// Global state (Zustand)
// =====================================================================
import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';

type View = 'loading' | 'login' | 'home' | 'game' | 'leaderboard' | 'shop' | 'profile' | 'settings' | 'stages';

interface Equipped {
  frame_id?: string | null;
  theme_id: string | null;
  background_id: string | null;
  board_color_id: string | null;
  avatar: { emoji?: string; [k: string]: unknown };
}

interface AppState {
  accountRevision: number;
  user: User | null;
  profile: { username?: string; display_name?: string; avatar_url?: string; country?: string; bio?: string } | null;
  coins: number;
  xp: number;
  level: number;
  currentStreak: number;
  longestStreak: number;
  /** UTC date (YYYY-MM-DD) of the last Daily the player finished, if any. */
  lastDailyPlayed: string | null;
  equipped: Equipped;
  inventory: string[]; // item ids owned
  currentView: View;

  // Global hearts (energy). Server-authoritative — see src/lib/hearts.ts.
  hearts: number;
  heartsMax: number;
  heartsRegenMinutes: number;
  heartsLastRegenAt: string | null;
  heartsInfinite: boolean;
  heartsInfiniteUntil: string | null;

  setUser: (user: User | null) => void;
  setProfile: (p: AppState['profile']) => void;
  setCoins: (n: number) => void;
  setXp: (n: number) => void;
  setLevel: (n: number) => void;
  setStreak: (n: number) => void;
  setEquipped: (e: Partial<Equipped>) => void;
  setInventory: (ids: string[]) => void;
  addToInventory: (id: string) => void;
  setView: (v: View) => void;
  setHearts: (h: {
    hearts: number;
    max: number;
    regen_minutes: number;
    last_regen_at: string | null;
    infinite: boolean;
    infinite_until: string | null;
  }) => void;
}

export const useStore = create<AppState>((set, get) => ({
  accountRevision: 0,
  user: null,
  profile: null,
  coins: 0,
  xp: 0,
  level: 1,
  currentStreak: 0,
  longestStreak: 0,
  lastDailyPlayed: null,
  equipped: { theme_id: null, background_id: null, board_color_id: null, avatar: { emoji: '👤' } },
  inventory: [],
  currentView: 'loading',

  hearts: 5,
  heartsMax: 5,
  heartsRegenMinutes: 30,
  heartsLastRegenAt: null,
  heartsInfinite: false,
  heartsInfiniteUntil: null,

  setUser: (user) => set(get().user?.id === user?.id ? { user } : {
    accountRevision: get().accountRevision + 1,
    user, profile: null, inventory: [], coins: 0, xp: 0, level: 1, currentStreak: 0, longestStreak: 0,
    lastDailyPlayed: null,
    equipped: { theme_id: null, background_id: null, board_color_id: null, frame_id: null, avatar: { emoji: '👤' } },
  }),
  setProfile: (profile) => set({ profile }),
  setCoins: (coins) => set({ coins }),
  setXp: (xp) => set({ xp }),
  setLevel: (level) => set({ level }),
  setStreak: (currentStreak) => set({ currentStreak }),
  setEquipped: (patch) => set({ equipped: { ...get().equipped, ...patch } }),
  setInventory: (inventory) => set({ inventory }),
  addToInventory: (id) => set({ inventory: Array.from(new Set([...get().inventory, id])) }),
  setView: (currentView) => set({ currentView }),
  setHearts: (h) => set({
    hearts: h.hearts,
    heartsMax: h.max,
    heartsRegenMinutes: h.regen_minutes,
    heartsLastRegenAt: h.last_regen_at,
    heartsInfinite: h.infinite,
    heartsInfiniteUntil: h.infinite_until,
  }),
}));

export function accountScope(): () => boolean {
  const { accountRevision, user } = useStore.getState();
  return () => useStore.getState().accountRevision === accountRevision && useStore.getState().user?.id === user?.id;
}
