import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { isUnknownChoice, levelAfterTap, pressedLevel, rowLevels } from '../src/levels/unknown-choice';

describe('the two ways back to unknown (launch plan B11)', () => {
  it('shows Unknown as a button, or leaves it out', () => {
    expect(rowLevels(DEFAULT_LEVELS, 'button').map((l) => l.name)).toEqual(['Unknown', 'Learning', 'Known']);
    expect(rowLevels(DEFAULT_LEVELS, 'again').map((l) => l.name)).toEqual(['Learning', 'Known']);
  });

  it('presses Unknown while nothing is saved, or presses nothing', () => {
    expect(pressedLevel(0, 'button')).toBe(0);
    expect(pressedLevel(0, 'again')).toBeNull();
    expect(pressedLevel(1, 'again')).toBe(1);
  });

  it('clears the level only when the pressed level is tapped again, and only without the button', () => {
    expect(levelAfterTap(1, 1, 'again')).toEqual({ level: 0, cleared: true });
    expect(levelAfterTap(1, 2, 'again')).toEqual({ level: 2, cleared: false });
    expect(levelAfterTap(0, 1, 'again')).toEqual({ level: 1, cleared: false });
    expect(levelAfterTap(1, 1, 'button')).toEqual({ level: 1, cleared: false });
    expect(levelAfterTap(1, 0, 'button')).toEqual({ level: 0, cleared: false });
  });

  it('reads only the two stored values', () => {
    expect(isUnknownChoice('again')).toBe(true);
    expect(isUnknownChoice('off')).toBe(false);
    expect(isUnknownChoice(null)).toBe(false);
  });
});
