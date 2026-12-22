import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const LOCKED = ['grant_coins', 'grant_xp', 'bump_streak_for_today', 'admin_adjust_coins'];
const LOCKDOWN = '20261222080000_lock_reward_functions.sql';
const dir = 'supabase/migrations';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

describe('reward functions', () => {
  it.each(LOCKED)('%s stays callable by the server only', (fn) => {
    const lock = readFileSync(`${dir}/${LOCKDOWN}`, 'utf8');
    expect(lock).toMatch(new RegExp(`revoke all on function public\\.${fn}\\(.*from public, anon, authenticated;`));
    // Dropping and recreating a function restores the default PUBLIC grant.
    const reopened = new RegExp(
      `drop function[^;]*\\b${fn}\\b|grant [^;]*\\b${fn}\\b[^;]*to [^;]*(public|anon|authenticated)`, 'i');
    for (const f of files.filter((name) => name > LOCKDOWN)) {
      expect(readFileSync(`${dir}/${f}`, 'utf8'), f).not.toMatch(reopened);
    }
  });
});
