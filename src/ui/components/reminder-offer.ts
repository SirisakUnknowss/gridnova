// =====================================================================
// Offer the daily reminder right after a Daily win, when the player has
// just seen what coming back tomorrow is worth.
// =====================================================================
import { ic } from '@ui/icons';
import { formatNumber } from '@lib/format';
import { nextStreakMilestone } from '@lib/streak';
import { runPushReminderPrompt } from '@lib/retention-prompts';
import { toast } from '@lib/toast';

export function showReminderOffer(streak: number): void {
  document.getElementById('reminder-offer-root')?.remove();
  const next = nextStreakMilestone(streak);
  const wrapper = document.createElement('div');
  wrapper.id = 'reminder-offer-root';
  wrapper.className = 'modal-bg active';
  wrapper.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="ro-title" style="text-align:center;">
      <button class="modal-close" id="ro-close" aria-label="Close">${ic.close(24)}</button>
      <h2 id="ro-title">${streak > 1 ? `Keep your ${streak}-day streak` : 'Come back tomorrow?'}</h2>
      <div class="hearts-status-box">
        <span class="streak-restore-days">${ic.bell(28)}</span>
        <p class="hearts-sub">
          Get one reminder a day, only when you haven’t played yet.${next
            ? ` Reach ${next.days} days to earn ${formatNumber(next.coins)} coins.`
            : ''}
        </p>
      </div>
      <div class="modal-buttons">
        <button class="btn btn--secondary" id="ro-later" type="button">Not now</button>
        <button class="btn" id="ro-enable" type="button">Remind me</button>
      </div>
    </div>
  `;
  document.body.appendChild(wrapper);

  const close = () => wrapper.remove();
  wrapper.querySelector('#ro-close')?.addEventListener('click', close);
  wrapper.querySelector('#ro-later')?.addEventListener('click', close);
  const enable = wrapper.querySelector<HTMLButtonElement>('#ro-enable')!;
  enable.addEventListener('click', async () => {
    enable.disabled = true;
    const outcome = await runPushReminderPrompt();
    close();
    if (outcome === 'accepted') toast('Reminder on. See you tomorrow!');
    else if (outcome === 'blocked') toast('Notifications are blocked in your browser settings');
    else toast('Reminder not turned on. You can enable it in Settings', 4000);
  });
}
