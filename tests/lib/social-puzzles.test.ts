import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { generatePuzzle } from '../../src/engine/generator';
import { readChallengeFromSearch } from '../../src/lib/challenge';

// Coordinates and targets from the published artwork, including X/Y/Z puzzles.
const targets: [number, string, number][] = [
  [600, 'E5', 0], [600, 'E5', 1], [600, 'E5', 2], [600, '', 0],
  [900, 'A9', 2], [900, '', 0], [600, 'B1', 6], [600, 'H7', 9],
  [900, 'F2', 7], [480, '', 0], [1200, 'A9', 7], [1200, 'F5', 8],
];

targets.forEach(([seconds, cell, digit], index) => {
  const id = String(index + 1).padStart(3, '0');
  it(`opens Facebook puzzle ${id} with its original target and attribution`, () => {
    const folder = 'community-post/facebook-' + id;
    const caption = readFileSync(folder + (index ? '/caption-en.txt' : '/caption.txt'), 'utf8');
    const link = new URL(caption.match(/https:\/\/gridnova\.pages\.dev\/\?\S+/)![0]);
    expect(link.searchParams.get('utm_source')).toBe('facebook');
    expect(link.searchParams.get('utm_campaign')).toBe('sudoku_' + id);
    const challenge = readChallengeFromSearch(link.search)!;
    expect(challenge.targetTime).toBe(seconds);
    const { puzzle, solution } = generatePuzzle(challenge);
    if (!cell) return;
    const r = Number(cell[1]) - 1;
    const c = cell.charCodeAt(0) - 65;
    expect(puzzle[r][c]).toBe(0);
    if (digit) expect(solution[r][c]).toBe(digit);
    else expect([3, 4, 6]).toContain(solution[r][c]);
  });
});
