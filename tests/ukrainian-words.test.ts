// @vitest-environment node
// Ukrainian (24 Dec 2026): its script told from Russian, its participles, and its verbs with -ся.
import { describe, expect, it } from 'vitest';
import { verbOfParticiple } from '../src/forms/participles';
import { verbWithoutReflexive } from '../src/forms/ukrainian-verbs';
import { languageOfScript } from '../src/text/script';
import { tokenize } from '../src/text/tokenizer';

/** A table of forms: each spelling's dictionary forms, an empty list for a dictionary form of its own; null when unknown. */
const table = (rows: Record<string, string[]>) => (spelling: string) => rows[spelling] ?? null;

describe('Ukrainian text', () => {
  it('is told from Russian by the letters only one of them has', () => {
    expect(languageOfScript('Жила собі бабуся, і в неї був кіт. Він їв рибу.')).toBe('uk');
    expect(languageOfScript('Жила-была бабушка, и у неё был кот. Он ел рыбу.')).toBe('ru');
    expect(languageOfScript('Мама мила раму')).toBe('ru');
  });

  it('keeps a word with an apostrophe or a hyphen whole', () => {
    const words = tokenize("Будь-який комп'ютер", 'uk').filter((token) => token.isWord).map((token) => token.text);
    expect(words).toEqual(['Будь-який', "комп'ютер"]);
  });
});

describe('a Ukrainian verb form the table does not know', () => {
  const answers = table({
    створений: ['створити'],
    відкритий: ['відкрити', 'відкритий'],
    зелений: ['зелений'],
    планує: ['планувати'],
    планують: ['планувати'],
    робити: [],
    стіл: [],
  });

  it('is the verb of a participle with another ending', () => {
    expect(verbOfParticiple('uk', 'створеної', answers)).toEqual(['створити']);
    expect(verbOfParticiple('uk', 'відкритих', answers)).toEqual(['відкрити', 'відкритий']);
    expect(verbOfParticiple('uk', 'зеленої', answers)).toBeNull();
  });

  it('is the verb without -ся', () => {
    expect(verbWithoutReflexive('планується', answers)).toEqual(['планувати']);
    expect(verbWithoutReflexive('плануються', answers)).toEqual(['планувати']);
    expect(verbWithoutReflexive('робитися', answers)).toEqual(['робити']);
    expect(verbWithoutReflexive('стілся', answers)).toBeNull();
    expect(verbWithoutReflexive('планує', answers)).toBeNull();
  });
});
