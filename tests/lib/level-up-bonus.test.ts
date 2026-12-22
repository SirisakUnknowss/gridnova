import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVEL_UP_COINS } from '../../src/lib/level';

const dir = 'supabase/migrations';

describe('level-up bonus', () => {
  it('is paid by the live grant_xp at the rate the popup shows', () => {
    const latest = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
      .filter((sql) => /create or replace function (public\.)?grant_xp\(/i.test(sql))
      .at(-1);
    expect(latest).toContain(`grant_coins(p_user_id, ${LEVEL_UP_COINS} * (v_level - v_old_level), 'level_up_bonus'`);
  });
});
