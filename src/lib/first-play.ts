import type { Difficulty } from '../engine/types';
import { getSessionId } from './api';
import { IS_CRAZYGAMES } from './platform';
import { supabase } from './supabase';
import type { GameInProgress } from './local-db';

const startedKey = 'gn_played_v1';
type Step = 'visit' | 'eligible' | 'click' | 'board' | 'easy' | 'three' | 'win' | 'loss' | 'signup';
const sent = new Set<string>();
let pending = Promise.resolve();

export function milestone(step: Step) {
  // The guest funnel ends in a signup, which CrazyGames players can't reach —
  // counting them would only drag its rates down.
  if (IS_CRAZYGAMES) return;
  const day = new Date().toISOString().slice(0, 10);
  const key = 'gn_milestone_' + step;
  const session = getSessionId();
  const receipt = session + day;
  if (sent.has(key + receipt) || localStorage.getItem(key) === receipt) return;
  if (step === 'signup' && !['win', 'loss'].some(end => {
    const endKey = 'gn_milestone_' + end;
    return sent.has(endKey + receipt) || localStorage.getItem(endKey) === receipt;
  })) return;
  sent.add(key + receipt);
  pending = pending.then(async () => {
    const { error } = await supabase.rpc('guest_milestone', { p_session_id: session, p_step: step })
      .abortSignal(AbortSignal.timeout(5000));
    if (error) sent.delete(key + receipt);
    else localStorage.setItem(key, receipt);
  }).catch(() => { sent.delete(key + receipt); });
}

export function hasStarted() {
  return localStorage.getItem(startedKey) === '1';
}

export function rememberStart() {
  localStorage.setItem(startedKey, '1');
}

export async function newGuest(games: GameInProgress[]) {
  if (games.length || hasStarted()) {
    rememberStart();
    return false;
  }
  if (localStorage.getItem('sudoku_session_id_v1')) {
    const { data, error } = await supabase.rpc('guest_has_played', { p_session_id: getSessionId() })
      .abortSignal(AbortSignal.timeout(2000));
    if (error) return false;
    if (data) {
      rememberStart();
      return false;
    }
  }
  return true;
}

export function savedPractice(games: GameInProgress[]) {
  return games.filter(g => g.mode === 'practice' && !g.origin && g.level)
    .sort((a, b) => b.started_at - a.started_at)[0];
}

export function savedForLink(games: GameInProgress[], target: Difficulty | 'daily', today: string) {
  if (target === 'daily') {
    return games.find(g => g.mode === 'daily' && !g.origin && g.date === today);
  }
  return savedPractice(games.filter(g => g.level === target));
}
