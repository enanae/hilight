// A definition picked before HiLight changed its text is still the picked one (red-team, 26 Dec 2026: Chinese 在, picked
// as "be in, be at" in 2.4.0, went back to "in, at, on" after the update).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followRewordedPicks } from '../src/app/reworded-picks';
import { cachedEntry } from '../src/dictionary/definition-memory';
import { WIKTIONARY_SOURCE } from '../src/stored-versions';
import { putDefinition } from '../src/vocab/db';
import { forgetPick, mergeSensePicks, pickedSense, pickSense } from '../src/app/sense-picks';

const CHANGED = [
  ['zh', '在', 'be in, be at', 'to be in, to be at'],
  ['zh', '了', '(a change: now, already)', 'now, already (something has changed)'],
  ['ko', '결정적', 'being crucial', 'crucial'],
] as const;

describe('a picked definition whose text HiLight has changed', () => {
  let stop = () => {};
  afterEach(() => stop());
  beforeEach(() => {
    for (const [language, word] of CHANGED) forgetPick(language, word);
  });

  it('is kept as its new text, picked in an earlier version', async () => {
    for (const [language, word, before] of CHANGED) pickSense(language, word, before);
    stop = followRewordedPicks();
    for (const [language, word, , now] of CHANGED) await vi.waitFor(() => expect(pickedSense(language, word)).toBe(now));
  });

  it('is kept as its new text, restored from a backup later', async () => {
    stop = followRewordedPicks();
    mergeSensePicks(Object.fromEntries(CHANGED.map(([language, word, before]) => [`${language}\u0000${word}`, before])));
    for (const [language, word, , now] of CHANGED) await vi.waitFor(() => expect(pickedSense(language, word)).toBe(now));
  });

  it('leaves the same text picked for another word, and any other pick, as they are', async () => {
    pickSense('zh', '于', 'be in, be at');
    pickSense('ko', '결정적', 'a definition of the dictionary');
    pickSense('zh', '在', 'be in, be at');
    stop = followRewordedPicks();
    await vi.waitFor(() => expect(pickedSense('zh', '在')).toBe('to be in, to be at'));
    expect(pickedSense('zh', '于')).toBe('be in, be at');
    expect(pickedSense('ko', '결정적')).toBe('a definition of the dictionary');
  });
});

describe('an entry the device kept before HiLight changed its texts', () => {
  const textsKept = async (word: string, texts: readonly string[]) => {
    await putDefinition('ko', word, WIKTIONARY_SOURCE, { word, phonetic: '', definitions: texts.map((text) => ({ partOfSpeech: 'Noun', text })) });
    return (await cachedEntry('ko', word, WIKTIONARY_SOURCE))?.definitions.map(({ text }) => text);
  };

  it('is read with the texts of today, so that the pick is found in it', async () => {
    expect(await textsKept('결정적', ['being decisive', 'being crucial', 'definite'])).toEqual(['decisive', 'crucial', 'definite']);
  });

  it('has a definition once where two said the same', async () => {
    expect(await textsKept('가시적', ['being visible', 'visible'])).toEqual(['visible']);
  });

  it('is left as it was for a word without changed texts', async () => {
    expect(await textsKept('나무', ['tree', 'being visible'])).toEqual(['tree', 'being visible']);
  });
});
