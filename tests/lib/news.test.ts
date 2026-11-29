import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/supabase', () => ({ getSupabase: () => null }));
vi.mock('../../src/lib/platform', () => ({ IS_CRAZYGAMES: false }));
vi.mock('../../src/lib/retention-prompts', () => ({
  canEnablePushReminders: () => false,
  hasNativeInstallPrompt: () => false,
  isIosDevice: () => false,
  isPwaInstalled: () => true,
}));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('publishes the Christmas news at the December UTC boundary without a forced reload', async () => {
  vi.setSystemTime(new Date('2026-11-30T23:59:59Z'));
  const { loadNews } = await import('../../src/lib/news');
  expect((await loadNews()).some((item) => item.id === 'builtin:christmas-day-2026-12')).toBe(false);

  vi.setSystemTime(new Date('2026-12-01T00:00:00Z'));
  expect((await loadNews()).map((item) => item.id)).toContain('builtin:christmas-day-2026-12');
});
