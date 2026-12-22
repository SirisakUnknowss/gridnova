import { describe, expect, it } from 'vitest';
import { hasUnseenRelease, type ReleaseNote } from '@lib/releases';

const note = (version: string): ReleaseNote => ({ version, date: '2026-12-22', title: version, changes: [] });
const releases = [note('2.7.0'), note('2.6.0')];

describe('hasUnseenRelease', () => {
  it('shows notes the player has not seen, including after skipping a version', () => {
    expect(hasUnseenRelease('2.6.0', releases)).toBe(true);
    expect(hasUnseenRelease('2.3.0', releases)).toBe(true);
  });

  it('stays quiet when the installed version adds no notes', () => {
    expect(hasUnseenRelease('2.7.0', releases)).toBe(false);
    expect(hasUnseenRelease('2.7.1', releases)).toBe(false);
  });

  it('compares version parts as numbers', () => {
    expect(hasUnseenRelease('2.9.0', [note('2.10.0')])).toBe(true);
    expect(hasUnseenRelease('2.10.0', [note('2.9.0')])).toBe(false);
  });

  it('stays quiet with no notes at all', () => {
    expect(hasUnseenRelease('2.7.0', [])).toBe(false);
  });
});
