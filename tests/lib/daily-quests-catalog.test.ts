import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const MIGRATION_PATH = resolve(
  __dirname,
  '../../supabase/migrations/20261202071000_expand_daily_quests_and_balanced_randomizer.sql',
);
const QUESTS_VIEW_PATH = resolve(__dirname, '../../src/ui/views/quests.ts');

const ROW_RE =
  /\(\s*([123])\s*,\s*'([a-z_]+)'\s*,\s*'([a-z0-9_]+)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'([a-z_]+)'\s*,\s*(NULL|'[^']*')\s*,\s*'((?:''|[^'])*)'\s*\)/g;

describe('daily quest expanded catalog migration', () => {
  const sql = readFileSync(MIGRATION_PATH, 'utf8');
  const questsView = readFileSync(QUESTS_VIEW_PATH, 'utf8');

  const rows = [...sql.matchAll(ROW_RE)].map((m) => ({
    tier: Number(m[1]),
    category: m[2],
    questId: m[3],
    target: Number(m[4]),
    coin: Number(m[5]),
    xp: Number(m[6]),
    triggerType: m[7],
    triggerParam: m[8],
    description: m[9].replace(/''/g, "'"),
  }));

  it('contains 47 unique quests across all 3 tiers', () => {
    expect(rows.length).toBe(47);
    const ids = new Set(rows.map((r) => r.questId));
    expect(ids.size).toBe(rows.length);
    for (const r of rows) {
      expect(r.questId.startsWith(`t${r.tier}_`)).toBe(true);
      expect(r.target).toBeGreaterThan(0);
      expect(r.coin).toBeGreaterThan(0);
      expect(r.xp).toBeGreaterThan(0);
      expect(r.description.length).toBeGreaterThan(5);
      // In-app copy must be English-only
      expect(/[\u0E00-\u0E7F]/.test(r.description)).toBe(false);
    }
  });

  it('has enough distinct non-monthly categories per tier to always pick 5 unique categories', () => {
    const catsByTier = (tier: number) =>
      new Set(rows.filter((r) => r.tier === tier && r.category !== 'monthly').map((r) => r.category));

    expect(catsByTier(3).size).toBeGreaterThanOrEqual(5);
    expect(catsByTier(2).size).toBeGreaterThanOrEqual(5);
    expect(catsByTier(1).size).toBeGreaterThanOrEqual(5);
  });

  it('handles every catalog trigger_type in recompute_daily_quests and quests.ts icons', () => {
    const recomputeBlock = sql.slice(
      sql.indexOf('CREATE OR REPLACE FUNCTION public.recompute_daily_quests'),
      sql.indexOf('CREATE OR REPLACE FUNCTION public.seed_daily_quests'),
    );
    const triggerTypes = new Set(rows.map((r) => r.triggerType));
    for (const t of triggerTypes) {
      expect(recomputeBlock).toContain(`q.trigger_type = '${t}'`);
      expect(questsView).toContain(`${t}:`);
    }
  });
});
