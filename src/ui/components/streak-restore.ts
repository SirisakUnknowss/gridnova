// =====================================================================
// "Restore your streak" confirmation — the only place coins buy a streak.
// =====================================================================
import { ic } from '@ui/icons';
import { formatNumber } from '@lib/format';

export function showStreakRestoreConfirm(opts: {
  days: number;
  price: number;
  balance: number;
}): Promise<boolean> {
  return new Promise((resolve) => {
    document.getElementById('streak-restore-root')?.remove();
    const wrapper = document.createElement('div');
    wrapper.id = 'streak-restore-root';
    wrapper.className = 'modal-bg active';
    document.body.appendChild(wrapper);

    let settled = false;
    const done = (v: boolean) => { if (settled) return; settled = true; wrapper.remove(); resolve(v); };

    const affordable = opts.balance >= opts.price;
    wrapper.innerHTML = `
      <div class="modal streak-restore" style="text-align:center;">
        <button class="modal-close" id="sr-close" aria-label="Close">${ic.close(24)}</button>
        <h2>Restore your ${opts.days}-day streak?</h2>
        <div class="hearts-status-box">
          <span class="streak-restore-days">${ic.streak(28)} ${opts.days}</span>
          <p class="hearts-sub">
            ${affordable
              ? `Your streak comes back as of yesterday — play today's Daily to carry it on. You can buy a streak back once every 30 days.`
              : `You need ${formatNumber(opts.price - opts.balance)} more coins. Finish a few puzzles and come back — the offer lasts until the end of today.`}
          </p>
        </div>
        <div class="modal-buttons">
          <button class="btn btn--secondary" id="sr-cancel" type="button">Not now</button>
          <button class="btn" id="sr-buy" type="button" ${affordable ? '' : 'disabled'}>
            ${ic.coin(14)} Restore · ${formatNumber(opts.price)}
          </button>
        </div>
      </div>
    `;
    wrapper.querySelector('#sr-close')?.addEventListener('click', () => done(false));
    wrapper.querySelector('#sr-cancel')?.addEventListener('click', () => done(false));
    wrapper.querySelector('#sr-buy')?.addEventListener('click', () => done(true));
  });
}
