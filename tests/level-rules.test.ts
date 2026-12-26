// @vitest-environment node
// The small rules that decide which level a word ends with, away from the words' store: a copy opened on another
// device, several spellings of one word, levels given back, and who gave the level.
import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS, levelRank } from '../src/levels/config';
import { KNOWN, type Level, type VocabRow, type WordHow } from '../src/types';
import { bookCoverage, CoverageTally, knownShare } from '../src/vocab/coverage';
import { comparisonSaid, shortTitle } from '../src/vocab/compare-books';
import type { ChangeRecord } from '../src/vocab/changes';
import { indexChanges, markedByIn, type LevelsNow } from '../src/vocab/marked-by';
import { planImport, planReplace, withPicks, type WordsHere } from '../src/vocab/newer-wins';
import { placeInBook } from '../src/vocab/occurrences';
import { movedLevels } from '../src/vocab/restore-moved';
import { wordJoins, withWordKeys } from '../src/vocab/same-word';
import { createWordHows } from '../src/vocab/word-hows';

const LEARNING = 1 as Level;
const NOW = 1_800_000_000_000;
const rank = (level: Level) => levelRank(DEFAULT_LEVELS, level);
const row = (word: string, level: 1 | 2, changed?: number): VocabRow => ({ language: 'nb', word, level, ...(changed !== undefined && { changed }) });

/** This device's words, where hunden and hundene show the level of hund. */
function here(levels: Record<string, Level>, changed: Record<string, number> = {}): WordsHere {
  const key = (word: string) => (word.startsWith('hund') ? 'hund' : word);
  return { key, level: (word) => levels[key(word)] ?? 0, changedAt: (word) => changed[key(word)] };
}

describe("opening a copy of the reader's words", () => {
  it('takes the newest of several forms of one word, else the first', () => {
    const dated = [row('hunden', 1, 100), row('hundene', 2, 200), row('hund', 1)];
    expect(planImport('nb', dated, here({}), NOW).rows).toEqual([row('hund', 2, 200)]);
    expect(planReplace(dated, here({}), [], NOW).entries).toEqual([{ word: 'hund', level: 2, changed: 200 }]);
    const undated = [row('hunden', 1), row('hundene', 2)];
    expect(planImport('nb', undated, here({}), NOW).rows).toEqual([row('hund', 1)]);
    expect(planReplace(undated, here({}), [], NOW).entries).toEqual([{ word: 'hund', level: 1 }]);
  });

  it('is as planned when the reader picked nothing, or picked what was kept anyway', () => {
    const plan = planImport('nb', [row('hus', 2, 200)], here({ hus: LEARNING }, { hus: 100 }), NOW);
    expect(withPicks('nb', plan, new Map())).toBe(plan);
    expect(withPicks('nb', plan, new Map([['hus', 'copy']]))).toEqual(plan);
    expect(withPicks('nb', plan, new Map([['hus', 'here']]))).toMatchObject({ rows: [], newer: 0, keptHere: 1 });
  });

  it('removes a word saved here under two forms once, when it replaces the words', () => {
    const plan = planReplace([row('hus', 1)], here({ hund: LEARNING }), [{ word: 'hund', level: 1 }, { word: 'hunden', level: 1 }, { word: 'bil', level: 0 }], NOW);
    expect(plan.removed).toBe(1);
    expect(plan.entries).toEqual([{ word: 'hus', level: 1 }, { word: 'hund', level: 0 }, { word: 'hunden', level: 0 }]);
  });
});

describe('several spellings of one word', () => {
  const straight = "don't";
  const curled = 'don’t';

  it('become one row under its key, with the level set last and the newest date', () => {
    expect(withWordKeys([{ word: curled, level: 2, changed: 100 }, { word: straight, level: 1, changed: 200 }], 'en', rank)).toEqual([{ word: straight, level: 1, changed: 200 }]);
  });

  it('keep the level further along when none has a date', () => {
    expect(withWordKeys([{ word: straight, level: 1 }, { word: curled, level: 2 }], 'en', rank)).toEqual([{ word: straight, level: 2 }]);
  });

  it('are joined to the key also when the key itself is not saved', () => {
    expect(wordJoins([{ word: curled, level: 1 }, { word: 'cat', level: 1 }], 'en', rank)).toEqual([{ word: straight, from: [curled], row: { word: straight, level: 1 }, keptFrom: curled }]);
  });
});

describe('giving back levels that moved to the wrong word', () => {
  const restore = (saved: [string, Level][], recorded: [string, Level][], words: string[]) =>
    movedLevels({ saved: new Map(saved), recorded: new Map(recorded), isOwnForm: (word) => word !== 'losa', otherForms: () => ['el', 'él', 'lo'], words, rank });

  it('gives each word one level, the furthest along of the words its level may have gone to', () => {
    expect(restore([['el', 1], ['él', 2]], [], ['los', 'los'])).toEqual([{ word: 'los', level: 2 }]);
    expect(restore([['el', 2], ['él', 1]], [], ['los'])).toEqual([{ word: 'los', level: 2 }]);
  });

  it("goes by the reader's own records first, and gives nothing when the word was last set back to Unknown", () => {
    expect(restore([['el', 2]], [['los', 1]], ['los'])).toEqual([{ word: 'los', level: 1 }]);
    expect(restore([['el', 2]], [['los', 0]], ['los'])).toEqual([]);
  });

  it('passes over a word with a level, a form of another word, and one whose level went nowhere', () => {
    expect(restore([['el', 2], ['los', 1]], [], ['los', 'losa'])).toEqual([]);
    expect(restore([], [], ['los'])).toEqual([]);
  });
});

describe('who gave a word its level', () => {
  const change = (kind: 'read-past' | 'forget', after: Level, at = 1_000): ChangeRecord => ({ id: String(at), at, language: 'es', cause: { kind }, words: [{ word: 'casa', before: 0, after }] }) as unknown as ChangeRecord;
  const now = (level: Level, how?: WordHow, changedAt?: number): LevelsNow => ({ level: () => level, changedAt: () => changedAt, how: () => how });

  it('is said with the date of the change while the change is kept, and after that with the date of the level', () => {
    const changes = indexChanges([change('read-past', KNOWN)]);
    expect(markedByIn(changes, now(KNOWN, 'read-past', 5_000), 'es', 'casa')).toEqual({ how: 'read-past', at: 1_000, level: KNOWN });
    expect(markedByIn(new Map(), now(KNOWN, 'read-past', 5_000), 'es', 'casa')).toEqual({ how: 'read-past', at: 5_000, level: KNOWN });
    expect(markedByIn(new Map(), now(KNOWN, 'read-past'), 'es', 'casa')).toEqual({ how: 'read-past', at: 0, level: KNOWN });
  });

  it('is not said of a word with no level, or one the reader changed since', () => {
    expect(markedByIn(new Map(), now(0, 'read-past'), 'es', 'casa')).toBeNull();
    const changes = indexChanges([change('read-past', KNOWN)]);
    expect(markedByIn(changes, now(LEARNING), 'es', 'casa')).toBeNull();
    expect(markedByIn(changes, now(KNOWN, undefined, 200_000), 'es', 'casa')).toBeNull();
  });

  it('is not HiLight once a later change by the reader held the word, or set it back to Unknown', () => {
    expect(markedByIn(indexChanges([change('read-past', KNOWN), change('forget', KNOWN, 2_000)]), now(KNOWN), 'es', 'casa')).toBeNull();
    expect(markedByIn(indexChanges([change('read-past', KNOWN), change('read-past', 0, 2_000)]), now(KNOWN), 'es', 'casa')).toBeNull();
  });

  it('is written on the row to store, and an old answer is taken off it', () => {
    const hows = createWordHows();
    const plain = { language: 'es', word: 'casa', level: 2 } as VocabRow;
    expect(hows.row(plain)).toBe(plain);
    expect(hows.row({ ...plain, how: 'copy' })).toEqual(plain);
    expect(hows.mark('es', ['casa', 'gato', 'sol'], new Map<string, Level>([['casa', 2], ['gato', 0]]), 'read-past')).toEqual([{ word: 'casa', level: 2 }]);
    expect(hows.row(plain)).toEqual({ ...plain, how: 'read-past' });
    // The same again changes nothing.
    expect(hows.mark('es', ['casa'], new Map<string, Level>([['casa', 2]]), 'read-past')).toEqual([]);
  });
});

describe('how much of a book is known', () => {
  const counts = new Map([['la', 6], ['casa', 3], ['marta', 1]]);
  const levels = (set: Record<string, Level>) => (word: string): Level => set[word] ?? 0;

  it('leaves out the words on levels put aside', () => {
    const coverage = bookCoverage(counts, levels({ la: KNOWN, marta: LEARNING }), DEFAULT_LEVELS, new Set([LEARNING]));
    expect(coverage.total).toBe(9);
    expect(knownShare(coverage)).toBeCloseTo(6 / 9);
  });

  it('is none for a book without words', () => {
    expect(knownShare(bookCoverage(new Map(), levels({}), DEFAULT_LEVELS))).toBe(0);
  });

  it("follows a phrase's level at the words inside it only", () => {
    let phrase: Level = 0;
    const tally = new CoverageTally(counts, levels({}), DEFAULT_LEVELS, new Set(), { inside: new Map([['casa', new Map([['la casa', 2]])]]), levelOf: () => phrase });
    expect(knownShare(tally.coverage())).toBe(0);
    expect(tally.recountPhrases(['la casa'])).toBe(false);
    phrase = KNOWN;
    expect(tally.recountPhrases(['another phrase'])).toBe(false);
    expect(tally.recountPhrases(['la casa'])).toBe(true);
    // Two of the three times casa is printed stand in the phrase.
    expect(knownShare(tally.coverage())).toBeCloseTo(2 / 10);
  });
});

describe('a place in the whole book', () => {
  it('lies between the starts of its section and the next, and at the end for the last', () => {
    const starts = [0, 0.5];
    expect(placeInBook(starts, 0, 0.5)).toBe(0.25);
    expect(placeInBook(starts, 1, 1)).toBe(1);
    expect(placeInBook(starts, 0, 7)).toBe(0.5);
    expect(placeInBook(starts, 1, -1)).toBe(0.5);
    expect(placeInBook(starts, 9, 0.5)).toBe(0);
  });
});

describe('another book beside this one', () => {
  it('is named by a short title', () => {
    expect(shortTitle('El reloj: una novela')).toBe('El reloj');
    expect(shortTitle('La casa de los espíritus')).toBe('La casa');
    expect(shortTitle('Moby')).toBe('Moby');
    expect(shortTitle('银河铁道之夜的故事集')).toBe('银河铁道之夜');
  });

  it('is easier, harder or about as hard', () => {
    expect(comparisonSaid('easier', 'El reloj')).toBe('Easier for you than El reloj');
    expect(comparisonSaid('harder', 'El reloj')).toBe('Harder for you than El reloj');
    expect(comparisonSaid('like', 'El reloj')).toBe('About as hard as El reloj for you');
  });
});
