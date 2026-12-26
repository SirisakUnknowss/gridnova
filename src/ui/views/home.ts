import { themeArtHTML } from '../components/theme-art';
import dailyCalendar from '@images/space/daily-calendar-fantasy.webp';
import { avatarArtHTML } from '../components/avatar-art';
import { framedAvatarHTML } from '../components/avatar-frame';
// =====================================================================
// Home view — main hub
// =====================================================================
import { useStore, accountScope } from '@state/store';
import { getMonthlyStatus } from '@lib/monthly-challenge';
import { currentMonthly } from '@lib/monthly-discovery';
import { formatCompact, formatNumber, todayUtc } from '@lib/format';
import { canOfferRestore, nextStreakMilestone, previousUtcDate, streakStatus } from '@lib/streak';
import { showStreakRestoreConfirm } from '../components/streak-restore';
import { toast } from '@lib/toast';
import { levelProgress } from '@lib/level';
import { bottomNavHTML, wireBottomNav, type BottomNavCallbacks } from '../components/bottom-nav';
import { isMuted, toggleMute } from '@lib/sound';
import { useVisitorStore } from '@state/visitor-store';
import * as api from '@lib/api';
import { difficultyForDayOfWeek } from '@engine/generator';
import { listGames, type GameInProgress } from '@lib/local-db';
import { ic } from '@ui/icons';
import { APP_VERSION } from '@lib/version';
import { ACCOUNTS_ENABLED, IS_CRAZYGAMES } from '@lib/platform';
import { countUnread, loadNews } from '@lib/news';
import { showCoffeeModal } from './coffee';
import { heartsPillHTML, wireHeartsPill, refreshHearts } from '../components/hearts';

export interface HomeViewProps {
  quickPlay?: 'new' | 'resume';
  onQuickPlay?: () => Promise<void>;
  onEnterPlayMode: () => void;
  onOpenPractice: () => void;
  onOpenQuests: () => void;
  onPlayDaily: () => void;
  onContinueDaily: (saved: GameInProgress) => void;
  onOpenDailyDetail: () => void;
  onOpenMonthly: () => void;
  onMonthlyReady?: (today: string) => void;
  onAuthAction: () => void;
  onOpenInbox: () => void;
  nav: BottomNavCallbacks;
}

function msUntilNextUtcMidnight(): number {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
  return next - now.getTime();
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function fmtCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function homeViewHTML(quickPlay?: HomeViewProps['quickPlay']): string {
  const state = useStore.getState();
  const visitorStats = useVisitorStore.getState();
  const isAnonymous = !!state.user?.is_anonymous;
  const isGuest = !state.user || isAnonymous;
  const equippedEmoji = (state.equipped.avatar?.item_id as string) ?? (state.equipped.avatar?.emoji as string) ?? null;
  const avatarUrl = state.profile?.avatar_url ?? null;
  const userIcon = avatarUrl && !state.equipped.avatar?.item_id
    ? `<img src="${avatarUrl}" class="user-avatar-img" alt="avatar" referrerpolicy="no-referrer">`
    : equippedEmoji && equippedEmoji !== '👤'
      ? avatarArtHTML(equippedEmoji, 38)
      : isGuest ? ic.guest(38) : ic.member(38);
  const lvl = levelProgress(state.level, state.xp);
  const muted = isMuted();
  const today = todayUtc();
  const todayDifficulty = difficultyForDayOfWeek(new Date(today + 'T00:00:00Z').getUTCDay());

  return `
    <section class="view view--home">

      <!-- Header -->
      <div class="home-header">
        <button class="home-user-btn" id="user-badge" type="button" aria-label="${isGuest && ACCOUNTS_ENABLED ? 'Sign in' : 'Open profile'}">
          <span class="home-avatar">${framedAvatarHTML(userIcon, isGuest ? null : state.equipped.frame_id, 38)}</span>
        </button>
        <div class="home-header-right">
          ${ACCOUNTS_ENABLED ? heartsPillHTML() : ''}
          <span class="stat-pill">${ic.coin(13)} ${formatCompact(state.coins)}</span>
          ${IS_CRAZYGAMES ? '' : `<button class="home-icon-btn home-inbox-btn" id="inbox-btn" title="Inbox" aria-label="Inbox">
            ${ic.mail(22)}<span class="home-inbox-dot" id="inbox-dot" hidden></span>
          </button>`}
          <button class="home-icon-btn" id="mute-btn" title="${muted ? 'Unmute' : 'Mute'}">
            ${muted ? ic.soundOff(16) : ic.soundOn(16)}
          </button>
        </div>
      </div>

      <!-- Level / XP -->
      <div class="home-xp">
        <div class="home-xp-label">
          <span>Level ${lvl.level}</span>
          <span>${lvl.xpIntoLevel} / ${lvl.xpIntoLevel + lvl.xpForNext} XP</span>
        </div>
        <div class="xp-bar-track">
          <div class="xp-bar-fill" style="width:${Math.round(lvl.fraction * 100)}%"></div>
        </div>
      </div>

      ${isGuest && quickPlay ? `
        <div class="playmode-card-v2 quick-play">
          <button type="button" class="btn playmode-card-v2-btn" id="quick-play">${quickPlay === 'new' ? 'Play Now' : 'Continue Practice'}</button>
          <div class="daily-entry-note">${quickPlay === 'new' ? ACCOUNTS_ENABLED ? 'Easy Sudoku · No hearts needed' : 'Easy Sudoku' : 'Resume your saved puzzle'}</div>
        </div>
      ` : isGuest && ACCOUNTS_ENABLED ? `
        <div class="home-save-banner" id="save-banner">
          <span>Playing as a guest — save so you don't lose progress.</span>
          <button class="btn btn--primary btn--small" id="save-progress">Save progress</button>
        </div>
      ` : ''}

      <!-- Daily Puzzle — the hero. Same puzzle for everyone, ranked. -->
      <div class="playmode-card-v2 daily-hero">
        <div class="daily-hero-top">
          <div class="daily-calendar-scene">${themeArtHTML(dailyCalendar, 180, 'hero')}</div>
          <div class="playmode-card-v2-title">Daily Puzzle</div>
          <span class="daily-hero-diff">${todayDifficulty.charAt(0).toUpperCase() + todayDifficulty.slice(1)}</span>
        </div>
        <button class="btn playmode-card-v2-btn" id="home-daily-play">Play Daily <span aria-hidden="true">›</span></button>
        <button type="button" class="daily-streak-note" id="home-daily-streak" hidden disabled></button>
        <div class="daily-entry-note" id="home-daily-entry">${ACCOUNTS_ENABLED ? `${ic.heart(14)} 1 heart · Refunded on win` : 'Same puzzle for every player worldwide'}</div>
        <div class="daily-hero-stats">
          <div class="daily-hero-stat"><div class="daily-stat-icon" aria-hidden="true">${ic.daily(22)}</div><div class="daily-hero-stat-value" id="home-daily-status">Not played<br>today</div></div>
          <div class="daily-hero-stat"><div class="daily-stat-icon" aria-hidden="true">${ic.trophy(22)}</div><div class="daily-hero-stat-label">Rank</div><div class="daily-hero-stat-value" id="home-daily-rank">—</div></div>
          <div class="daily-hero-stat"><div class="daily-stat-icon" aria-hidden="true">${ic.clock(22)}</div><div class="daily-hero-stat-label">Reset</div><div class="daily-hero-stat-value" id="home-daily-countdown">--:--:--</div></div>
        </div>
        <button class="daily-hero-link" id="home-daily-more">Leaderboard &amp; recap <span aria-hidden="true">›</span></button>
      </div>

      <button class="pm-row monthly-home-entry" id="open-monthly" hidden>
        <span class="pm-row-icon">${ic.daily(40)}</span>
        <span class="pm-row-body"><span class="pm-row-title">Monthly Challenge</span><span class="pm-row-sub">This month’s puzzles &amp; rewards</span></span>
        <span class="pm-row-chevron">${ic.chevronRight(20)}</span>
      </button>

      <!-- Other modes -->
      <button class="pm-row" id="enter-play-mode">
        <span class="pm-row-icon">${ic.gamepad(40)}</span>
        <div class="pm-row-body">
          <span class="pm-row-title">Play Mode</span>
          <span class="pm-row-sub">${ACCOUNTS_ENABLED ? 'Random Mode, Time Attack &amp; more' : 'Random Mode &amp; more'}</span>
        </div>
        <span class="pm-row-chevron">${ic.chevronRight(20)}</span>
      </button>

      <!-- Practice entry -->
      <button class="pm-row" id="open-practice">
        <span class="pm-row-icon">${ic.practice(40)}</span>
        <div class="pm-row-body">
          <span class="pm-row-title">Practice</span>
          <span class="pm-row-sub">Choose your own difficulty</span>
        </div>
        <span class="pm-row-chevron">${ic.chevronRight(20)}</span>
      </button>

      <!-- Community -->
      <div class="card live-stats-card">
        <div class="live-stats-header">
          <span class="live-dot-wrap"><span class="live-dot"></span>LIVE</span>
          <span class="live-stats-title">Community</span>
        </div>
        <div class="live-stats-grid">
          <div class="ls-block ls-block--online">
            <div class="ls-value" style="color:var(--color-online)"><span id="vs-online">${visitorStats.loaded ? fmtCount(visitorStats.online) : '—'}</span></div>
            <div class="ls-label">online now</div>
            <div class="ls-sub">
              <span>${ic.guest(11)} <span id="vs-online-guests">${visitorStats.loaded ? fmtCount(visitorStats.online_guests) : '—'}</span></span>
              <span>${ic.member(11)} <span id="vs-online-members">${visitorStats.loaded ? fmtCount(visitorStats.online_members) : '—'}</span></span>
            </div>
          </div>
          <div class="ls-divider"></div>
          <div class="ls-block">
            <div class="ls-value"><span id="vs-today">${visitorStats.loaded ? fmtCount(visitorStats.today) : '—'}</span></div>
            <div class="ls-label">visitors today</div>
            <div class="ls-sub">
              <span>${ic.guest(11)} <span id="vs-today-guests">${visitorStats.loaded ? fmtCount(visitorStats.today_guests) : '—'}</span></span>
              <span>${ic.member(11)} <span id="vs-today-members">${visitorStats.loaded ? fmtCount(visitorStats.today_members) : '—'}</span></span>
            </div>
          </div>
          <div class="ls-divider"></div>
          <div class="ls-block">
            <div class="ls-value"><span id="vs-total">${visitorStats.loaded ? fmtCount(visitorStats.total) : '—'}</span></div>
            <div class="ls-label">all time</div>
            <div class="ls-sub"><span>visitors</span></div>
          </div>
        </div>
      </div>

      <!-- Quests entry -->
      <button class="pm-row" id="open-quests"${ACCOUNTS_ENABLED ? '' : ' hidden'}>
        <span class="pm-row-icon">${ic.quests(30)}</span>
        <div class="pm-row-body">
          <div class="pm-row-title-line">
            <span class="pm-row-title">Quests</span>
            <span class="pm-row-claim-badge" id="quests-claim-badge" style="display:none;"></span>
          </div>
          <span class="pm-row-sub" id="quests-sub">${isGuest ? 'Sign in to see daily & weekly quests' : 'Daily & weekly challenges'}</span>
          <div class="pm-row-progress" id="quests-progress" style="display:none;">
            <div class="pm-row-progress-fill" id="quests-progress-fill"></div>
          </div>
        </div>
        <span class="pm-row-chevron">${ic.chevronRight(20)}</span>
      </button>

      <div class="app-version-row">
        ${import.meta.env.VITE_APP_ENV === 'staging' ? '<span class="env-badge env-badge--staging">STAGING</span>' : ''}
        <span>v${APP_VERSION}</span>
      </div>
      ${IS_CRAZYGAMES ? '' : '<button type="button" class="home-coffee-link" id="home-coffee">Enjoying GridNova? Buy me a coffee</button>'}

    </section>
    ${bottomNavHTML('home')}
  `;

}

export function mountHomeView(root: HTMLElement, props: HomeViewProps): { unmount: () => void } {
  const sameAccount = accountScope();
  let alive = true;
  let monthlyToday: string | null = null;
  let checkingMonth = false;
  const state = useStore.getState();
  const today = todayUtc();
  root.innerHTML = homeViewHTML(props.quickPlay);
  const quick = root.querySelector<HTMLButtonElement>('#quick-play');
  quick?.addEventListener('click', async () => {
    if (quick.disabled || !sameAccount() || !alive) return;
    quick.disabled = true;
    try { await props.onQuickPlay?.(); }
    finally { if (alive) quick.disabled = false; }
  });
  const monthlyEntry = root.querySelector<HTMLButtonElement>('#open-monthly')!;
  const notifyMonth = () => {
    if (!alive || !sameAccount()) return;
    monthlyEntry.hidden = !ACCOUNTS_ENABLED || !currentMonthly(monthlyToday);
    if (!monthlyEntry.hidden && monthlyToday) props.onMonthlyReady?.(monthlyToday);
  };
  const refreshMonth = async () => {
    if (checkingMonth) return;
    checkingMonth = true;
    try {
      const status = await getMonthlyStatus();
      if (!alive || !sameAccount()) return;
      monthlyToday = status.today;
    } catch { monthlyToday = null; }
    finally { checkingMonth = false; notifyMonth(); }
  };
  void refreshMonth();
  const monthlyClock = window.setInterval(() => { void refreshMonth(); }, 60000);
  const monthlyNotice = window.setInterval(notifyMonth, 3000);
  const visible = () => { if (document.visibilityState === 'visible') void refreshMonth(); };
  document.addEventListener('visibilitychange', visible);

  root.querySelector('#enter-play-mode')?.addEventListener('click', props.onEnterPlayMode);
  root.querySelector('#open-practice')?.addEventListener('click', props.onOpenPractice);
  root.querySelector('#open-quests')?.addEventListener('click', props.onOpenQuests);
  root.querySelector('#open-monthly')?.addEventListener('click', props.onOpenMonthly);
  root.querySelector('#home-coffee')?.addEventListener('click', () => showCoffeeModal());
  root.querySelector('#home-daily-more')?.addEventListener('click', props.onOpenDailyDetail);

  // --- Daily hero: countdown + rank + play/continue state ---
  const countdownEl = root.querySelector<HTMLElement>('#home-daily-countdown')!;
  const tick = () => { countdownEl.textContent = formatCountdown(msUntilNextUtcMidnight()); };
  tick();
  const countdownHandle = window.setInterval(tick, 1000);

  const playBtn = root.querySelector<HTMLButtonElement>('#home-daily-play')!;
  let savedGame: GameInProgress | null = null;
  let alreadyCompleted = false;

  playBtn.addEventListener('click', () => {
    if (alreadyCompleted) return;
    if (savedGame) props.onContinueDaily(savedGame);
    else props.onPlayDaily();
  });

  // The streak only lives in Daily Recap, two taps away, so Home never said
  // what a player stands to lose by skipping today. Members see it here.
  const streakNote = root.querySelector<HTMLButtonElement>('#home-daily-streak')!;
  function renderStreakNote(playedToday: boolean) {
    const s = useStore.getState();
    if (!ACCOUNTS_ENABLED || !s.user || s.user.is_anonymous) return;
    const { status, days } = streakStatus(s.currentStreak, s.lastDailyPlayed, today);
    const live = playedToday ? 'safe' : status;
    const next = nextStreakMilestone(days);
    const reward = next ? ` · +${formatNumber(next.coins)} coins at ${next.days}` : '';

    if (days > 0 && live === 'safe') {
      streakNote.className = 'daily-streak-note';
      streakNote.innerHTML = `${ic.streak(14)} ${days}-day streak kept${reward}`;
    } else if (days > 0) {
      streakNote.className = 'daily-streak-note daily-streak-note--risk';
      streakNote.innerHTML = `${ic.streak(14)} ${days}-day streak ends today — play to keep it${reward}`;
    } else {
      streakNote.className = 'daily-streak-note';
      streakNote.innerHTML = `${ic.streak(14)} Play today to start a streak${reward}`;
    }
    streakNote.disabled = true;
    streakNote.hidden = false;
  }
  renderStreakNote(false);

  // A streak that broke on a single missed day can be bought back. Ask the
  // server only when the local state says there is plausibly something to buy.
  function offerRestore() {
    const s = useStore.getState();
    if (!ACCOUNTS_ENABLED || !s.user || s.user.is_anonymous) return;
    if (!canOfferRestore(s.currentStreak, s.lastDailyPlayed, today)) return;
    void api.getStreakRestoreOffer().then((offer) => {
      if (!offer.eligible || !offer.days || !offer.price || !sameAccount()) return;
      streakNote.className = 'daily-streak-note daily-streak-note--restore';
      streakNote.innerHTML = `${ic.streak(14)} ${offer.days}-day streak lost — restore for ${formatNumber(offer.price)} coins`;
      streakNote.disabled = false;
      streakNote.hidden = false;
      streakNote.onclick = async () => {
        const go = await showStreakRestoreConfirm({
          days: offer.days!,
          price: offer.price!,
          balance: useStore.getState().coins,
        });
        if (!go) return;
        try {
          const result = await api.restoreStreak();
          if (!result.ok) {
            toast(result.reason === 'insufficient_coins' ? 'Not enough coins' : 'Could not restore your streak');
            return;
          }
          if (typeof result.balance === 'number') useStore.setState({ coins: result.balance });
          useStore.setState({ lastDailyPlayed: previousUtcDate(today) });
          streakNote.onclick = null;
          renderStreakNote(false);
          toast(`${result.days}-day streak restored — play today to keep it`, 4000);
        } catch {
          toast('Could not restore your streak');
        }
      };
    }).catch(() => { });
  }
  offerRestore();

  function markCompleted() {
    alreadyCompleted = true;
    renderStreakNote(true);
    root.querySelector('#home-daily-status')!.textContent = 'Completed';
    root.querySelector('#home-daily-entry')!.textContent = 'Come back tomorrow for a new puzzle';
    playBtn.textContent = '✓ Completed today';
    playBtn.disabled = true;
    playBtn.classList.add('pm-detail-btn-primary--done');
  }

  // Members get their rank from the leaderboard; a rank existing also means
  // today's attempt is already spent (one attempt per day).
  void api.getMyDailyRank(today).then((rank) => {
    const rankEl = root.querySelector('#home-daily-rank');
    if (rank) {
      if (rankEl) rankEl.textContent = `#${rank.rank} / ${rank.total_players}`;
      markCompleted();
    } else if (rankEl) {
      rankEl.textContent = '—';
    }
  }).catch(() => { });

  // Guests never reach daily_leaderboard — their completion lives in
  // guest_game_history instead.
  if (!state.user?.id) {
    void api.getGuestLeaderboard(today).then((rows) => {
      const mySessionId = api.getSessionId();
      if (rows.some((r) => r.session_id === mySessionId)) markCompleted();
    }).catch(() => { });
  }

  // A save with no moves is a phantom from opening and leaving straight away —
  // don't offer "Continue" for it.
  void listGames().then((games) => {
    const saved = games.find((g) => g.mode === 'daily' && g.origin !== 'monthly' && g.date === today);
    if (!saved || alreadyCompleted || !saved.moves || saved.moves.length === 0) return;
    savedGame = saved;
    playBtn.textContent = 'Continue Daily';
    root.querySelector('#home-daily-status')!.textContent = 'In progress';
    root.querySelector('#home-daily-entry')!.textContent = ACCOUNTS_ENABLED ? 'Resume free · No extra heart' : 'Pick up where you left off';
  }).catch(() => { });
  wireBottomNav(root, props.nav, 'home');
  const unwireHearts = wireHeartsPill(root);
  void refreshHearts().then(() => {
    if (!alreadyCompleted && !savedGame && useStore.getState().heartsInfinite) {
      root.querySelector('#home-daily-entry')!.textContent = 'Infinite Hearts active · Free entry';
    }
  });
  root.querySelector('#user-badge')?.addEventListener('click', props.onAuthAction);
  root.querySelector('#save-progress')?.addEventListener('click', props.onAuthAction);
  root.querySelector('#mute-btn')?.addEventListener('click', (e) => {
    const nowMuted = toggleMute();
    const btn = e.currentTarget as HTMLButtonElement;
    btn.innerHTML = nowMuted ? ic.soundOff(16) : ic.soundOn(16);
    btn.title = nowMuted ? 'Unmute' : 'Mute';
  });

  root.querySelector('#inbox-btn')?.addEventListener('click', props.onOpenInbox);
  const refreshInboxDot = () => {
    void loadNews().then((news) => {
      const dot = root.querySelector<HTMLElement>('#inbox-dot');
      if (alive && dot) dot.hidden = countUnread(news) === 0;
    });
  };
  refreshInboxDot();
  window.addEventListener('gn:news-read', refreshInboxDot);

  return { unmount() { alive = false; window.removeEventListener('gn:news-read', refreshInboxDot); window.clearInterval(monthlyClock); window.clearInterval(monthlyNotice); document.removeEventListener('visibilitychange', visible); window.clearInterval(countdownHandle); unwireHearts(); } };
}
