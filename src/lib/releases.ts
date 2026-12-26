// =====================================================================
// User-facing release notes ("What's New"). English copy — this is
// the source of truth for the in-app What's New modal (src/ui/views/
// whats-new.ts). Keep the newest release first. Developer-facing detail
// lives in CHANGELOG.md; this is the friendly, player-facing version.
// =====================================================================

export interface ReleaseNote {
  version: string;
  date: string; // YYYY-MM-DD
  title: string;
  changes: { icon: string; text: string }[];
}

export const RELEASES: ReleaseNote[] = [
  {
    version: '2.7.2', date: '2026-12-27', title: 'Keep Your Practice Progress',
    changes: [
      { icon: 'sparkle', text: 'Play a friend’s challenge or start a Random game without losing your saved Practice puzzle.' },
      { icon: 'coin', text: 'When you resume a puzzle, the game remembers how many hints you bought and shows the correct price for the next one.' },
    ],
  },
  {
    version: '2.7.0', date: '2026-12-22', title: 'Never Miss a Daily',
    changes: [
      { icon: 'daily', text: 'Daily reminders are working again: one a day, only when you haven’t played yet.' },
      { icon: 'gift', text: 'Your reminder shows the streak you are keeping and the coins you are about to earn.' },
      { icon: 'sparkle', text: 'Turn reminders on right after finishing a Daily, or anytime in Settings.' },
    ],
  },
  {
    version: '2.6.0', date: '2026-12-22', title: 'Your Streak Pays Off',
    changes: [
      { icon: 'gift', text: 'Keep your Daily streak going to earn coins, from 100 at 3 days up to 30,000 at 365 days.' },
      { icon: 'daily', text: 'Home now shows your streak and the next reward you are playing toward.' },
      { icon: 'coin', text: 'Missed a single day? Restore a streak of 3 days or more with coins, once every 30 days.' },
      { icon: 'sparkle', text: 'Leveling up now pays its 50 bonus coins per level.' },
    ],
  },
  {
    version: '2.3.0', date: '2026-12-02', title: 'Richer Daily Quests',
    changes: [
      { icon: 'quests', text: '28 new Daily Quests across Time Attack, Random Mode, Daily Puzzle, Monthly Challenge, coins, XP, and high-score goals.' },
      { icon: 'sparkle', text: 'Smarter daily quest rotation keeps all 5 quests diverse across modes and avoids repeating yesterday’s picks.' },
    ],
  },
  {
    version: '2.2.7', date: '2026-11-29', title: 'Challenge a Friend',
    changes: [
      { icon: 'trophy', text: 'Finish a Practice, Book, or Random puzzle and challenge a friend to beat your time on the same board.' },
      { icon: 'sparkle', text: 'Share your challenge card or copy a link to send to a friend.' },
    ],
  },
  {
    version: '2.2.6', date: '2026-11-29', title: 'Christmas Day Preview',
    changes: [
      { icon: 'gift', text: 'December’s Christmas Day Monthly Challenge brings six free cosmetic rewards.' },
      { icon: 'notes', text: 'A new illustrated announcement appears in News when the collection opens on December 1.' },
    ],
  },
  {
    version: '2.2.1', date: '2026-11-11', title: 'News and Community',
    changes: [
      { icon: 'notes', text: 'Find announcements in your new Inbox. Fresh news can also appear when you open the game.' },
      { icon: 'sparkle', text: 'News can include text, artwork, or both, with a link when there is more to explore.' },
      { icon: 'settings', text: 'Join the GridNova community from Settings, and read our Terms of Service and Privacy Policy in the app.' },
    ],
  },
  {
    version: '2.2.0', date: '2026-11-11', title: 'News and Community',
    changes: [
      { icon: 'notes', text: 'Find announcements in your new Inbox. Fresh news can also appear when you open the game.' },
      { icon: 'sparkle', text: 'News can include text, artwork, or both, with a link when there is more to explore.' },
      { icon: 'settings', text: 'Join the GridNova community from Settings, and read our Terms of Service and Privacy Policy in the app.' },
    ],
  },
  {
    version: '2.1.4', date: '2026-10-25', title: 'Classic Asset Maintenance',
    changes: [
      { icon: 'sparkle', text: 'Maintenance update for Classic theme assets. Gameplay and artwork are unchanged.' },
    ],
  },
  {
    version: '2.1.3', date: '2026-10-25', title: 'Frames on the Leaderboard',
    changes: [
      { icon: 'trophy', text: 'Daily leaderboard now shows your equipped avatar frame.' },
    ],
  },
  {
    version: '2.1.2', date: '2026-10-25', title: 'Your Avatar, Everywhere',
    changes: [
      { icon: 'trophy', text: 'Daily leaderboard and profile share cards now show your equipped avatar consistently.' },
    ],
  },
  {
    version: '2.1.1', date: '2026-10-24', title: 'A Softer Space Look',
    changes: [
      { icon: 'sparkle', text: 'Classic artwork and navigation icons now have a softer 2.5D style with clean edges.' },
      { icon: 'puzzle', text: 'The puzzle board and controls now use the same clear layout across every theme.' },
      { icon: 'gamepad', text: 'Pause menu buttons now use bright pastel colors and white labels.' },
    ],
  },
  {
    version: '2.1.0', date: '2026-10-22', title: 'The Original GridNova Is Back',
    changes: [
      { icon: 'puzzle', text: 'New: GridNova V1 restores the clean, distraction-free interface from before 2.0, across both Home and the game board.' },
      { icon: 'notes', text: 'Desktop keyboard shortcuts now cover the full game toolbar: Z Undo, Y Redo, E Erase, N Notes, H Hint, and Esc Menu.' },
      { icon: 'gamepad', text: 'The board and controls now fit reliably on shorter screens without overlapping.' },
      { icon: 'sparkle', text: 'GridNova V1 now has its original soft-purple board palette, consistent grid lines, simple icons, and clean tool buttons.' },
    ],
  },
  {
    version: '2.0.0', date: '2026-10-16', title: 'Welcome to Your New Cosmic Home',
    changes: [
      { icon: 'daily', text: 'Daily Puzzle is still your daily competition. Open Leaderboard & recap to find your ranking and calendar.' },
      { icon: 'gift', text: 'Explore your refreshed cosmic home, with clearer navigation and collectible cosmetics.' },
      { icon: 'shop', text: 'Find your owned cosmetics, including classic backgrounds and board colors, in Profile → My Collection.' },
      { icon: 'settings', text: 'Your chosen theme now styles Home and navigation icons. Hearts, coins, avatars and game tools keep their familiar identity.' },
    ],
  },
  {
    version: '1.12.0',
    date: '2026-09-08',
    title: 'Heart Check',
    changes: [
      { icon: 'heart', text: 'Starting a game that costs a heart now asks first and shows how many you have left, so a mistap never spends one' },
      { icon: 'repeat', text: 'The check is skipped while Infinite Hearts is running, since nothing is being spent' },
      { icon: 'warning', text: 'Out of hearts? You go straight to the hearts screen instead of confirming something you cannot do yet' },
      { icon: 'close', text: 'Fixed the close button on pop-ups landing off the edge of the screen — on phones it hid under the browser bar and could not be tapped at all' },
    ],
  },
  {
    version: '1.11.0',
    date: '2026-09-05',
    title: 'Hearts',
    changes: [
      { icon: 'heart', text: 'New: Hearts — starting a Daily, Random, or Time Attack game now costs one heart. Win and you get it straight back, so only a loss actually spends one. Practice is always free and never touches your hearts' },
      { icon: 'repeat', text: 'You have up to 5 hearts. Signed-in players refill one every 30 minutes; guests start each day full and refill by signing in' },
      { icon: 'repeat', text: 'New: Infinite Hearts — tap your hearts to buy unlimited play for 1, 2, 3, or 5 hours, so you can keep going without spending a heart' },
      { icon: 'bookMode', text: 'Your in-game lives (the 3 you lose to mistakes) are unchanged — hearts are a separate, account-wide thing' },
      { icon: 'stats', text: 'Fixed the XP bar on Home getting stuck full and never levelling you up — it tracks your real progress again' },
      { icon: 'zap', text: 'Eased the XP needed for each level, so levelling up takes noticeably less grinding' },
      { icon: 'coin', text: 'The coin reward shown after a game now matches what actually lands in your wallet' },
    ],
  },
  {
    version: '1.10.0',
    date: '2026-08-24',
    title: 'Book Mode & Time Attack (Beta)',
    changes: [
      { icon: 'bookMode', text: 'New: Book Mode (Beta) — solve like a paper book. Nothing is marked right or wrong while you play; fill the whole grid to find out how you did, with an optional reveal if you\'re stuck' },
      { icon: 'timeAttack', text: 'New: Time Attack (Beta) — race the clock across 3 tiers (Sprint 3 min/Easy, Rush 5 min/Medium, Marathon 10 min/Hard), each with its own leaderboard' },
      { icon: 'brain', text: 'Both new modes are in beta — found something off? Tell us from Settings → Contact Support' },
      { icon: 'trophy', text: 'Fixed the Guests tab on the leaderboard showing the same scores for both Today and Yesterday' },
    ],
  },
  {
    version: '1.8.4',
    date: '2026-08-23',
    title: 'Leaderboard Tidy-Up',
    changes: [
      { icon: 'trophy', text: 'Long player names no longer shove the score and time off the edge of the card — names now shorten with an ellipsis so every score stays where it belongs. Fixed on both the Members and Guests tabs' },
    ],
  },
  {
    version: '1.8.0',
    date: '2026-07-26',
    title: 'Daily Front & Centre',
    changes: [
      { icon: 'daily', text: 'Home now opens on the Daily Puzzle itself — today\'s difficulty, your rank, and a countdown to the reset, instead of a generic menu' },
      { icon: 'sparkle', text: 'The board reacts as you play: digits pop in, wrong ones shake, and completing a row, column or box sends a ripple out from your move' },
      { icon: 'puzzle', text: 'Placing the last of a digit now lights up all nine of them and retires that key on the numpad' },
      { icon: 'notes', text: 'New spoiler-free result you can copy and paste anywhere — it shows the shape of today\'s puzzle and your time without giving away a single answer' },
      { icon: 'target', text: 'Fixed taps landing on the wrong cell or digit — the board was rebuilding itself on every single press' },
      { icon: 'soundOff', text: 'Background music now stays off while you\'re solving, and comes back when you leave the puzzle' },
    ],
  },
  // 1.7.0 is deliberately absent: its only entry announced the profile
  // country picker, which has since been removed. Leaving it would send
  // players looking for something that isn't there.
  {
    version: '1.6.0',
    date: '2026-07-19',
    title: 'Weekly Quests & Continue',
    changes: [
      { icon: 'quests', text: 'Weekly Quests — a new set of challenges alongside Daily Quests, resetting every Monday. Find both in one place: tap Quests on Home and switch between Daily/Weekly tabs' },
      { icon: 'coin', text: 'Continue — run out of hearts in Daily or Practice? Spend coins to keep going instead of starting over (not available in Random Mode, where losing resets your streak on purpose)' },
      { icon: 'chart', text: 'The Quests row on Home now shows your progress at a glance, plus a badge when you have rewards waiting to be claimed' },
      { icon: 'gamepad', text: 'Fixed the board layout breaking when playing in landscape on mobile — the app now asks you to rotate back to portrait' },
      { icon: 'warning', text: 'Fixed a few smaller UI issues: toast notifications weren\'t centered, and the volume sliders in Settings had a stray line through them' },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-07-18',
    title: 'Settings Redesign & Background Music',
    changes: [
      { icon: 'brain', text: 'Settings got a full redesign — grouped into Sound, Notifications, Board, Official Community, Help & About, and Account' },
      { icon: 'soundOn', text: 'Added calm background music, with independent volume control for music and sound effects' },
      { icon: 'wave', text: 'Added real vibration feedback on cell input, toggleable in Settings' },
      { icon: 'bell', text: 'Daily Puzzle Reminder notifications are now live — enable them in Settings' },
      { icon: 'bookMode', text: 'Added How to Play, Contact Support, Privacy Policy, and Terms of Service pages' },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-07-16',
    title: 'Coin & Level Rebalance',
    changes: [
      { icon: 'coin', text: 'Rebalanced coin/XP rewards for every medal to be more in line with the shop — every account\'s coins and level were recalculated under the new formula (if your numbers changed, that\'s not a bug, it\'s this rebalance)' },
      { icon: 'stats', text: 'Leveling up is much faster now, down from needing a huge amount of XP to reach higher levels' },
      { icon: 'gift', text: 'Levels actually matter now! Practice/Random mode grants bonus free hints as you level up (up to +3)' },
      { icon: 'brain', text: 'Added a Settings page — game options, account, official community links, and What’s New' },
    ],
  },
  {
    version: '1.3.2',
    date: '2026-07-14',
    title: 'Daily Quest Fix',
    changes: [
      { icon: 'quests', text: 'Fixed the quest reset time to be consistent system-wide (midnight UTC) — playing between midnight and 7am UTC could previously cause quests to not count' },
      { icon: 'target', text: 'Reduced the number of daily quests from 6 to 5' },
    ],
  },
];

/** Not every version ships player-facing notes, so a plain "version changed"
 *  check would show players the same notes again after a quiet release. */
export function hasUnseenRelease(seenVersion: string, releases: ReleaseNote[] = RELEASES): boolean {
  const newest = releases[0]?.version;
  return newest !== undefined
    && newest.localeCompare(seenVersion, 'en', { numeric: true }) > 0;
}
