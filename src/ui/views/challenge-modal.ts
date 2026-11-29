// =====================================================================
// Challenge modal — shown when a player opens a Challenge a Friend link
// =====================================================================
import { difficultyLabel, type FriendChallenge } from '@lib/challenge';
import { formatTime } from '@lib/format';
import { ic } from '@ui/icons';

export interface ChallengeModalProps {
  challenge: FriendChallenge;
  onAccept: () => void;
  onDecline: () => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function showChallengeModal(props: ChallengeModalProps): void {
  document.getElementById('challenge-modal-root')?.remove();
  const { challenge } = props;

  const wrapper = document.createElement('div');
  wrapper.id = 'challenge-modal-root';
  wrapper.className = 'modal-bg active';
  wrapper.innerHTML = `
    <div class="modal challenge-modal" role="dialog" aria-modal="true" aria-labelledby="ch-heading">
      <button class="modal-close" id="ch-close" aria-label="Close">${ic.close(24)}</button>
      <div style="margin-bottom:8px;">${ic.trophy(44)}</div>
      <h2 id="ch-heading">Friend Challenge!</h2>
      <p class="small" style="margin:6px 0 14px;opacity:0.85;">
        <strong>${escapeHtml(challenge.challenger)}</strong> challenged you to solve the exact same board.
      </p>
      <div class="win-stats" style="grid-template-columns:repeat(2,1fr);margin-bottom:16px;">
        <div class="win-stat">
          <div style="font-size:11px;opacity:0.8;">Difficulty</div>
          <div style="font-size:16px;">${escapeHtml(difficultyLabel(challenge.difficulty))}</div>
        </div>
        <div class="win-stat">
          <div style="font-size:11px;opacity:0.8;">Target Time</div>
          <div style="font-size:16px;">${formatTime(challenge.targetTime)}</div>
        </div>
      </div>
      <div class="modal-buttons">
        <button class="btn btn--secondary" id="ch-later">Maybe Later</button>
        <button class="btn" id="ch-accept">Accept Challenge</button>
      </div>
    </div>
  `;
  document.body.appendChild(wrapper);

  const close = () => {
    document.removeEventListener('keydown', onKey);
    wrapper.remove();
  };
  const decline = () => {
    close();
    props.onDecline();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') decline();
  };

  document.addEventListener('keydown', onKey);
  wrapper.querySelector('#ch-close')?.addEventListener('click', decline);
  wrapper.querySelector('#ch-later')?.addEventListener('click', decline);
  wrapper.querySelector('#ch-accept')?.addEventListener('click', () => {
    close();
    props.onAccept();
  });
}
