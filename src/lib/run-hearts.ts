import { supabase } from './supabase';
import { consumeGuestHeart, refundGuestHeart, type ConsumeResult } from './hearts';

export interface HeartRun {
  id: string;
  owner: string | null;
  mode: 'daily' | 'time-attack';
}

type Settlement = 'win' | 'cancel' | 'legacy';
const prefix = 'gn_heart_pending:';
const active = new Set<string>();

async function request(run: HeartRun, action: Settlement | 'start') {
  const { data, error } = await supabase
    .rpc('run_heart', {
      p_run: run.id,
      p_mode: run.mode,
      p_owner: run.owner,
      p_action: action,
    })
    .abortSignal(AbortSignal.timeout(12000));
  if (error || !data) throw new Error('Heart service unavailable');
  return data as ConsumeResult;
}

export async function settleRun(run: HeartRun, action: Settlement) {
  if (!run.owner) {
    refundGuestHeart(run.id);
    return;
  }
  const key = prefix + run.id;
  active.delete(key);
  try {
    localStorage.setItem(key, JSON.stringify({ run, action }));
    if ((await request(run, action)).ok) localStorage.removeItem(key);
  } catch {
    /* Retry after reconnect or sign-in. */
  }
}

export async function retryHearts(owner: string) {
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix) || active.has(key)) continue;
    try {
      const { run, action, expires } = JSON.parse(localStorage.getItem(key) ?? '{}');
      if (run?.owner === owner && (!expires || expires <= Date.now())) await settleRun(run, action);
    } catch {
      /* Ignore invalid local records. */
    }
  }
}

export async function chargeRun(run: HeartRun) {
  if (!run.owner) return consumeGuestHeart();
  const key = prefix + run.id;
  // Write before dispatch so an interrupted page can reconcile an unknown commit.
  const expires = Date.now() + 20000;
  localStorage.setItem(key, JSON.stringify({ run, action: 'cancel', expires }));
  active.add(key);
  try {
    const result = await request(run, 'start');
    if (Date.now() >= expires) throw new Error('Start expired');
    if (!result.ok && result.reason !== 'no_hearts') throw new Error('Start rejected');
    if (!result.consumed) finishStart(run);
    return result;
  } catch (error) {
    void settleRun(run, 'cancel');
    throw error;
  }
}

export function finishStart(run: HeartRun) {
  const key = prefix + run.id;
  active.delete(key);
  if (run.owner) localStorage.removeItem(key);
}
