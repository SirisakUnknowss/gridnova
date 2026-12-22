export interface ReminderMessage { title: string; body: string; url: string }

const MILESTONES: Record<number, number> = { 3: 100, 7: 300, 14: 700, 30: 1800, 50: 3000, 100: 7000, 200: 15000, 365: 30000 };
const URL_PATH = '/?play=daily&utm_source=push&utm_campaign=daily-reminder';

/** `streak` is the days still alive going into today; 0 when there is none to lose. */
export function reminderMessage(streak: number): ReminderMessage {
  const reward = MILESTONES[streak + 1];
  if (streak > 0 && reward) {
    return {
      title: `One puzzle from a ${streak + 1}-day streak`,
      body: `Finish today’s Daily to earn ${reward.toLocaleString('en-US')} coins.`,
      url: URL_PATH,
    };
  }
  if (streak > 0) {
    return {
      title: `Your ${streak}-day streak ends today`,
      body: 'Play today’s Daily Puzzle to keep it going.',
      url: URL_PATH,
    };
  }
  return { title: 'Today’s Daily Puzzle is waiting', body: 'One puzzle, the same for everyone. Can you top the board?', url: URL_PATH };
}
