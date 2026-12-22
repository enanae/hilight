import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS, type LevelConfig } from '../src/levels/config';
import { isFirstMark, tapResult } from '../src/app/tap-marks';
import { cleanQuickMarks, dropChanged, mergeQuickMarks, noteQuickMark, QUICK_MARKS_KEY, waitingMarks, type QuickMark } from '../src/vocab/quick-marks';
import { sourcesWithWords, startLevelCards, tappedDetail, wordsOf, type PileFacts, type SortItem } from '../src/pile/pile';
import { UNKNOWN, type Level } from '../src/types';

/** Five levels: Unknown, New, Seen, Almost, Known. */
const FIVE: LevelConfig = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'New', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Seen', color: 'teal', style: 'highlight' },
  { id: 4, name: 'Almost', color: 'blue', style: 'highlight' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];
const NONE_OFF: ReadonlySet<Level> = new Set();

describe('a tap that marks (QM3, study 2B)', () => {
  it('takes an unmarked word to Learning, Learning to Known, and opens a Known word', () => {
    expect(tapResult(DEFAULT_LEVELS, NONE_OFF, 0)).toEqual({ level: 1 });
    expect(tapResult(DEFAULT_LEVELS, NONE_OFF, 1)).toEqual({ level: 2 });
    expect(tapResult(DEFAULT_LEVELS, NONE_OFF, 2)).toBe('definition');
  });

  it('with five levels: unmarked to New, then Known; Seen to Known', () => {
    expect(tapResult(FIVE, NONE_OFF, 0)).toEqual({ level: 1 });
    expect(tapResult(FIVE, NONE_OFF, 1)).toEqual({ level: 2 });
    expect(tapResult(FIVE, NONE_OFF, 3)).toEqual({ level: 2 });
    expect(tapResult(FIVE, NONE_OFF, 4)).toEqual({ level: 2 });
  });

  it('never sends a word back to Unknown, however many taps', () => {
    let level: number = UNKNOWN;
    for (let tap = 0; tap < 6; tap++) {
      const result = tapResult(FIVE, NONE_OFF, level);
      if (result === 'definition') break;
      expect(result.level).not.toBe(UNKNOWN);
      level = result.level;
    }
    expect(level).toBe(2);
  });

  it('skips a first level that is off the path', () => {
    expect(tapResult(FIVE, new Set<Level>([1]), 0)).toEqual({ level: 3 });
  });

  it('notes only a first mark', () => {
    expect(isFirstMark(FIVE, 0)).toBe(true);
    expect(isFirstMark(FIVE, 1)).toBe(false);
  });
});

const mark = (word: string, over: Partial<QuickMark> = {}): QuickMark => ({ word, level: 1, book: 'Cuentos', section: 2, sentence: `… ${word} …`, at: 1, ...over });

describe('the note of words a tap marked (QM4)', () => {
  afterEach(() => localStorage.clear());

  it('keeps a word while it has the level the tap gave', () => {
    noteQuickMark('es', mark('puerto'));
    noteQuickMark('es', mark('barcas', { at: 2 }));
    const levels: Record<string, Level> = { puerto: 1, barcas: 1 };
    expect(waitingMarks('es', (w) => levels[w] ?? 0).map((m) => m.word)).toEqual(['puerto', 'barcas']);
    levels.puerto = 2;
    expect(waitingMarks('es', (w) => levels[w] ?? 0).map((m) => m.word)).toEqual(['barcas']);
  });

  it('drops a word once its level changed any other way', () => {
    noteQuickMark('es', mark('puerto'));
    dropChanged('es', () => 3);
    expect(localStorage.getItem(QUICK_MARKS_KEY)).toBe('{}');
  });

  it('keeps one note per word, the newest', () => {
    noteQuickMark('es', mark('puerto', { section: 1 }));
    noteQuickMark('es', mark('puerto', { section: 4, at: 5 }));
    expect(waitingMarks('es', () => 1)).toEqual([mark('puerto', { section: 4, at: 5 })]);
  });

  it('comes back from a backup, dropping what is malformed, and merges with the newer note winning', () => {
    expect(cleanQuickMarks({ es: [mark('puerto'), { word: 3 }], xx: 'no' })).toEqual({ es: [mark('puerto')] });
    expect(cleanQuickMarks([])).toBeUndefined();
    noteQuickMark('es', mark('puerto', { at: 9, section: 7 }));
    mergeQuickMarks({ es: [mark('puerto', { at: 3 }), mark('viento', { at: 4 })] });
    expect(waitingMarks('es', () => 1).map((m) => [m.word, m.section])).toEqual([
      ['viento', 2],
      ['puerto', 7],
    ]);
  });
});

describe('"Marked while reading" in Sort (QM6)', () => {
  const facts = (over: Partial<PileFacts> = {}): PileFacts => ({
    counts: new Map([['casa', { met: 4, ahead: 0, soon: 0 }]]),
    looked: () => 0,
    level: () => UNKNOWN,
    outside: () => false,
    marked: [],
    ...over,
  });

  it('leads the list whenever a tap marked words in this book', () => {
    expect(sourcesWithWords(facts({ tapped: ['puerto'] })).map((s) => s.id)).toEqual(['tapped', 'came-back', 'before']);
    expect(sourcesWithWords(facts({ tapped: ['puerto'], early: true })).map((s) => s.id)).toEqual(['tapped', 'before', 'came-back']);
    expect(sourcesWithWords(facts()).map((s) => s.id)).toEqual(['came-back', 'before']);
  });

  it('offers each word once, leaving out names and words not for me', () => {
    expect(wordsOf('tapped', facts({ tapped: ['puerto', 'Marta', 'puerto'], outside: (w) => w === 'Marta' })).map((c) => c.word)).toEqual(['puerto']);
  });

  it('names the reader\'s first level', () => {
    expect(tappedDetail('New')).toBe('Words you marked New while reading, still waiting for you to choose their level');
  });

  it('goes straight to a card per word, with no first pass', () => {
    const items: SortItem[] = ['puerto', 'viento'].map((word) => ({ word, met: 0, ahead: 0, looked: 0, sentence: null, stretches: [], readTo: null }));
    const sort = startLevelCards('es', 'Cuentos', items, { puerto: { level: 1, name: false, skip: false } });
    expect(sort.step).toBe('cards');
    expect(sort.source).toBe('tapped');
    expect(sort.answers).toEqual(['unsure', 'unsure']);
    expect(sort.before.puerto?.level).toBe(1);
  });
});
