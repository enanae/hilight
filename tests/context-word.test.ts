import { beforeEach, describe, expect, it, vi } from 'vitest';

// Levels: van and iba follow ir; vino is its own word, and venir a word of its own. mata follows matar, its usual word.
const levels: Record<string, number> = { ir: 3, vino: 1, venir: 2, matar: 3 };
const levelWords: Record<string, string> = { van: 'ir', iba: 'ir', ir: 'ir', vino: 'vino', venir: 'venir', mata: 'matar', matar: 'matar' };
vi.mock('../src/vocab/vocabulary', () => ({
  vocabulary: {
    levelWord: (_: string, word: string) => levelWords[word] ?? word,
    level: (_: string, word: string) => levels[levelWords[word] ?? word] ?? 0,
  },
}));

const { followHere, followedHere, levelHere, levelWordOf } = await import('../src/app/context-word');

function span(word: string): HTMLElement {
  const element = document.createElement('span');
  element.className = 'hl-word';
  element.dataset.word = word;
  element.dataset.level = String(levels[levelWords[word] ?? word] ?? 0);
  document.body.append(element);
  return element;
}

describe('the word in focus follows the definition the panel shows for it here', () => {
  beforeEach(() => followHere('es', null, null));

  it('wears and sets the level of the dictionary form whose meaning the panel shows ("vino" read as "came")', () => {
    const vino = span('vino');
    followHere('es', vino, 'venir');
    expect(vino.dataset.follows).toBe('venir');
    expect(vino.dataset.level).toBe('2');
    expect(levelWordOf(vino)).toBe('venir');
    expect(levelHere('es', 'vino')).toBe(2);
  });

  it('shows its usual word\'s level again when the panel leaves it', () => {
    const vino = span('vino');
    followHere('es', vino, 'venir');
    followHere('es', null, null);
    expect(vino.dataset.follows).toBeUndefined();
    expect(vino.dataset.level).toBe('1');
    expect(followedHere.value).toBeNull();
    expect(levelHere('es', 'vino')).toBe(1);
  });

  it('changes nothing when the panel shows its usual word ("van": ir)', () => {
    const van = span('van');
    followHere('es', van, 'ir');
    expect(van.dataset.follows).toBeUndefined();
    expect(levelWordOf(van)).toBe('van');
    expect(followedHere.value).toBeNull();
  });

  it('follows only a dictionary form of its own: a spelling that follows another word cannot hold a level', () => {
    const vino = span('vino');
    followHere('es', vino, 'van');
    expect(vino.dataset.follows).toBeUndefined();
  });

  it('follows its own word where the panel shows a meaning of its own ("una mata", a shrub, not a form of matar)', () => {
    const mata = span('mata');
    expect(mata.dataset.level).toBe('3');
    followHere('es', mata, 'mata');
    expect(mata.dataset.follows).toBe('mata');
    expect(levelWordOf(mata)).toBe('mata');
    // The shrub has no level of its own yet: matar's is not shown on it.
    expect(mata.dataset.level).toBe('0');
    expect(levelHere('es', 'mata')).toBe(0);
    followHere('es', null, null);
    expect(mata.dataset.level).toBe('3');
  });

  it('lets go of the earlier word when the panel moves to the next', () => {
    const vino = span('vino');
    const iba = span('iba');
    followHere('es', vino, 'venir');
    followHere('es', iba, 'ir');
    expect(vino.dataset.follows).toBeUndefined();
    expect(vino.dataset.level).toBe('1');
  });
});
