import type { Board } from '@engine/types';
import { difficultyLabel, sanitizeChallengerName, type FriendChallenge } from '@lib/challenge';
import { formatTime } from '@lib/format';
import trophy from '@images/space/trophyIcon.webp';
import { canvasToBlob, fillRoundRect, loadImage, sharePalette } from './helpers';

export interface ChallengeCardData {
  challenge: FriendChallenge;
  puzzle: Board;
  mistakes: number;
  hintsUsed: number;
  challengeUrl: string;
}

function drawMiniBoard(
  ctx: CanvasRenderingContext2D,
  puzzle: Board,
  x: number,
  y: number,
  size: number,
  primary: string,
  muted: string,
  bg: string,
): void {
  ctx.fillStyle = bg;
  fillRoundRect(ctx, x, y, size, size, 16);

  const pad = 12;
  const inner = size - pad * 2;
  const cell = inner / 9;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const cx = x + pad + c * cell;
      const cy = y + pad + r * cell;
      const isGiven = (puzzle[r]?.[c] ?? 0) !== 0;
      ctx.save();
      ctx.fillStyle = isGiven ? primary : muted;
      ctx.globalAlpha = isGiven ? 0.85 : 0.14;
      fillRoundRect(ctx, cx + 1.5, cy + 1.5, cell - 3, cell - 3, 3);
      ctx.restore();
    }
  }

  ctx.save();
  ctx.strokeStyle = primary;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  for (const idx of [3, 6]) {
    const offset = pad + idx * cell;
    ctx.beginPath();
    ctx.moveTo(x + offset, y + pad);
    ctx.lineTo(x + offset, y + size - pad);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + pad, y + offset);
    ctx.lineTo(x + size - pad, y + offset);
    ctx.stroke();
  }
  ctx.restore();
}

export async function renderChallengeCard(data: ChallengeCardData): Promise<Blob | null> {
  const palette = sharePalette();
  const background = getComputedStyle(document.documentElement)
    .getPropertyValue('--theme-background')
    .match(/url\(["']?(.*?)["']?\)/)?.[1];
  const [scene, icon] = await Promise.all([
    background ? loadImage(background) : Promise.resolve(null),
    loadImage(trophy),
  ]);
  await document.fonts.ready;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, 600, 600);
  if (scene) {
    const scale = Math.max(600 / scene.width, 600 / scene.height);
    const width = scene.width * scale;
    const height = scene.height * scale;
    ctx.drawImage(scene, (600 - width) / 2, (600 - height) / 2, width, height);
  }

  ctx.fillStyle = palette.surface;
  fillRoundRect(ctx, 28, 28, 544, 544, 32);

  // Top pill badge
  ctx.fillStyle = palette.primary;
  fillRoundRect(ctx, 186, 52, 228, 36, 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.onBrand;
  ctx.font = '700 15px "Fredoka", system-ui, sans-serif';
  ctx.fillText('FRIEND CHALLENGE', 300, 76);

  // Challenger headline
  const challenger = sanitizeChallengerName(data.challenge.challenger);
  ctx.fillStyle = palette.text;
  ctx.font = '700 28px "Fredoka", system-ui, sans-serif';
  ctx.fillText(`${challenger} challenges you!`, 300, 128);

  ctx.fillStyle = palette.muted;
  ctx.font = '400 16px "Fredoka", system-ui, sans-serif';
  ctx.fillText('Solve the exact same Sudoku board', 300, 156);

  // Left stats column
  const leftX = 52;
  ctx.fillStyle = palette.background;
  fillRoundRect(ctx, leftX, 184, 248, 126, 20);
  if (icon) ctx.drawImage(icon, leftX + 16, 198, 34, 34);
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.muted;
  ctx.font = '600 13px "Fredoka", system-ui, sans-serif';
  ctx.fillText('TIME TO BEAT', leftX + 58, 220);

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.primary;
  ctx.font = '700 54px "Fredoka", system-ui, sans-serif';
  ctx.fillText(formatTime(data.challenge.targetTime), leftX + 124, 290);

  // Difficulty & quality pills below time
  const diff = difficultyLabel(data.challenge.difficulty);
  const badgeText = data.mistakes === 0 && data.hintsUsed === 0
    ? 'Perfect Run'
    : data.mistakes === 0
      ? 'No Mistakes'
      : `${data.mistakes} Mistake${data.mistakes === 1 ? '' : 's'}`;

  ctx.fillStyle = palette.background;
  fillRoundRect(ctx, leftX, 324, 248, 46, 14);
  ctx.fillStyle = palette.text;
  ctx.font = '600 17px "Fredoka", system-ui, sans-serif';
  ctx.fillText(`${diff}  ·  ${badgeText}`, leftX + 124, 353);

  // Right spoiler-free 9x9 board silhouette
  drawMiniBoard(ctx, data.puzzle, 316, 184, 232, palette.primary, palette.muted, palette.background);

  // Bottom CTA strip
  ctx.fillStyle = palette.background;
  fillRoundRect(ctx, 52, 434, 496, 62, 18);
  ctx.fillStyle = palette.text;
  ctx.font = '600 19px "Fredoka", system-ui, sans-serif';
  ctx.fillText(`Can you beat ${formatTime(data.challenge.targetTime)}?`, 300, 471);

  // Footer branding
  ctx.fillStyle = palette.primary;
  ctx.font = '700 21px "Fredoka", system-ui, sans-serif';
  ctx.fillText('GridNova · gridnova.pages.dev', 300, 540);

  return canvasToBlob(canvas);
}
