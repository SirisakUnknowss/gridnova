import { ic } from '@ui/icons';
import infoIcon from '@images/space/replacements/information.webp';
import { useStore, accountScope } from '@state/store';
import { todayUtc } from '@lib/format';
import { monthCells, monthlyDayState, rewardState, getMonthlyStatus, claimMonthlyReward, logMonthlyRewardEvent, type MonthlyStatus } from '@lib/monthly-challenge';
import { activeMonthlyCollection, type MonthlyReward } from '@lib/monthly-catalog';
import { equipReward, rewardEquipped } from '@lib/equip-reward';
import { currentMonthly } from '@lib/monthly-discovery';
import { MONTHLY_ART, monthlyThemePreview } from '../components/monthly-art';
import { bottomNavHTML, wireBottomNav, type BottomNavCallbacks } from '../components/bottom-nav';

export function mountMonthlyChallengeView(root: HTMLElement, props: { onBack: () => void; onPlay: (date: string) => Promise<void>; onSignIn: () => void; onCollection: () => void; onToast: (message: string) => void; nav: BottomNavCallbacks }) {
  const currentAccount = accountScope();
  let alive = true;
  let loading = true;
  let failed = false;
  let busy = false;
  let initialized = false;
  let status: MonthlyStatus = { today: todayUtc(), preview: false, completed: [], claimed: [] };
  let collection = activeMonthlyCollection(status.today);
  let selected = status.today.startsWith(collection.month) ? status.today : collection.start;
  const member = !!useStore.getState().user && !useStore.getState().user?.is_anonymous;
  function render() {
    if (!alive || !currentAccount()) return;
    if (!initialized) {
      root.innerHTML = `<section class="view view--monthly"><p role="status">${failed ? 'Could not load Monthly Challenge.' : 'Loading Monthly Challenge…'}</p><button class="btn" id="monthly-loading-back">Back</button>${failed ? '<button class="btn" id="monthly-loading-retry">Retry</button>' : ''}</section>`;
      root.querySelector('#monthly-loading-back')?.addEventListener('click', props.onBack);
      root.querySelector('#monthly-loading-retry')?.addEventListener('click', () => void load());
      return;
    }
    const count = status.completed.filter(date => date.startsWith(collection.month)).length;
    const before = status.today < collection.start;
    const ended = status.today > collection.end;
    const done = status.completed.includes(selected);
    root.innerHTML = `<section class="view view--monthly">
      <header class="monthly-topbar"><button class="icon-btn" id="monthly-back" aria-label="Back">${ic.back(26)}</button><h1>Monthly Challenge</h1><button class="icon-btn" id="monthly-help" aria-label="Challenge rules"><img src="${infoIcon}" width="22" height="22" alt=""></button></header>
      <div class="monthly-hero"><img src="${MONTHLY_ART[collection.hero]}" alt="${collection.heroAlt}"><div class="monthly-hero-copy"><p>${collection.label}</p><h2>${collection.title}</h2><span>${collection.subtitle}</span></div></div>
      ${status.preview ? `<p class="monthly-notice">Staging preview · ${status.today}</p>` : ''}
      <div class="monthly-surface monthly-selected"><div><h2>${collection.monthName} ${Number(selected.slice(-2))}</h2><p>Medium · Monthly puzzle</p></div><strong class="monthly-coins">${ic.coin(24)} +100 Coins</strong><button class="btn btn--primary" id="monthly-play" ${member && (loading || failed || busy || before || ended || done || selected > status.today) ? 'disabled' : ''}>${!member ? 'Sign in to play' : loading ? 'Loading…' : before ? `Opens ${collection.monthName} 1` : ended ? 'Collection ended' : done ? '✓ Completed' : 'Play monthly puzzle'}</button><small>100 Coins once per completed puzzle date.<br>1 heart · Refunded on win</small></div>
      <div class="monthly-surface monthly-progress"><strong>${count} / ${collection.days} days completed</strong><progress max="${collection.days}" value="${count}" aria-label="Completed puzzle dates"></progress><p>Play missed dates before this month ends.</p></div>
      ${failed ? '<p class="monthly-notice" role="alert">Could not load progress. <button class="btn btn--small" id="monthly-retry">Retry</button></p>' : ''}
      <div class="monthly-surface monthly-calendar" aria-label="${collection.label}"><div class="monthly-weekdays">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => `<span>${day}</span>`).join('')}</div><div class="monthly-dates">${monthCells(Number(collection.month.slice(0,4)),Number(collection.month.slice(5))).map(date => date ? `<button class="monthly-day monthly-day--${monthlyDayState(date,status.today,status.completed)}${date === selected ? ' is-selected' : ''}" data-date="${date}" aria-label="${collection.monthName} ${Number(date.slice(-2))}${status.completed.includes(date) ? ', completed' : ''}" aria-pressed="${date === selected}" ${date > status.today || before || loading || failed ? 'disabled' : ''}><span>${Number(date.slice(-2))}</span>${status.completed.includes(date) ? '<small aria-hidden="true">✓</small>' : ''}</button>` : '<span></span>').join('')}</div></div>
      <div class="monthly-rewards-heading"><h2>Monthly Rewards</h2><span>${collection.title} Collection</span></div>
      <div class="monthly-rewards">${collection.rewards.map(reward => {
        const state = rewardState(reward.days,count,status.claimed.includes(reward.id));
        const equipped = state === 'claimed' && rewardEquipped(reward);
        const action = state === 'locked'
          ? `<div class="monthly-reward-progress"><progress max="${reward.days}" value="${count}" aria-label="${reward.name} progress"></progress><span>${count} / ${reward.days}</span></div>`
          : equipped
            ? `<span class="monthly-claim monthly-claim--equipped">✓ Equipped</span>`
            : state === 'claimed'
              ? `<button class="monthly-claim monthly-claim--equip" data-equip="${reward.id}" ${busy || loading || failed ? 'disabled' : ''}>Equip</button>`
              : `<button class="monthly-claim" data-claim="${reward.id}" ${busy || loading || failed ? 'disabled' : ''}>Claim</button>`;
        return `<article class="monthly-reward monthly-surface"><strong class="monthly-milestone">${reward.days} DAYS</strong><div class="monthly-reward-preview">${rewardPreview(reward)}</div><small>${reward.type.toUpperCase()}</small><h3>${reward.name}</h3>${action}</article>`;
      }).join('')}</div><p class="monthly-footer">Days don’t need to be consecutive. Claim rewards before this month ends.</p><button class="btn btn--secondary" id="monthly-collection">My Collection</button><p class="monthly-footer">${before ? `Starts ${collection.monthName} 1, ${collection.month.slice(0,4)} · ` : ''}Puzzle dates reset at 00:00 UTC.</p>
    </section>${bottomNavHTML('home')}`;
    wireBottomNav(root,props.nav,'home');
    root.querySelector('#monthly-back')?.addEventListener('click',props.onBack);
    root.querySelector('#monthly-collection')?.addEventListener('click',props.onCollection);
    root.querySelector('#monthly-retry')?.addEventListener('click',() => void load());
    root.querySelector('#monthly-help')?.addEventListener('click',() => {
      const dialog = document.createElement('dialog');
      dialog.className = 'monthly-help';
      dialog.innerHTML = `<h2>Monthly Challenge</h2><p>Monthly puzzles and progress are separate from Daily Puzzle. Complete one puzzle for each date in ${collection.monthName}. Missed dates stay playable until ${collection.monthName} ${collection.days} (UTC). Future dates unlock at 00:00 UTC.</p><p>Earn 100 Coins once per date. Collect cosmetics at ${collection.rewards.map(reward => reward.days).join(", ")} completed dates. Days don’t need to be consecutive. Claim your cosmetics before this month ends, then equip them right from the reward card or in My Collection. This collection closes at the end of the month; previous and future collections cannot be opened.</p><form method="dialog"><button class="btn btn--primary">Got it</button></form>`;
      document.body.append(dialog); dialog.addEventListener('close',() => dialog.remove()); dialog.showModal();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-date]').forEach(button => button.addEventListener('click',() => { selected = button.dataset.date!; render(); }));
    root.querySelector('#monthly-play')?.addEventListener('click',async () => {
      if (!member) { props.onSignIn(); return; }
      if (busy) return;
      busy = true; render();
      try { await props.onPlay(selected); } catch { props.onToast('Could not start puzzle. Please try again.'); await load(); }
      finally { busy = false; render(); }
    });
    root.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach(button => button.addEventListener('click',async () => {
      if (busy) return;
      const reward = collection.rewards.find(candidate => candidate.id === button.dataset.claim);
      if (!reward) return;
      busy = true; render();
      try {
        await claimMonthlyReward(reward.id);
        if (!currentAccount()) return;
        useStore.getState().addToInventory(reward.id);
        void logMonthlyRewardEvent('monthly_reward_claimed',{ collection: collection.month, item_id: reward.id });
        await load();
        if (!alive || !currentAccount()) return;
        openClaimedDialog(reward);
      } catch { props.onToast('Could not claim reward. Please try again.'); await load(); }
      finally { busy = false; render(); }
    }));
    root.querySelectorAll<HTMLButtonElement>('[data-equip]').forEach(button => button.addEventListener('click',() => {
      const reward = collection.rewards.find(candidate => candidate.id === button.dataset.equip);
      if (reward) void equip(reward,'card');
    }));
  }
  function rewardPreview(reward: MonthlyReward) {
    return reward.type === 'Theme' ? monthlyThemePreview(reward.id) : `<img src="${MONTHLY_ART[reward.art]}" alt="${reward.name}" loading="lazy">`;
  }
  async function equip(reward: MonthlyReward, source: 'card' | 'claim_dialog'): Promise<boolean> {
    if (busy) return false;
    busy = true; render();
    void logMonthlyRewardEvent('monthly_reward_equip_clicked',{ collection: collection.month, item_id: reward.id, source });
    try {
      await equipReward(reward);
      if (!alive || !currentAccount()) return false;
      void logMonthlyRewardEvent('monthly_reward_equipped',{ collection: collection.month, item_id: reward.id, source });
      props.onToast(`${reward.name} equipped`);
      return true;
    } catch (error) {
      void logMonthlyRewardEvent('monthly_reward_equip_failed',{ collection: collection.month, item_id: reward.id, source, error_code: errorCode(error) });
      if (alive && currentAccount()) props.onToast('Could not equip reward. Please try again.');
      return false;
    }
    finally { busy = false; render(); }
  }
  function openClaimedDialog(reward: MonthlyReward) {
    const dialog = document.createElement('dialog');
    let equippedHere = false;
    dialog.className = 'monthly-help monthly-claimed';
    dialog.innerHTML = `<h2>Reward unlocked</h2><div class="monthly-claimed-preview">${rewardPreview(reward)}</div><p class="monthly-claimed-name">${reward.name}</p><p class="monthly-claimed-type">${reward.type}</p><p class="monthly-claimed-hint">Equip it now, or come back to this card any time.</p><div class="monthly-claimed-actions"><button class="btn btn--primary" id="monthly-equip-now">Equip Now</button><button class="btn btn--secondary" id="monthly-equip-later">Maybe Later</button></div>`;
    const buttons = dialog.querySelectorAll<HTMLButtonElement>('button');
    dialog.querySelector('#monthly-equip-now')?.addEventListener('click',async () => {
      buttons.forEach(button => { button.disabled = true; });
      const ok = await equip(reward,'claim_dialog');
      if (!ok) { buttons.forEach(button => { button.disabled = false; }); return; }
      equippedHere = true;
      dialog.close();
    });
    dialog.querySelector('#monthly-equip-later')?.addEventListener('click',() => dialog.close());
    dialog.addEventListener('close',() => {
      if (!equippedHere) void logMonthlyRewardEvent('monthly_reward_skipped',{ collection: collection.month, item_id: reward.id });
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
  }
  function errorCode(error: unknown): string {
    if (typeof error === 'object' && error && 'code' in error) return String((error as { code?: unknown }).code ?? 'unknown');
    if (error instanceof Error) return error.name;
    return 'unknown';
  }
  async function load() {
    loading = true; failed = false; render();
    try {
      const next = await getMonthlyStatus();
      if (!alive || !currentAccount()) return;
      const active = currentMonthly(next.today);
      if (!active) { props.onBack(); return; }
      const changed = collection.month !== active.month;
      if (changed) closeDialogs();
      collection = active;
      status = next;
      if (!initialized || changed || selected > status.today) selected = status.today;
      initialized = true;
    }
    catch { failed = true; }
    finally { loading = false; render(); }
  }
  function closeDialogs() {
    document.querySelectorAll('dialog.monthly-help').forEach(dialog => dialog.remove());
  }
  render(); void load();
  const refresh = window.setInterval(() => { if (!busy && !loading) void load(); },60000);
  return { unmount() { alive = false; clearInterval(refresh); closeDialogs(); } };
}
