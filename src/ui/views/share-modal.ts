// Share Modal — preview + share/download for Challenge / Win / Profile / Recap / Invite cards
import { renderWinCard, renderChallengeCard, renderProfileCard, renderRecapCard, renderInviteCard, buildResultText } from '@lib/share/index';
import type { WinCardData, ChallengeCardData, ProfileCardData, RecapCardData, InviteCardData } from '@lib/share/index';
import { buildChallengeText } from '@lib/challenge';
import { ic } from '@ui/icons';
import downloadIcon from '@images/space/replacements/download-icon.webp';
import shareIcon from '@images/space/replacements/share-icon.webp';

export interface ShareModalProps {
  challenge?: ChallengeCardData;
  win?: WinCardData;
  profile?: ProfileCardData;
  recap?: RecapCardData;
  invite?: InviteCardData;
  initialTab?: 'challenge' | 'win' | 'profile' | 'recap' | 'invite';
  referralCode?: string;
  timeAttackTier?: 'sprint' | 'rush' | 'marathon';
  challengeUrl?: string;
  onClose?: () => void;
  onToast?: (msg: string) => void;
}

type CardType = 'challenge' | 'win' | 'profile' | 'recap' | 'invite';

const LABELS: Record<CardType, string> = {
  challenge: `${ic.trophy(20)} Challenge`,
  invite: `${ic.gift(20)} Invite`,
  win: `${ic.trophy(20)} Result`,
  profile: `${ic.member(20)} Profile`,
  recap: `${ic.daily(20)} Recap`,
};

export function showShareModal(props: ShareModalProps): void {
  const existing = document.getElementById('share-modal-root');
  if (existing) existing.remove();

  const available: CardType[] = [];
  if (props.challenge) available.push('challenge');
  if (props.invite) available.push('invite');
  if (props.win) available.push('win');
  if (props.profile) available.push('profile');
  if (props.recap) available.push('recap');
  if (available.length === 0) return;

  let activeType: CardType = props.initialTab && available.includes(props.initialTab)
    ? props.initialTab
    : available[0];
  let activeBlob: Blob | null = null;
  let renderVersion = 0;

  const root = document.createElement('div');
  root.id = 'share-modal-root';
  root.className = 'modal-bg active';
  root.style.cssText = 'align-items:flex-end;padding:0;';
  root.innerHTML = `
    <div class="share-sheet" id="share-sheet">
      <div class="share-sheet-handle"></div>
      <div class="share-sheet-header">
        <span class="share-sheet-title">Share</span>
        <button class="icon-btn" id="share-close" aria-label="Close">
          ${ic.close(24)}
        </button>
      </div>
      ${available.length > 1 ? `
        <div class="share-tabs">
          ${available.map(t => `
            <button class="share-tab${t === activeType ? ' active' : ''}" data-type="${t}">${LABELS[t]}</button>
          `).join('')}
        </div>
      ` : ''}
      <div class="share-preview-wrap">
        <canvas id="share-preview-canvas" class="share-preview-canvas"></canvas>
        <div class="share-preview-loading" id="share-preview-loading">Generating...</div>
      </div>
      ${props.challenge ? `
        <div class="share-text-block" id="share-challenge-block">
          <button class="btn btn--secondary btn--small" id="share-copy-challenge-link" style="width:100%;">Copy Challenge Link</button>
        </div>
      ` : ''}
      ${props.win ? `
        <div class="share-text-block" id="share-text-block">
          <pre class="share-text-preview" id="share-text-preview"></pre>
          <button class="btn btn--secondary btn--small" id="share-copy-text">Copy result text</button>
        </div>
      ` : ''}
      <div class="share-actions">
        <button class="btn btn--secondary" id="share-download"><img src="${downloadIcon}" class="share-btn-icon" alt="" /> Save Image</button>
        <button class="btn" id="share-share"><img src="${shareIcon}" class="share-btn-icon" alt="" /> Share</button>
      </div>
    </div>
  `;

  document.body.appendChild(root);

  const canvas = root.querySelector<HTMLCanvasElement>('#share-preview-canvas')!;
  const loading = root.querySelector<HTMLElement>('#share-preview-loading')!;

  // Spoiler-free text result — only meaningful for the win card, so it's
  // hidden on the other tabs.
  const rawReferralCode = props.referralCode || props.profile?.referralCode || props.invite?.referralCode;
  const referralCode = rawReferralCode && rawReferralCode !== '—' && rawReferralCode !== 'GRIDNOVA' ? rawReferralCode : undefined;
  const shareUrl = referralCode ? `https://gridnova.pages.dev/?ref=${referralCode}` : 'https://gridnova.pages.dev';
  const resultText = props.win
    ? buildResultText({
      result: props.win.result,
      mode: props.win.mode,
      date: props.win.date,
      rank: props.win.rank,
      streak: props.win.streak,
      timeAttackTier: props.timeAttackTier,
      referralCode,
      challengeUrl: props.challengeUrl,
    })
    : '';
  const challengeShareText = props.challenge
    ? buildChallengeText(props.challenge.challenge, referralCode)
    : '';
  const challengeBlock = root.querySelector<HTMLElement>('#share-challenge-block');
  const textBlock = root.querySelector<HTMLElement>('#share-text-block');
  const textPreview = root.querySelector<HTMLElement>('#share-text-preview');
  if (textPreview) textPreview.textContent = resultText;
  function syncTextBlock() {
    if (challengeBlock) challengeBlock.style.display = activeType === 'challenge' ? '' : 'none';
    if (textBlock) textBlock.style.display = activeType === 'win' ? '' : 'none';
  }
  syncTextBlock();

  root.querySelector('#share-copy-challenge-link')?.addEventListener('click', async () => {
    if (!props.challenge) return;
    try {
      await navigator.clipboard.writeText(props.challenge.challengeUrl);
      props.onToast?.('Challenge link copied — paste it with your image!');
    } catch {
      props.onToast?.('Could not copy');
    }
  });

  root.querySelector('#share-copy-text')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(resultText);
      props.onToast?.('Result copied — paste it anywhere');
    } catch {
      props.onToast?.('Could not copy');
    }
  });

  // Drag-to-dismiss on the Y axis (grab the handle or header). Pointer capture keeps
  // move/up on the captured element, so no document listeners to clean up.
  (function enableSheetDrag() {
    const sheet  = root.querySelector<HTMLElement>('#share-sheet')!;
    const grips  = root.querySelectorAll<HTMLElement>('.share-sheet-handle, .share-sheet-header');
    let down = false, startY = 0, dy = 0;
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('#share-close')) return;
      down = true; startY = e.clientY; dy = 0;
      sheet.style.transition = 'none';
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      dy = Math.max(0, e.clientY - startY);
      sheet.style.transform = `translateY(${dy}px)`;
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      sheet.style.transition = 'transform 0.25s ease';
      if (dy > 120) { sheet.style.transform = 'translateY(100%)'; setTimeout(close, 200); }
      else { sheet.style.transform = 'translateY(0)'; }
    };
    grips.forEach((el) => {
      el.style.touchAction = 'none';
      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
    });
  })();

  async function renderCard(type: CardType) {
    const version = ++renderVersion;
    loading.style.display = 'flex';
    canvas.style.opacity = '0.3';
    activeBlob = null;

    let blob: Blob | null = null;
    if (type === 'challenge' && props.challenge) blob = await renderChallengeCard(props.challenge);
    if (type === 'invite' && props.invite) blob = await renderInviteCard(props.invite);
    if (type === 'win' && props.win) blob = await renderWinCard(props.win);
    if (type === 'profile' && props.profile) blob = await renderProfileCard(props.profile);
    if (type === 'recap' && props.recap) blob = await renderRecapCard(props.recap);

    if (version !== renderVersion) return;
    loading.style.display = 'none';
    canvas.style.opacity = '1';

    if (!blob) return;
    activeBlob = blob;

    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      if (version !== renderVersion) { URL.revokeObjectURL(url); return; }
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  // Wire tabs
  root.querySelectorAll<HTMLButtonElement>('.share-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('.share-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeType = btn.dataset.type as CardType;
      syncTextBlock();
      renderCard(activeType);
    });
  });

  // Close
  function close() {
    root.remove();
    props.onClose?.();
  }
  root.querySelector('#share-close')?.addEventListener('click', close);
  root.addEventListener('click', (e) => { if (e.target === root) close(); });

  // Download — on mobile, a plain <a download> lands in Files/Downloads, not
  // Photos/Gallery. Route through the Web Share sheet first (its "Save Image"
  // option writes to Photos on iOS and to Gallery-equivalent apps on Android);
  // only fall back to the anchor download where Web Share isn't available
  // (desktop browsers).
  root.querySelector('#share-download')?.addEventListener('click', async () => {
    if (!activeBlob) return;
    const file = new File([activeBlob], `gridnova-${activeType}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(activeBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gridnova-${activeType}.png`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Share
  root.querySelector('#share-share')?.addEventListener('click', async () => {
    if (!activeBlob) return;
    // On the win tab, share the spoiler-free result text — that's the part
    // that travels and gets people curious. Elsewhere just the link.
    const shareText = activeType === 'challenge' && challengeShareText
      ? challengeShareText
      : activeType === 'win' && resultText
        ? resultText
        : shareUrl;
    const file = new File([activeBlob], `gridnova-${activeType}.png`, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: shareText });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }
    if (navigator.share) {
      try { await navigator.share({ text: shareText }); return; } catch { /* ignore */ }
    }
    // Fallback: download
    const url = URL.createObjectURL(activeBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gridnova-${activeType}.png`;
    a.click();
    URL.revokeObjectURL(url);
    props.onToast?.('Image saved!');
  });

  // Initial render
  renderCard(activeType);
}
