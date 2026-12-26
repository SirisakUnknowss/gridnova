import { hasStarted, milestone, newGuest, savedForLink, savedPractice } from './lib/first-play';
import { chargeRun, finishStart, retryHearts, settleRun, type HeartRun } from './lib/run-hearts';
import { TIME_ATTACK_TIERS } from './engine/scoring';
import { isComplete } from './engine/validator';
import { ic } from '@ui/icons';
import { mountCollectionView } from './ui/views/collection';
import { mountShopView } from './ui/views/shop';
import { getGuestIdentity } from '@lib/guest-identity';
import { keepGuestProgress } from '@lib/guest-progress';
import loadingArt from '@images/space/loading.webp';
// =====================================================================
// Main entry point
// =====================================================================
import './ui/styles/main.css';
import { getCurrentUser, onAuthChange } from './lib/auth';
import { useStore, accountScope } from './state/store';
import * as api from './lib/api';
import { initAnalytics, captureError } from './lib/analytics';
import { migrateFromV1, shouldMigrate } from './lib/migrate-v1';
import { generatePuzzle, generateDailyPuzzle } from './engine/generator';
import type { Difficulty } from './engine/types';
import { DIFFICULTIES } from './engine/types';
import { formatNumber, todayUtc } from './lib/format';
import { isStreakMilestone, STREAK_MILESTONE_COINS } from './lib/streak';
import { toast } from './lib/toast';
import { mountHomeView } from './ui/views/home';
import { mountPlayModeView } from './ui/views/play-mode';
import { mountPracticeView } from './ui/views/practice';
import { mountDailyDetailView } from './ui/views/daily-detail';
import { mountRandomModeDetailView } from './ui/views/random-mode-detail';
import { mountRandomLeaderboardView } from './ui/views/random-leaderboard';
import { mountTimeAttackView } from './ui/views/time-attack';
import { mountTimeAttackLeaderboardView } from './ui/views/time-attack-leaderboard';
import { solve } from './engine/solver';
import type { TimeAttackTier } from './engine/scoring';
import { mountGameView, type GameResult } from './ui/views/game';
import { consumeForStart, refundForWin, refreshHearts, showHeartsModal, showHeartConfirm } from './ui/components/hearts';
import { showWinModal } from './ui/views/win-modal';
import { showShareModal } from './ui/views/share-modal';
import { showChallengeModal } from './ui/views/challenge-modal';
import {
  buildChallengeUrl,
  compareChallengeResult,
  readChallengeFromSearch,
  type FriendChallenge,
} from './lib/challenge';
import type { WinCardData } from './lib/share';
import { mountSplash } from './ui/views/splash';
import { showAuthModal } from './ui/views/auth-modal';
import { mountLeaderboardView } from './ui/views/leaderboard';
import { hasCompletedOnboarding, markOnboarded, showOnboarding } from './ui/views/onboarding';
import { mountQuestsView, getQuestsSummary } from './ui/views/quests';
import { mountProfileView } from './ui/views/profile';
import { mountAchievementsView } from './ui/views/achievements';
import { mountStatsView } from './ui/views/stats';
import { mountGlobalStatsView } from './ui/views/global-stats';
import { mountRecapView } from './ui/views/recap';
import { mountCalendarView } from './ui/views/calendar';
import { mountMonthlyChallengeView } from './ui/views/monthly-challenge';
import { startMonthlyPuzzle, submitMonthlyPuzzle, getMonthlyStatus } from './lib/monthly-challenge';
import { currentMonthly, monthlyWelcomeSeen } from './lib/monthly-discovery';
import { showMonthlyWelcome } from './ui/views/monthly-welcome';
import { mountLedgerView } from './ui/views/ledger';
import { mountSettingsView } from './ui/views/settings';
import { mountHowToPlayView } from './ui/views/how-to-play';
import { mountContactSupportView } from './ui/views/contact-support';
import { mountPrivacyPolicyView } from './ui/views/privacy-policy';
import { mountTermsOfServiceView } from './ui/views/terms-of-service';
import { showWhatsNew, shouldAutoShowWhatsNew } from './ui/views/whats-new';
import { runLaunchAnnouncements } from './ui/views/announcement';
import { mountInboxView } from './ui/views/inbox';
import { showLevelUpModal } from './ui/views/level-up';
import { applyTheme, loadCachedThemeId } from './lib/themes';
import { applyBackground } from './lib/backgrounds';
import { applyBoardColorFromItem } from './lib/board-colors';
import { initPurchases, isPremiumEntitled } from './lib/purchases';
import { setPremium } from './lib/premium';
import { applyXpGain, LEVEL_UP_COINS } from './lib/level';
import { initSound, playBgMusic, sfxCoin, sfxStreakMilestone, sfxLevelUp } from './lib/sound';
import { signOut } from './lib/auth';
import { computeDailyCoinReward, computePracticeCoinReward, computeXpReward } from './engine/scoring';
import { trackVisit, heartbeat, leaveOnline, getVisitorStats, submitGuestScore, migrateGuestScores, logView } from './lib/api';
import { useVisitorStore } from './state/visitor-store';
import { ACCOUNTS_ENABLED, IS_CRAZYGAMES, initCrazyGames } from './lib/platform';
import { initInstallPromptCapture, takeReminderOffer } from './lib/retention-prompts';
import { showReminderOffer } from './ui/components/reminder-offer';

initCrazyGames();
if (IS_CRAZYGAMES) document.documentElement.classList.add('crazygames');
initInstallPromptCapture();
import { type GameInProgress, listGames, deleteGame } from './lib/local-db';

// Show update banner when a new service worker takes control
if (!IS_CRAZYGAMES && 'serviceWorker' in navigator) {
  let refreshing = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  // Force SW to check for updates every time user opens the app (critical for PWA on home screen)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      navigator.serviceWorker.ready.then(reg => reg.update()).catch(() => {});
    }
  });
}

const root = document.getElementById('app')!;
let currentUnmount: (() => void) | null = null;
let monthlyWelcomeReady = false;

function clearView(view?: string) {
  if (currentUnmount) {
    currentUnmount();
    currentUnmount = null;
  }
  root.innerHTML = '';
  window.scrollTo(0, 0);
  if (view) {
    void logView(view, useStore.getState().user?.id);
  }
}

async function loadUserData(): Promise<void> {
  const currentAccount = accountScope();
  try {
    const [wallet, progression, profile, equipped, inventory] = await Promise.all([
      api.getWallet(),
      api.getProgression(),
      useStore.getState().user ? api.getProfile(useStore.getState().user!.id) : Promise.resolve(null),
      api.getEquipped().catch(() => null),
      api.getInventory().catch(() => null),
    ]);
    if (!currentAccount()) return;
    const set = useStore.setState;
    if (wallet) set({ coins: wallet.coins });
    if (progression) set({
      xp: Number(progression.xp),
      level: progression.level,
      currentStreak: progression.current_streak,
      longestStreak: progression.longest_streak ?? 0,
      lastDailyPlayed: progression.last_daily_played ?? null,
    });
    if (profile) set({ profile });
    if (equipped) {
      useStore.getState().setEquipped({
        theme_id: equipped.theme_id ?? null,
        background_id: equipped.background_id ?? null,
        board_color_id: (equipped as any).board_color_id ?? null,
        avatar: equipped.avatar ?? { emoji: '👤' },
        frame_id: equipped.frame_id ?? null,
      });
      const hasExplicitThemeSelection = !!loadCachedThemeId();
      if (equipped.theme_id && hasExplicitThemeSelection) applyTheme(equipped.theme_id);
      // Background is shared across themes; themes only change the colour system.
      applyBackground('bg_default');
      if ((equipped as any).board_color_id) {
        api.getShopItem((equipped as any).board_color_id)
          .then((item) => applyBoardColorFromItem(item))
          .catch(() => {});
      }
    }
    if (!equipped?.theme_id || !loadCachedThemeId()) {
      // A new account has no equipped theme yet; do not carry a stale guest cache into it.
      applyTheme(null);
    }
    if (inventory) {
      useStore.getState().setInventory((inventory as any[]).map((r) => r.item_id));
    }

    // Init RevenueCat and sync premium entitlement
    const userId = useStore.getState().user?.id;
    if (userId) {
      initPurchases(userId).then(() =>
        isPremiumEntitled().then((entitled) => setPremium(entitled))
      ).catch(() => {});
    }
  } catch (err) {
    console.warn('Failed to load user data:', err);
  }
}

window.addEventListener('online', () => {
  const owner = heartOwner();
  if (owner) void retryHearts(owner).then(refreshHearts);
});

async function handlePostLoginSync(fromGuest = false): Promise<number> {
  if (useStore.getState().user && !useStore.getState().user?.is_anonymous) milestone('signup');
  const migrated = await migrateGuestScores();
  const pendingRef = localStorage.getItem('gridnova_ref');
  if (pendingRef) {
    localStorage.removeItem('gridnova_ref');
    await api.claimReferral(pendingRef).catch(() => {});
  }
  if (fromGuest) {
    localStorage.removeItem('gn_guest_hearts_v1');
    await api.refillHeartsFull().catch(() => {});
  }
  const owner = useStore.getState().user?.id;
  if (owner) {
    void retryHearts(owner).then(refreshHearts);
    window.setTimeout(() => void retryHearts(owner).then(refreshHearts), 21000);
  }
  await loadUserData();
  await refreshHearts();
  return migrated;
}

// =====================================================================
// Routing
// =====================================================================
// Shared callbacks for the bottom nav — same in every view
const navCb = {
  onHome:         () => showHome(),
  onShop:         () => showShop(),
  onAchievements: () => showAchievements(),
  onProfile:      () => showProfile(),
};

async function loadDailyPuzzle(date: string) {
  try {
    const remote = await api.getDailyPuzzle(date);
    if (remote?.puzzle) {
      const board = stringToBoard(remote.puzzle as string);
      // daily_puzzles_public intentionally omits `solution`; solve the server
      // board directly so client and server stay in sync even if schedules differ.
      const solution = solve(board)
        ?? generatePuzzle({ difficulty: remote.difficulty as Difficulty, seed: 'daily:' + date }).solution;
      return {
        puzzle: board,
        solution,
        difficulty: remote.difficulty as Difficulty,
      };
    }
  } catch {
    // Offline or server puzzle unavailable — fall back to deterministic local generation.
  }
  return generateDailyPuzzle(date);
}

function heartOwner() {
  return useStore.getState().user?.id ?? null;
}

function dailyWin(date: string, run: HeartRun | undefined, consumed: boolean | undefined) {
  let finished = false;
  return (result: GameResult) => {
    if (finished) return;
    finished = true;
    if (run && consumed && run.owner === heartOwner()) {
      void settleRun(run, 'win').then(refreshHearts);
    } else if (!run && consumed !== false && ACCOUNTS_ENABLED && date === todayUtc()) {
      const owner = heartOwner();
      const id = owner ? '00000000-0000-4000-8000-0000' + date.replaceAll('-', '') : 'legacy-' + date;
      void settleRun({ owner, id, mode: 'daily' }, 'legacy').then(refreshHearts);
    }
    void handleWin(result, date, 'daily');
  };
}

async function playDailyResume(saved: GameInProgress) {
  if (saved.origin === 'monthly') { await playMonthly(saved.date!); return; }
  const date = saved.date!;
  const puzzleData = await loadDailyPuzzle(date);
  clearView('game_daily');
  const view = mountGameView(root, {
    mode: 'daily',
    difficulty: puzzleData.difficulty,
    puzzle: puzzleData.puzzle,
    solution: puzzleData.solution,
    date,
    resume: saved,
    heartConsumed: saved.heart_consumed,
    heartRun: saved.heart_run,
    onWin: dailyWin(date, saved.heart_run, saved.heart_consumed),
    onExit: showDailyDetail,
  });
  currentUnmount = view.unmount;
}

let offerFirstGame = false;
let resumePractice = false;

function guestPlayer() {
  const user = useStore.getState().user;
  return !user || !!user.is_anonymous;
}

function playPracticeResume(saved: GameInProgress) {
  mountPractice(saved.level as Difficulty, saved.stage ?? 1, saved, !!saved.play_now && guestPlayer());
}

async function quickPlay() {
  const sameAccount = accountScope();
  const screen = root.firstElementChild;
  const fresh = offerFirstGame && !hasStarted();
  if (fresh) milestone('click');
  try {
    const games = await listGames();
    if (!sameAccount() || !guestPlayer() || root.firstElementChild !== screen) return;
    const saved = savedPractice(games);
    if (saved) { playPracticeResume(saved); return; }
    if (!fresh || games.length || hasStarted()) {
      offerFirstGame = false;
      resumePractice = false;
      showHome();
      return;
    }
    mountPractice('easy', randomStage(), undefined, true);
  } catch (err) {
    captureError(err, { phase: 'quickPlay' });
    if (!root.querySelector('#quick-play')) showHome();
    toast('Could not open your puzzle. Please try again.');
  }
}

function showHome() {
  clearView('home');
  const quick = guestPlayer() && (resumePractice ? 'resume' : offerFirstGame && !hasStarted() ? 'new' : undefined);
  if (quick === 'new') milestone('eligible');
  let closeWelcome: (() => void) | null = null;
  const view = mountHomeView(root, {
    quickPlay: quick || undefined,
    onQuickPlay: quickPlay,
    onEnterPlayMode: showPlayMode,
    onOpenPractice: showPractice,
    onOpenQuests: showQuests,
    onOpenMonthly: showMonthlyChallenge,
    onMonthlyReady: today => {
      const collection = currentMonthly(today);
      const account = useStore.getState().user?.id ?? 'guest';
      if (quick || !monthlyWelcomeReady || !collection || closeWelcome || monthlyWelcomeSeen(account, collection.month)) return;
      if (document.querySelector('dialog[open], .modal-bg.active')) return;
      closeWelcome = showMonthlyWelcome(collection, account, showMonthlyChallenge, () => { closeWelcome = null; });
    },
    onPlayDaily: playDaily,
    onContinueDaily: (saved) => void playDailyResume(saved),
    onOpenDailyDetail: () => { dailyDetailBack = showHome; showDailyDetail(); },
    onAuthAction: openAuthAction,
    onOpenInbox: () => showInbox(showHome),
    nav: navCb,
  });
  currentUnmount = () => { view.unmount(); closeWelcome?.(); };

  // Best-effort: fill in the Quests row progress once loaded, so the
  // row hints at what's waiting before the player taps into it.
  void getQuestsSummary().then((summary) => {
    if (!summary || summary.total === 0) return;
    const subEl = document.getElementById('quests-sub');
    const badgeEl = document.getElementById('quests-claim-badge');
    const progressEl = document.getElementById('quests-progress');
    const progressFillEl = document.getElementById('quests-progress-fill');
    if (subEl) subEl.textContent = `${summary.completed}/${summary.total} done today`;
    if (progressEl && progressFillEl) {
      progressEl.style.display = 'block';
      progressFillEl.style.width = `${Math.round((summary.completed / summary.total) * 100)}%`;
    }
    if (badgeEl && summary.claimable > 0) {
      badgeEl.textContent = `${summary.claimable} to claim`;
      badgeEl.style.display = 'inline-block';
    }
  });
}

function showQuests() {
  clearView('quests');
  const view = mountQuestsView(root, { onBack: showHome, nav: navCb, onToast: toast });
  currentUnmount = view.unmount;
}

function showPlayMode() {
  clearView('play_mode');
  const view = mountPlayModeView(root, {
    onBack: showHome,
    onOpenDaily: () => { dailyDetailBack = showPlayMode; showDailyDetail(); },
    onOpenRandom: showRandomDetail,
    onOpenBook: showBook,
    onOpenTimeAttack: showTimeAttack,
    nav: navCb,
  });
  currentUnmount = view.unmount;
}

function showTimeAttack() {
  clearView('time_attack');
  const view = mountTimeAttackView(root, {
    onBack: showPlayMode,
    onStart: (tier) => void playTimeAttack(tier),
    onLeaderboard: (tier) => showTimeAttackLeaderboard(tier),
    onRequireLogin: () => showAuthModal({
      mode: 'signup',
      onSuccess: async () => {
        await handlePostLoginSync(true);
        showTimeAttack();
      },
      onCancel: showTimeAttack,
    }),
    nav: navCb,
  });
  currentUnmount = view.unmount;
}

function showTimeAttackLeaderboard(tier: TimeAttackTier) {
  clearView('time_attack_leaderboard');
  const view = mountTimeAttackLeaderboardView(root, {
    onBack: showTimeAttack,
    initialTier: tier,
    nav: navCb,
  });
  currentUnmount = view.unmount;
}

// Gate a gated-mode start (Daily / Random / Time Attack) on the global hearts
// pool. Returns whether the start may proceed and whether a heart was actually
// spent (so the caller can refund it on a win). When blocked, opens the hearts
// modal; buying Infinite there calls onRetry to re-attempt the start.
async function gateHeart(
  mode: string,
  onRetry: () => void,
  prepare?: () => Promise<HeartRun>,
): Promise<{ allowed: boolean; consumed: boolean }> {
  // Without accounts there's no way to refill, so the gate would be a dead end.
  if (!ACCOUNTS_ENABLED) {
    await prepare?.();
    return { allowed: true, consumed: false };
  }
  await refreshHearts();
  const st = useStore.getState();
  const isGuest = !st.user || !!st.user.is_anonymous;
  const infinite = st.heartsInfinite && !!st.heartsInfiniteUntil
    && new Date(st.heartsInfiniteUntil).getTime() > Date.now();

  const openBlocked = () => showHeartsModal({
    blocked: true,
    isGuest,
    onLogin: () => showAuthModal({
      isUpgrade: !!st.user?.is_anonymous,
      mode: 'signup',
      onSuccess: () => { void handlePostLoginSync(true).then(() => onRetry()); },
      onCancel: () => {},
    }),
    onPurchased: onRetry,
  });

  // Out of hearts and no buff — go straight to the out-of-hearts modal, spend nothing.
  if (!infinite && st.hearts <= 0) { openBlocked(); return { allowed: false, consumed: false }; }

  if (!infinite && !await showHeartConfirm({ hearts: st.hearts, max: st.heartsMax, isGuest })) {
    return { allowed: false, consumed: false };
  }
  if (prepare) {
    const run = await prepare();
    if (run.owner !== heartOwner()) throw new Error('Account changed');
    const result = await chargeRun(run);
    if (!result.ok) openBlocked();
    void refreshHearts();
    return { allowed: result.ok, consumed: result.consumed };
  }
  const g = await consumeForStart(mode);
  if (g.blocked) { openBlocked(); return { allowed: false, consumed: false }; }
  return { allowed: g.allowed, consumed: g.consumed };
}

let startingAttack = false;

async function playTimeAttack(tier: TimeAttackTier) {
  if (startingAttack) return;
  startingAttack = true;
  let hideLoading: (() => void) | undefined;
  let timer: number | undefined;
  let run!: HeartRun;
  let charged = false;
  let finished = false;
  const owner = heartOwner();
  try {
    let ticket!: api.TimeAttackTicket;
    let puzzle!: number[][];
    let solution!: number[][];
    const gate = await gateHeart('time-attack', () => void playTimeAttack(tier), async () => {
      hideLoading = showLoadingOverlay('Preparing your puzzle...');
      ticket = await Promise.race([
        api.startTimeAttack(tier),
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error('Timeout')), 15000);
        }),
      ]);
      const rules = TIME_ATTACK_TIERS[tier];
      if (!ticket.ticket_id || ticket.tier !== tier || ticket.seconds !== rules.seconds
          || ticket.difficulty !== rules.difficulty || !Number.isFinite(Date.parse(ticket.issued_at))
          || !/^[0-9]{81}$/.test(ticket.puzzle) || !ticket.puzzle.includes('0')) throw new Error('Invalid ticket');
      puzzle = stringToBoard(ticket.puzzle);
      const solved = solve(puzzle);
      if (!solved || !isComplete(solved)) throw new Error('Invalid puzzle');
      solution = solved;
      run = { owner, mode: 'time-attack', id: ticket.ticket_id };
      return run;
    });
    if (!gate.allowed) return;
    charged = gate.consumed;
    if (Date.now() >= Date.parse(ticket.issued_at) + ticket.seconds * 1000) throw new Error('Expired ticket');
    if (owner !== heartOwner()) throw new Error('Account changed');
    clearView('game_time_attack');
    const view = mountGameView(root, {
      mode: 'practice',
      origin: 'time-attack',
      timeAttack: {
        tier,
        ticketId: ticket.ticket_id,
        limitSeconds: ticket.seconds,
        issuedAt: ticket.issued_at,
      },
      difficulty: ticket.difficulty as Difficulty,
      puzzle,
      solution,
      onWin: (result) => {
        if (finished) return;
        finished = true;
        if (gate.consumed && run.owner === heartOwner()) void settleRun(run, 'win').then(refreshHearts);
        void handleTimeAttackWin(result, tier, ticket.ticket_id);
      },
      onExit: showTimeAttack,
      onLose: showTimeAttack,
      onNewGame: () => void playTimeAttack(tier),
    });
    currentUnmount = view.unmount;
    finishStart(run);
  } catch (err) {
    if (charged) {
      void settleRun(run, 'cancel').then(refreshHearts);
      showTimeAttack();
    }
    toast((err as Error).message === 'UNAUTHORIZED'
      ? 'Please sign in to play Time Attack.'
      : 'Could not start the run. Try again.');
  } finally {
    startingAttack = false;
    window.clearTimeout(timer);
    hideLoading?.();
  }
}

function showBook() {
  clearView('book');
  const view = mountPracticeView(root, {
    onBack: showPlayMode,
    onPlayPractice: (level) => void playBook(level as Difficulty),
    onContinuePractice: (saved) => playBookResume(saved),
    nav: navCb,
    variant: 'book',
  });
  currentUnmount = view.unmount;
}

// Daily detail is reachable from Home and from Play Mode, so Back has to go
// where the player actually came from. Tracked as state rather than a
// parameter because showDailyDetail is wired straight into addEventListener
// in several places and would receive the click Event as its first argument.
let dailyDetailBack: () => void = showPlayMode;

function showDailyDetail() {
  clearView('daily_detail');
  const view = mountDailyDetailView(root, {
    onBack: () => dailyDetailBack(),
    onPlayDaily: playDaily,
    onContinueDaily: (saved) => void playDailyResume(saved),
    onLeaderboard: showLeaderboard,
    onOpenCalendar: showCalendar,
    nav: navCb,
  });
  currentUnmount = view.unmount;
}

function showRandomDetail() {
  clearView('random_detail');
  const view = mountRandomModeDetailView(root, {
    onBack: showPlayMode,
    onPlayRandom: playRandom,
    onLeaderboard: showRandomLeaderboard,
    nav: navCb,
  });
  currentUnmount = view.unmount;
}

function showRandomLeaderboard() {
  clearView('random_leaderboard');
  const view = mountRandomLeaderboardView(root, { onBack: showRandomDetail, nav: navCb });
  currentUnmount = view.unmount;
}

function showPractice() {
  clearView('practice');
  const view = mountPracticeView(root, {
    onBack: showHome,
    onPlayPractice: (level) => playPractice(level as Difficulty),
    onContinuePractice: (saved) => playPracticeResume(saved),
    nav: navCb,
  });
  currentUnmount = view.unmount;
}

function showLeaderboard() {
  clearView('leaderboard');
  const view = mountLeaderboardView(root, { onBack: showDailyDetail, nav: navCb });
  currentUnmount = view.unmount;
}

function handleSignOut() {
  if (confirm('Sign out?')) {
    void signOut().then(() => {
      useStore.setState({ user: null, profile: null, coins: 0, xp: 0, level: 1, currentStreak: 0, longestStreak: 0, inventory: [], equipped: { theme_id: null, background_id: null, board_color_id: null, avatar: { emoji: getGuestIdentity().emoji } } });
      applyBackground('bg_default');
      applyTheme('theme_classic');
      void boot();
    });
  }
}

function showShop(avatarItemId?: string) {
  clearView('shop');
  const view = mountShopView(root, { onBack: showHome, onToast: toast, nav: navCb, avatarItemId });
  currentUnmount = view.unmount;
}

function showCollection() {
  clearView('collection');
  const view = mountCollectionView(root, { onBack: showProfile, onShop: () => showShop(), onToast: toast, nav: navCb });
  currentUnmount = view.unmount;
}

function showProfile() {
  clearView('profile');
  const view = mountProfileView(root, {
    onShopAvatar: (itemId) => showShop(itemId),
    onOpenCollection: showCollection,
    onBack: showHome,
    onOpenStats: showStats,
    onOpenAchievements: () => showAchievements(true),
    onOpenRecap: showRecap,
    onOpenLedger: showLedger,
    onOpenSettings: showSettings,
    onSignOut: handleSignOut,
    onUpgradeAccount: openAuthAction,
    onToast: toast,
    nav: navCb,
  });
  currentUnmount = view.unmount;
}

function showSettings() {
  clearView('settings');
  const view = mountSettingsView(root, {
    onBack: showProfile,
    onSignOut: handleSignOut,
    onUpgradeAccount: openAuthAction,
    onOpenHowToPlay: showHowToPlay,
    onOpenInbox: () => showInbox(showSettings),
    onOpenContactSupport: showContactSupport,
    onOpenPrivacyPolicy: showPrivacyPolicy,
    onOpenTermsOfService: showTermsOfService,
    onToast: toast,
    nav: navCb,
  });
  currentUnmount = view.unmount;
}

function showHowToPlay() {
  clearView('how_to_play');
  const view = mountHowToPlayView(root, { onBack: showSettings, nav: navCb });
  currentUnmount = view.unmount;
}

function showInbox(back: () => void) {
  clearView('inbox');
  const view = mountInboxView(root, { onBack: back, nav: navCb });
  currentUnmount = view.unmount;
}

function showContactSupport() {
  clearView('contact_support');
  const view = mountContactSupportView(root, { onBack: showSettings, nav: navCb });
  currentUnmount = view.unmount;
}

function showPrivacyPolicy() {
  clearView('privacy_policy');
  const view = mountPrivacyPolicyView(root, { onBack: showSettings, nav: navCb });
  currentUnmount = view.unmount;
}

function showTermsOfService() {
  clearView('terms_of_service');
  const view = mountTermsOfServiceView(root, { onBack: showSettings, nav: navCb });
  currentUnmount = view.unmount;
}

function showAchievements(fromProfile = false) {
  clearView('achievements');
  const view = mountAchievementsView(root, { onBack: fromProfile ? showProfile : showHome, nav: navCb });
  currentUnmount = view.unmount;
}

function showStats() {
  clearView('stats');
  const view = mountStatsView(root, { onBack: showProfile, nav: navCb, onGlobalStats: showGlobalStats });
  currentUnmount = view.unmount;
}

function showGlobalStats() {
  clearView('global_stats');
  const view = mountGlobalStatsView(root, { onBack: showStats, nav: navCb });
  currentUnmount = view.unmount;
}

function showRecap() {
  clearView('recap');
  const view = mountRecapView(root, { onBack: showProfile, onToast: toast, nav: navCb });
  currentUnmount = view.unmount;
}

function showLedger() {
  clearView('ledger');
  const view = mountLedgerView(root, { onBack: showProfile, nav: navCb });
  currentUnmount = view.unmount;
}

function showCalendar() {
  clearView('calendar');
  const view = mountCalendarView(root, {
    onBack: showDailyDetail,
    nav: navCb,
  });
  currentUnmount = view.unmount;
}

function openAuthAction() {
  if (!ACCOUNTS_ENABLED) { showProfile(); return; }
  const user = useStore.getState().user;
  if (user?.is_anonymous) {
    showAuthModal({
      isUpgrade: true,
      onSuccess: async () => {
        const migrated = await handlePostLoginSync(true);
        showHome();
        const msg = migrated > 0
          ? `Progress saved! ${migrated} game${migrated > 1 ? 's' : ''} transferred to your account.`
          : 'Progress saved! Sign in from any device to continue.';
        toast(msg, 3500);
      },
      onCancel: () => {},
    });
  } else if (user) {
    // Already signed in → go to profile
    showProfile();
  } else {
    showAuthModal({
      onSuccess: async () => {
        const migrated = await handlePostLoginSync(true);
        showHome();
        if (migrated > 0) toast(`Welcome back! ${migrated} guest game${migrated > 1 ? 's' : ''} imported.`, 3500);
      },
      onCancel: () => {},
    });
  }
}

// (profile menu now lives in mountProfileView)

async function showMonthlyChallenge() {
  const sameAccount = accountScope();
  const screen = root.firstElementChild;
  try {
    const status = await getMonthlyStatus();
    if (!sameAccount() || screen !== root.firstElementChild) return;
    if (!currentMonthly(status.today)) { showHome(); return; }
  } catch {
    if (sameAccount() && screen === root.firstElementChild) toast('Could not load Monthly Challenge. Please try again.');
    return;
  }
  clearView('monthly_challenge');
  const view = mountMonthlyChallengeView(root, {
    onBack: showHome,
    onPlay: playMonthly,
    onSignIn: () => showAuthModal({
      mode: 'signin',
      onSuccess: async () => {
        await handlePostLoginSync(true);
        void showMonthlyChallenge();
      },
      onCancel: () => { void showMonthlyChallenge(); },
    }),
    onCollection: showCollection,
    onToast: toast,
    nav: navCb,
  });
  currentUnmount = view.unmount;
}

async function playMonthly(date: string) {
  const ticket = await startMonthlyPuzzle(date);
  const saved = (await listGames()).find(game => game.origin === 'monthly' && game.date === date && game.monthly_ticket === ticket.ticket_id);
  const puzzle = stringToBoard(ticket.puzzle);
  const solution = solve(puzzle);
  if (!solution) throw new Error('Puzzle is unavailable');
  const gate = saved ? { allowed: true, consumed: saved.heart_consumed ?? false } : await gateHeart('daily', () => void playMonthly(date));
  if (!gate.allowed) return;
  clearView('game_monthly');
  const view = mountGameView(root, {
    mode: 'daily', origin: 'monthly', monthlyTicket: ticket.ticket_id, heartConsumed: gate.consumed,
    difficulty: 'medium', puzzle, solution, date, resume: saved,
    onExit: showMonthlyChallenge,
    onWin: result => { void finishMonthly(result,ticket.ticket_id,gate.consumed); },
  });
  currentUnmount = view.unmount;
}

async function finishMonthly(result: GameResult, ticket: string, consumed: boolean) {
  const hide = showLoadingOverlay('Saving Monthly Challenge...');
  try {
    const response = await submitMonthlyPuzzle(ticket,result.timeSeconds,result.moves);
    useStore.setState({ coins: response.balance });
    if (consumed && !response.duplicate) await refundForWin();
    showWinModal({
      result,
      coinsEarned: response.coins,
      xpEarned: 0,
      isGuest: false,
      onContinue: showMonthlyChallenge,
      onShare: !IS_CRAZYGAMES ? () => void shareResult(result, undefined, undefined, undefined, 'monthly') : undefined,
    });
  } catch (error) {
    captureError(error,{ feature: 'monthly-challenge' });
    toast('Puzzle not saved. Tap Retry to submit again.');
    const overlay = document.createElement('div');
    overlay.className = 'modal-bg active';
    overlay.innerHTML = '<div class="modal"><h2>Puzzle not saved</h2><p>Your solution is ready. Reconnect and retry to receive your reward.</p><button class="btn btn--primary">Retry</button></div>';
    overlay.querySelector('button')!.addEventListener('click',() => { overlay.remove(); void finishMonthly(result,ticket,consumed); });
    document.body.append(overlay);
  } finally { hide(); }
}

let startingDaily = false;

async function playDaily() {
  if (startingDaily) return;
  startingDaily = true;
  const date = todayUtc();
  const run: HeartRun = { id: crypto.randomUUID(), owner: heartOwner(), mode: 'daily' };
  let charged = false;
  try {
    const puzzleData = await loadDailyPuzzle(date);
    const gate = await gateHeart('daily', () => void playDaily(), async () => run);
    if (!gate.allowed) return;
    charged = gate.consumed;
    if (run.owner !== heartOwner()) throw new Error('Account changed');
    clearView('game_daily');
    const view = mountGameView(root, {
      mode: 'daily',
      difficulty: puzzleData.difficulty,
      puzzle: puzzleData.puzzle,
      solution: puzzleData.solution,
      date,
      heartConsumed: gate.consumed,
      heartRun: run,
      onWin: dailyWin(date, run, gate.consumed),
      onExit: showDailyDetail,
    });
    currentUnmount = view.unmount;
    finishStart(run);
  } catch {
    if (charged) void settleRun(run, 'cancel').then(refreshHearts);
    toast('Could not start Daily. Try again.');
  } finally {
    startingDaily = false;
  }
}

async function playPractice(level: Difficulty) {
  // Delete any stale saved games for this difficulty so the continue banner
  // never shows a finished or abandoned game after starting fresh.
  const stale = await listGames();
  for (const g of stale.filter(g => g.mode === 'practice' && g.level === level)) {
    await deleteGame(g.game_id);
  }

  mountPractice(level, randomStage());
}

function randomStage() {
  return Math.floor(Math.random() * 100) + 1;
}

function mountPractice(level: Difficulty, stage: number, resume?: GameInProgress, playNow = false) {
  const seed = `practice:${level}:${stage}`;
  const puzzleData = generatePuzzle({ difficulty: level, seed });
  clearView('game_practice');
  let ended = false;
  const view = mountGameView(root, {
    mode: 'practice',
    difficulty: level,
    puzzle: puzzleData.puzzle,
    solution: puzzleData.solution,
    stage, resume, playNow,
    onGuestSignup: () => showAuthModal({
      mode: 'signup',
      onSuccess: async () => { await handlePostLoginSync(true); showHome(); },
      onCancel: () => {},
    }),
    onWin: result => {
      ended = true;
      resumePractice = false;
      void handleWin(result, undefined, 'practice', { challengeSeed: seed, playNow });
    },
    onLose: () => { ended = true; resumePractice = false; },
    onExit: () => {
      resumePractice = !ended;
      if (playNow) showHome(); else showPractice();
    },
    onNewGame: () => void playPractice(level),
  });
  currentUnmount = view.unmount;
  resumePractice = false;
}

async function playFromLink(target: Difficulty | 'daily') {
  const sameAccount = accountScope();
  const screen = root.firstElementChild;
  try {
    const games = await listGames();
    if (!sameAccount() || root.firstElementChild !== screen) return;
    const saved = savedForLink(games, target, todayUtc());
    if (target === 'daily') {
      if (saved) await playDailyResume(saved);
      else await playDaily();
      return;
    }
    if (saved) return playPracticeResume(saved);
    if (guestPlayer()) milestone('click');
    offerFirstGame = false;
    mountPractice(target, randomStage(), undefined, guestPlayer());
  } catch (err) {
    captureError(err, { phase: 'playFromLink' });
    toast('Could not open your puzzle. Please try again.');
  }
}

function readPlayFromSearch(search: string): Difficulty | 'daily' | null {
  const value = new URLSearchParams(search).get('play');
  if (!value) return null;
  if (value === 'daily') return 'daily';
  return DIFFICULTIES.includes(value as Difficulty) ? value as Difficulty : null;
}

async function playBook(level: Difficulty) {
  const stale = await listGames();
  for (const g of stale.filter(g => g.origin === 'book' && g.level === level)) {
    await deleteGame(g.game_id);
  }

  const stage = Math.floor(Math.random() * 100) + 1;
  const seed = `book:${level}:${stage}`;
  const puzzleData = generatePuzzle({ difficulty: level, seed });

  clearView('game_book');
  const view = mountGameView(root, {
    mode: 'practice',
    origin: 'book',
    difficulty: level,
    puzzle: puzzleData.puzzle,
    solution: puzzleData.solution,
    stage,
    onWin: (result) => void handleWin(result, undefined, 'practice', { challengeSeed: seed }),
    onExit: showBook,
    onNewGame: () => void playBook(level),
  });
  currentUnmount = view.unmount;
}

function playBookResume(saved: GameInProgress) {
  const level = saved.level as Difficulty;
  const stage = saved.stage ?? 1;
  const seed = `book:${level}:${stage}`;
  const puzzleData = generatePuzzle({ difficulty: level, seed });

  clearView('game_book');
  const view = mountGameView(root, {
    mode: 'practice',
    origin: 'book',
    difficulty: level,
    puzzle: puzzleData.puzzle,
    solution: puzzleData.solution,
    stage,
    resume: saved,
    onWin: (result) => void handleWin(result, undefined, 'practice', { challengeSeed: seed }),
    onExit: showBook,
    onNewGame: () => void playBook(level),
  });
  currentUnmount = view.unmount;
}

async function playRandom() {
  const gate = await gateHeart('random', () => void playRandom());
  if (!gate.allowed) return;
  const level = DIFFICULTIES[Math.floor(Math.random() * DIFFICULTIES.length)];
  const seed = `random:${Date.now()}:${Math.floor(Math.random() * 1_000_000)}`;
  const puzzleData = generatePuzzle({ difficulty: level, seed });

  clearView('game_random');
  const view = mountGameView(root, {
    mode: 'practice',
    origin: 'random',
    difficulty: level,
    puzzle: puzzleData.puzzle,
    solution: puzzleData.solution,
    onWin: (result) => {
      if (gate.consumed) void refundForWin();
      void handleWin(result, undefined, 'random', { challengeSeed: seed });
      void api.recordRandomModeResult(true).catch(() => {});
    },
    onLose: () => {
      void api.recordRandomModeResult(false).catch(() => {});
    },
    onExit: showRandomDetail,
    onNewGame: () => playRandom(),
  });
  currentUnmount = view.unmount;
}

function playChallenge(challenge: FriendChallenge) {
  const puzzleData = generatePuzzle({ difficulty: challenge.difficulty, seed: challenge.seed });
  clearView('game_challenge');
  const view = mountGameView(root, {
    mode: 'practice',
    difficulty: challenge.difficulty,
    puzzle: puzzleData.puzzle,
    solution: puzzleData.solution,
    onWin: (result) => {
      const outcome = compareChallengeResult(challenge, result.timeSeconds);
      void handleWin(result, undefined, 'practice', {
        challengeSeed: challenge.seed,
        challengeOutcome: outcome.message,
      });
    },
    onExit: showHome,
    onNewGame: () => playChallenge(challenge),
  });
  currentUnmount = view.unmount;
}

async function shareFriendChallenge(seed: string, result: GameResult) {
  await shareResult(result, undefined, undefined, undefined, undefined, undefined, seed, 'challenge');
}

function showLoadingOverlay(text = 'Saving your score...'): () => void {
  const overlay = document.createElement('div');
  overlay.className = 'loading-overlay';
  overlay.innerHTML = `
    <img src="${loadingArt}" class="space-loading-art" width="96" height="96" alt="">
    <div class="spinner"></div>
    <p style="font-weight: 600; font-size: 15px; text-align: center;">${text}</p>
  `;
  document.body.appendChild(overlay);
  return () => overlay.remove();
}

async function handleWin(
  result: GameResult,
  date?: string,
  modeOverride?: WinCardData['mode'],
  extra?: { playNow?: boolean; challengeSeed?: string; challengeOutcome?: string },
) {
  const scoreInput = {
    difficulty: result.difficulty,
    timeSeconds: result.timeSeconds,
    mistakes: result.mistakes,
    hintsUsed: result.hintsUsed,
  };
  const coins = result.mode === 'daily'
    ? computeDailyCoinReward(scoreInput)
    : computePracticeCoinReward(result.difficulty);
  const xp = computeXpReward(scoreInput, result.mode);
  const prevLevel = useStore.getState().level;

  // Coins are a simple additive balance — safe to reflect immediately.
  useStore.setState({ coins: useStore.getState().coins + coins });

  let rank: number | undefined;
  let totalPlayers: number | undefined;

  const isGuest = !useStore.getState().user || !!useStore.getState().user?.is_anonymous;

  const hideLoading = showLoadingOverlay(
    result.mode === 'daily'
      ? 'Submitting daily score...'
      : 'Saving practice progress...'
  );

  try {
    if (isGuest) {
      // Guest path — save to guest_game_history (no auth needed). There is no
      // server-side XP/level for guests, so this is the only source of truth.
      await submitGuestScore({
        mode: result.mode,
        daily_date: date,
        level: result.difficulty,
        time_seconds: result.timeSeconds,
        mistakes: result.mistakes,
        hints_used: result.hintsUsed,
        score: result.score,
      });
      const state = useStore.getState();
      const { level: newLevel, xp: newXp } = applyXpGain(state.level, state.xp, xp);
      useStore.setState({ xp: newXp, level: newLevel });
      maybeShowLevelUp(prevLevel, newLevel);
    } else if (result.mode === 'daily' && date) {
      // Signed-in member — submit to real leaderboard
      try {
        const { data, error } = await api.submitDailyScore({
          date,
          started_at: result.startedAt,
          completed_at: result.completedAt,
          time_seconds: result.timeSeconds,
          mistakes: result.mistakes,
          hints_used: result.hintsUsed,
          moves: result.moves,
        });
        if (error) throw error;
        if (data?.rank) {
          rank = data.rank;
          totalPlayers = data.total_players;
        }
        await refreshStreakAndToast();
        // grant_xp uses a different curve than any client-side formula —
        // always trust the server's post-submit level, never guess locally.
        maybeShowLevelUp(prevLevel, useStore.getState().level);
      } catch (err) {
        captureError(err, { operation: 'submit_daily_score', date });
        toast('Score submission failed. Your Daily rank was not saved.', 5000);
      }
    } else if (result.mode === 'practice' && !isGuest) {
      try {
        await api.submitPracticeScore({
          level: result.difficulty,
          stage: 1,
          time_seconds: result.timeSeconds,
          mistakes: result.mistakes,
          hints_used: result.hintsUsed,
        });
        const prog = await api.getProgression();
        if (prog) {
          useStore.setState({ xp: Number(prog.xp ?? 0), level: prog.level ?? prevLevel });
          maybeShowLevelUp(prevLevel, prog.level ?? prevLevel);
        }
      } catch (err) {
        console.warn('Practice submit failed:', err);
      }
    }
  } finally {
    hideLoading();
  }

  const cardMode: WinCardData['mode'] = modeOverride ?? (result.mode === 'daily' ? 'daily' : 'practice');

  showWinModal({
    result,
    rank,
    totalPlayers,
    coinsEarned: coins,
    xpEarned: xp,
    isGuest,
    challengeOutcome: extra?.challengeOutcome,
    playNow: isGuest && extra?.playNow,
    onContinue: isGuest && extra?.playNow ? () => void playPractice('easy')
      : result.mode === 'daily' && !isGuest ? () => {
        showHome();
        if (takeReminderOffer()) showReminderOffer(useStore.getState().currentStreak);
      }
      : showHome,
    onChallengeFriend: !IS_CRAZYGAMES && extra?.challengeSeed
      ? () => void shareFriendChallenge(extra.challengeSeed!, result)
      : undefined,
    onShare: !IS_CRAZYGAMES ? () => void shareResult(result, date, rank, totalPlayers, cardMode, undefined, extra?.challengeSeed) : undefined,
    onSignUp: isGuest && ACCOUNTS_ENABLED ? () => showAuthModal({
      mode: 'signup',
      onSuccess: async () => {
        await handlePostLoginSync(true);
        showHome();
      },
      onCancel: showHome,
    }) : undefined,
  });
}

async function handleTimeAttackWin(result: GameResult, tier: TimeAttackTier, ticketId: string) {
  const hideLoading = showLoadingOverlay('Submitting your run...');
  let rank: number | null = null;
  let totalPlayers: number | null = null;
  let coins = 0;
  let xp = 0;
  let score = result.score;

  try {
    const res = await api.submitTimeAttackScore({
      ticket_id: ticketId,
      time_seconds: result.timeSeconds,
      mistakes: result.mistakes,
      hints_used: result.hintsUsed,
      moves: result.moves as Array<{ r: number; c: number; n: number; t: number; isHint?: boolean }>,
    });
    rank = res.rank;
    totalPlayers = res.total_players;
    coins = res.coins;
    xp = res.xp;
    score = res.score;
    const prevLevel = useStore.getState().level;
    const prog = await api.getProgression();
    if (prog) {
      useStore.setState({ xp: Number(prog.xp ?? 0), level: prog.level ?? prevLevel });
      maybeShowLevelUp(prevLevel, prog.level ?? prevLevel);
    }
    const wallet = await api.getWallet();
    if (wallet) useStore.setState({ coins: Number(wallet.coins ?? 0) });
  } catch (err) {
    // The run still happened — show it, but don't claim a rank it didn't get.
    toast(`Run not counted: ${(err as Error).message}`);
  } finally {
    hideLoading();
  }

  const finalResult = { ...result, score };
  showWinModal({
    result: finalResult,
    rank: rank ?? undefined,
    totalPlayers: totalPlayers ?? undefined,
    coinsEarned: coins,
    xpEarned: xp,
    isGuest: false,
    onContinue: () => showTimeAttackLeaderboard(tier),
    onShare: !IS_CRAZYGAMES ? () => void shareResult(finalResult, undefined, rank ?? undefined, totalPlayers ?? undefined, 'time-attack', tier) : undefined,
  });
}

function maybeShowLevelUp(prevLevel: number, newLevel: number) {
  if (newLevel <= prevLevel) return;
  const rewardCoins = LEVEL_UP_COINS * (newLevel - prevLevel);
  const { user } = useStore.getState();
  if (!user || user.is_anonymous) {
    useStore.setState({ coins: useStore.getState().coins + rewardCoins });
  } else {
    // The server has already paid, along with any medal coins — show its balance.
    void api.getWallet().then((wallet) => {
      if (wallet) useStore.setState({ coins: Number(wallet.coins ?? 0) });
    }).catch(() => { });
  }
  setTimeout(() => {
    sfxLevelUp();
    showLevelUpModal({ newLevel, rewardCoins });
  }, 600);
}

async function refreshStreakAndToast() {
  try {
    const prevStreak = useStore.getState().currentStreak;
    const prog = await api.getProgression();
    if (!prog) return;
    const newStreak = prog.current_streak ?? 0;
    useStore.setState({
      xp: Number(prog.xp ?? useStore.getState().xp),
      level: prog.level ?? useStore.getState().level,
      currentStreak: newStreak,
      longestStreak: prog.longest_streak ?? useStore.getState().longestStreak,
      lastDailyPlayed: prog.last_daily_played ?? null,
    });
    if (newStreak <= prevStreak) return;

    if (isStreakMilestone(newStreak)) {
      // The server owns the price map and pays each milestone once. Only
      // promise coins it actually paid — a milestone already collected on
      // another device, or a failed call, still deserves the celebration.
      let paid: number | null = null;
      try {
        const claim = await api.claimStreakMilestone();
        if (claim?.awarded) {
          paid = claim.coins ?? STREAK_MILESTONE_COINS[newStreak];
          if (typeof claim.balance === 'number') useStore.setState({ coins: claim.balance });
        }
      } catch (err) {
        captureError(err, { phase: 'claimStreakMilestone' });
      }
      sfxStreakMilestone();
      toast(
        paid === null
          ? `${newStreak}-day streak! Keep it up!`
          : `${newStreak}-day streak! +${formatNumber(paid)} coins`,
        4000,
      );
    } else {
      sfxCoin();
      toast(`Streak saved — ${newStreak} day${newStreak === 1 ? '' : 's'}!`);
    }
  } catch (err) {
    console.warn('Streak refresh failed:', err);
  }
}

async function shareResult(
  result: GameResult,
  date?: string,
  rank?: number,
  total?: number,
  mode?: WinCardData['mode'],
  timeAttackTier?: TimeAttackTier,
  challengeSeed?: string,
  initialTab?: 'challenge' | 'win' | 'profile' | 'recap' | 'invite',
) {
  const state = useStore.getState();
  const profile = state.profile;
  const userId = state.user?.id;
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;

  let referralCode = '';
  let monthly: api.MonthlyRecap | null = null;
  if (userId) {
    const [code, recapData] = await Promise.all([
      api.getReferralCode(userId).catch(() => ''),
      api.getMonthlyRecap(userId, year, month).catch(() => null),
    ]);
    referralCode = code;
    monthly = recapData;
  }
  const displayName = profile?.display_name || profile?.username || 'Player';
  const challengePayload: FriendChallenge | undefined = challengeSeed
    ? { seed: challengeSeed, difficulty: result.difficulty, targetTime: result.timeSeconds, challenger: displayName }
    : undefined;
  const challengeUrl = challengePayload
    ? buildChallengeUrl(challengePayload, referralCode || undefined)
    : undefined;

  showShareModal({
    challenge: challengePayload && challengeUrl ? {
      challenge: challengePayload,
      puzzle: result.puzzle,
      mistakes: result.mistakes,
      hintsUsed: result.hintsUsed,
      challengeUrl,
    } : undefined,
    win: {
      result,
      mode: mode ?? result.mode,
      date,
      rank,
      totalPlayers: total,
      streak: state.currentStreak,
    },
    profile: profile && userId ? {
      displayName,
      avatarUrl: profile.avatar_url,
      avatarId: state.equipped.avatar?.item_id as string | undefined,
      avatarEmoji: (state.equipped.avatar?.emoji as string) || '👤',
      level: state.level,
      bestStreak: state.currentStreak,
      longestStreak: state.longestStreak,
      coins: state.coins,
      referralCode: referralCode || 'GRIDNOVA',
    } : undefined,
    recap: monthly ? {
      year,
      month,
      ...monthly,
      displayName,
      referralCode: referralCode || undefined,
    } : undefined,
    initialTab: initialTab ?? 'win',
    referralCode: referralCode || undefined,
    timeAttackTier,
    challengeUrl,
    onToast: toast,
  });
}

// =====================================================================
// Visitor count formatter  e.g. 1200 → "1.2K"
// =====================================================================
function formatVisitorCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

async function refreshVisitorStats() {
  const stats = await getVisitorStats();
  if (!stats) return;
  useVisitorStore.getState().setStats(stats);
  // Live-patch DOM without re-rendering the whole view
  const patch = (id: string, val: number) => {
    const el = document.getElementById(id);
    if (el) el.textContent = formatVisitorCount(val);
  };
  patch('vs-online',         stats.online);
  patch('vs-online-guests',  stats.online_guests);
  patch('vs-online-members', stats.online_members);
  patch('vs-today',          stats.today);
  patch('vs-today-guests',   stats.today_guests);
  patch('vs-today-members',  stats.today_members);
  patch('vs-total',          stats.total);
}

// =====================================================================
// Toast
// =====================================================================
// =====================================================================
// Utilities
// =====================================================================
function stringToBoard(s: string): number[][] {
  const board: number[][] = [];
  for (let r = 0; r < 9; r++) {
    board.push([]);
    for (let c = 0; c < 9; c++) {
      board[r].push(parseInt(s[r * 9 + c], 10));
    }
  }
  return board;
}

// =====================================================================
// Boot
// =====================================================================
async function boot() {
  // Apply cached theme + background before first paint to avoid flicker
  const cachedTheme = loadCachedThemeId();
  applyTheme(cachedTheme);
  applyBackground('bg_default');

  // Init sound (loads mute + volume preferences), then start looping
  // background music — autoplay policy is handled inside (retries on first
  // user gesture if the browser blocks the initial play).
  initSound();
  void playBgMusic();

  // Capture referral code, friend challenge, and OAuth callback params from URL before Supabase or any redirect mutates location
  const searchParams = new URLSearchParams(window.location.search);
  const devPreview = import.meta.env.DEV ? searchParams.get('preview') : null;
  const refCode = searchParams.get('ref');
  if (refCode) localStorage.setItem('gridnova_ref', refCode);
  // Strip `play` once read, but leave utm_* in place: attribution reads them
  // later (trackVisit), and they are how a content page's traffic is credited.
  const pendingPlay = readPlayFromSearch(window.location.search);
  if (pendingPlay) {
    const cleaned = new URLSearchParams(window.location.search);
    cleaned.delete('play');
    const qs = cleaned.toString();
    window.history.replaceState({}, document.title, qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }
  const pendingChallenge = readChallengeFromSearch(window.location.search);
  if (pendingChallenge && window.location.search.includes('c=')) {
    const cleaned = new URLSearchParams(window.location.search);
    cleaned.delete('c');
    const qs = cleaned.toString();
    window.history.replaceState({}, document.title, qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }
  const initialHasOAuthCallback =
    window.location.hash.includes('access_token') ||
    window.location.search.includes('code=') ||
    window.location.search.includes('error=');

  // Init analytics first — safe even with empty keys
  initAnalytics();

  // Show animated splash immediately
  root.innerHTML = '';
  const splash = mountSplash(root);
  const minSplashDuration = new Promise<void>((resolve) => setTimeout(resolve, 1800));

  const hasSupabase = !!(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

  if (hasSupabase) {
    try {
      onAuthChange((user) => {
        useStore.getState().setUser(user);
      });
      // Use getCurrentUser() only — never auto-sign-in anonymously at boot.
      // signInAnonymously() on a project without anonymous auth enabled
      // invalidates the supabase-js auth state, which strips the Bearer token
      // from subsequent REST requests and causes 401 on visitor_sessions.
      const user = await Promise.race([
        getCurrentUser(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
      ]);

      // Clean up OAuth redirect URL fragments/params after Supabase picks up the session
      // e.g. #access_token=... (implicit flow) or ?code=... (PKCE flow)
      const hasOAuthCallback =
        initialHasOAuthCallback ||
        window.location.hash.includes('access_token') ||
        window.location.search.includes('code=') ||
        window.location.search.includes('error=');
      if (
        window.location.hash.includes('access_token') ||
        window.location.search.includes('code=') ||
        window.location.search.includes('error=')
      ) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      if (user) {
        useStore.getState().setUser(user);
        // Run v1 migration if applicable
        if (shouldMigrate()) {
          await migrateFromV1();
        }
        const isFromGuest = hasOAuthCallback || localStorage.getItem('gn_guest_hearts_v1') !== null;
        await handlePostLoginSync(isFromGuest);
      } else {
        // No existing session → run as guest (visitor tracking still works via anon key)
        useStore.setState({ profile: { display_name: getGuestIdentity().name }, coins: 100 });
      }
    } catch (err) {
      captureError(err, { phase: 'boot' });
      console.warn('[Boot] Supabase error — offline demo mode:', err);
      useStore.setState({ profile: { display_name: getGuestIdentity().name }, coins: 100 });
    }
  } else {
    useStore.setState({ profile: { display_name: getGuestIdentity().name }, coins: 100 });
  }

  if (!useStore.getState().user || useStore.getState().user?.is_anonymous) {
    const guest = getGuestIdentity();
    useStore.setState({ profile: { display_name: guest.name }, inventory: [], equipped: { theme_id: null, background_id: null, board_color_id: null, avatar: { emoji: guest.emoji } } });
  }
  if (IS_CRAZYGAMES) keepGuestProgress();

  if (guestPlayer()) {
    try {
      const games = await listGames();
      resumePractice = !!savedPractice(games);
      offerFirstGame = await newGuest(games);
    } catch { /* If storage is unavailable, never replace a potentially saved puzzle. */ }
    if (guestPlayer()) milestone('visit');
  }

  // Wait for splash min duration, then unmount with exit animation
  await minSplashDuration;
  await splash.unmount();

  showHome();

  // Track visit + start heartbeat loop (best-effort, non-blocking)
  void (async () => {
    const u = useStore.getState().user;
    const isGuest = !u || !!u.is_anonymous;
    await trackVisit();
    await heartbeat(isGuest, isGuest ? undefined : u?.id);
    await refreshVisitorStats();
  })();

  // Heartbeat every 30s — keeps "online now" count accurate
  // Also re-records visit if the user left the tab open past midnight
  let lastVisitDate = new Date().toISOString().slice(0, 10);
  const heartbeatInterval = setInterval(async () => {
    const u = useStore.getState().user;
    const isGuest = !u || !!u.is_anonymous;
    const today = new Date().toISOString().slice(0, 10);
    if (today !== lastVisitDate) {
      lastVisitDate = today;
      if (guestPlayer()) milestone('visit');
      await trackVisit();
    }
    await heartbeat(isGuest, isGuest ? undefined : u?.id);
    await refreshVisitorStats();
  }, 30_000);

  // Leave online on tab close
  window.addEventListener('beforeunload', () => {
    void leaveOnline();
    clearInterval(heartbeatInterval);
  });

  // If the visitor arrived from a Challenge a Friend link, surface it immediately
  // and avoid popping launch announcements over an active timed challenge board.
  if (import.meta.env.DEV && devPreview === 'challenge-card') {
    const sample = generatePuzzle({ difficulty: 'medium', seed: 'practice:medium:42' });
    const sampleChallenge: FriendChallenge = {
      seed: 'practice:medium:42',
      difficulty: 'medium',
      targetTime: 192,
      challenger: 'Alex',
    };
    showShareModal({
      challenge: {
        challenge: sampleChallenge,
        puzzle: sample.puzzle,
        mistakes: 0,
        hintsUsed: 0,
        challengeUrl: buildChallengeUrl(sampleChallenge),
      },
      initialTab: 'challenge',
      onToast: toast,
    });
  } else if (pendingPlay) {
    markOnboarded();
    void playFromLink(pendingPlay);
  } else if (pendingChallenge) {
    showChallengeModal({
      challenge: pendingChallenge,
      onAccept: () => playChallenge(pendingChallenge),
      onDecline: () => {
        monthlyWelcomeReady = true;
        void runLaunchAnnouncements();
      },
    });
  } else {
    if (guestPlayer() && (offerFirstGame || resumePractice)) {
      markOnboarded();
      // CrazyGames counts a visit only once it reaches a minute of play, and
      // asks games to open on the board rather than on a menu.
      if (IS_CRAZYGAMES && offerFirstGame) void quickPlay();
      return;
    }
    if (!hasCompletedOnboarding()) {
      showOnboarding({ onFinish: () => { /* user is on home; quest list will pick up name on next render */ showHome(); } });
    } else if (shouldAutoShowWhatsNew()) {
      // Returning player who just updated — surface what changed (important
      // this release since coins/level were rebalanced under them).
      showWhatsNew();
    }
    monthlyWelcomeReady = true;
    // Waits for onboarding / What's New / the monthly welcome to close first.
    void runLaunchAnnouncements();
  }
}

boot().catch((err) => {
  console.error('Boot failed:', err);
  root.innerHTML = `<div class="loading-screen"><h1>${ic.warning(32)} Error</h1><p>${err.message}</p></div>`;
});
