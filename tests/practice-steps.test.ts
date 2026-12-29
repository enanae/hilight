// @vitest-environment node
// The step model of practice (P1, P8), the pages ahead (P4) and the choices at Recognise.
import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS, type LevelConfig } from '../src/levels/config';
import { bookOrder, chapterPages, gotRightLast, knewLately, nextPages, readiness, scanAhead, sliceSpan, AHEAD_PAGES, LONG_CHAPTER_PAGES } from '../src/practice/ahead';
import { shortMeaning, wholeMeaning, threeChoices } from '../src/practice/choices';
import { CHOOSE, REMEMBER, RECOGNISE, PRODUCE, WITHOUT_CHOOSE, levelAfterAnswer, readStartStep, spreadSteps, startSteps, stepAfter, stepNow, storedStep, suggestion, writeStartStep } from '../src/practice/steps';
import { KNOWN } from '../src/types';

const levels = (n: number): LevelConfig => [
  DEFAULT_LEVELS[0]!,
  ...[1, 3, 4, 5].slice(0, n).map((id) => ({ id: id as 1, name: `L${id}`, color: 'amber' as const, style: 'highlight' as const })),
  DEFAULT_LEVELS[2]!,
];

describe('steps', () => {
  it('spreads one to four levels over the four steps', () => {
    expect(spreadSteps(1)).toEqual([RECOGNISE]);
    expect(spreadSteps(2)).toEqual([RECOGNISE, REMEMBER]);
    expect(spreadSteps(3)).toEqual([RECOGNISE, CHOOSE, PRODUCE]);
    expect(spreadSteps(4)).toEqual([RECOGNISE, REMEMBER, CHOOSE, PRODUCE]);
  });

  it('stores Produce under the code it had before Choose came, and Choose under a new one', () => {
    expect(storedStep(PRODUCE)).toBe(2);
    expect(storedStep(CHOOSE)).toBe(3);
    expect(storedStep(2)).toBe(PRODUCE);
    expect(storedStep(REMEMBER)).toBe(REMEMBER);
    expect(readStartStep(2)).toBe(PRODUCE);
    expect(readStartStep('off')).toBe('off');
    expect(readStartStep(7)).toBeUndefined();
    expect(writeStartStep(CHOOSE)).toBe(3);
  });

  it('takes the reader\'s own starting steps over the spread', () => {
    expect([...startSteps(levels(3), { '3': 'off' }).entries()]).toEqual([
      [1, RECOGNISE],
      [3, 'off'],
      [4, PRODUCE],
    ]);
  });

  it('keeps a word\'s own step while it stays at its level, else its level\'s', () => {
    expect(stepNow({ step: PRODUCE, level: 1 }, 1, RECOGNISE)).toBe(PRODUCE);
    expect(stepNow({ step: PRODUCE, level: 1 }, 3, REMEMBER)).toBe(REMEMBER);
    expect(stepNow(undefined, 1, REMEMBER)).toBe(REMEMBER);
  });

  it('moves one step up or down, and passes Produce', () => {
    expect(stepAfter(RECOGNISE, true)).toEqual({ step: REMEMBER, passed: false });
    expect(stepAfter(RECOGNISE, false)).toEqual({ step: RECOGNISE, passed: false });
    expect(stepAfter(REMEMBER, true)).toEqual({ step: CHOOSE, passed: false });
    expect(stepAfter(CHOOSE, true)).toEqual({ step: PRODUCE, passed: false });
    expect(stepAfter(PRODUCE, false)).toEqual({ step: CHOOSE, passed: false });
    expect(stepAfter(PRODUCE, true)).toEqual({ step: PRODUCE, passed: true });
  });

  it('goes from Remember straight to Produce, both ways, on a path without Choose', () => {
    expect(stepAfter(REMEMBER, true, WITHOUT_CHOOSE)).toEqual({ step: PRODUCE, passed: false });
    expect(stepAfter(PRODUCE, false, WITHOUT_CHOOSE)).toEqual({ step: REMEMBER, passed: false });
    // A word whose level starts at Choose counts as at Produce there.
    expect(stepAfter(CHOOSE, true, WITHOUT_CHOOSE)).toEqual({ step: PRODUCE, passed: true });
    expect(stepAfter(CHOOSE, false, WITHOUT_CHOOSE)).toEqual({ step: REMEMBER, passed: false });
  });

  it('suggests one level up once a word climbs into its step, and Known once it passes Say it', () => {
    const config = levels(3);
    const starts = startSteps(config, {});
    expect(suggestion(config, starts, 1, REMEMBER, false)).toBeNull();
    expect(suggestion(config, starts, 1, CHOOSE, false)).toEqual({ to: 3 });
    expect(suggestion(config, starts, 3, PRODUCE, false)).toEqual({ to: 4 });
    // Past Say it, Known is offered even with a practised level above (fix story FS1).
    expect(suggestion(config, starts, 3, PRODUCE, true)).toEqual({ to: KNOWN });
    expect(suggestion(config, starts, 4, PRODUCE, true)).toEqual({ to: KNOWN });
    expect(suggestion(config, starts, 4, PRODUCE, false)).toBeNull();
    // Climbing back to its own level's step after a miss suggests nothing.
    expect(suggestion(config, starts, 3, REMEMBER, false)).toBeNull();
    // Four levels, one on each step: one level up at a time, never skipped.
    const four = levels(4);
    const fourStarts = startSteps(four, {});
    expect(suggestion(four, fourStarts, 3, CHOOSE, false)).toEqual({ to: 4 });
    expect(suggestion(four, fourStarts, 4, PRODUCE, false)).toEqual({ to: 5 });
    // A level not practised is passed over.
    expect(suggestion(config, startSteps(config, { '3': 'off' }), 1, PRODUCE, false)).toEqual({ to: 4 });
    // One level: Known after Say it.
    expect(suggestion(DEFAULT_LEVELS, startSteps(DEFAULT_LEVELS, {}), 1, PRODUCE, true)).toEqual({ to: KNOWN });
  });
});

describe('the next pages: nextPages and chapterPages are the one span the warm-up and Sort’s "In the next pages" take', () => {
  const PAGE = 1000;

  it('takes a chapter whole, or its first pages when it is long, in the reader’s pages', () => {
    expect(chapterPages(3000, PAGE)).toEqual({ from: 0, to: 3000 });
    expect(chapterPages(LONG_CHAPTER_PAGES * PAGE + 1, PAGE)).toEqual({ from: 0, to: AHEAD_PAGES * PAGE });
  });

  it('takes the rest of a chapter from the place on, or nothing when less than a page is left', () => {
    expect(nextPages(PAGE + 500, 600, PAGE)).toBeNull();
    expect(nextPages(20_000, 100, PAGE)).toEqual({ from: 100, to: 100 + AHEAD_PAGES * PAGE });
    expect(nextPages(2500, 0, PAGE)).toEqual({ from: 0, to: 2500 });
  });

  it('cuts the text at spaces, never inside a word', () => {
    const blocks = ['One two three.', 'Four five six.'];
    expect(sliceSpan(blocks, { from: 4, to: 17 })).toEqual(['two three.', 'Four']);
    expect(sliceSpan(blocks, { from: 5, to: 20 })).toEqual(['three.', 'Four five']);
  });

  it('counts the words there, and what the reader knows of them', () => {
    const scan = scanAhead(['El rabo y el regalo, el rabo.'], 'es', null);
    expect(scan.words.get('rabo')).toBe(2);
    const levelOf = (word: string) => (word === 'rabo' ? 1 : word === 'regalo' ? 1 : 2);
    const r = readiness(scan.words, levelOf as never, (word) => word === 'regalo');
    expect(r.learning).toBe(2);
    expect(r.lately).toBe(1);
    expect(knewLately({ box: 1, due: 10 }, 5)).toBe(true);
    expect(knewLately({ box: 0, due: 10, missed: true }, 5)).toBe(false);
    expect(knewLately({ box: 1, due: 4 }, 5)).toBe(false);
    // The figures count a word got right the last time, due again or not (R23 tomas-3): they change only with the reader.
    expect(gotRightLast({ box: 1, due: 4 })).toBe(true);
    expect(gotRightLast({ box: 0, due: 10, missed: true })).toBe(false);
    expect(gotRightLast(undefined)).toBe(false);
  });
});

describe('choices at Recognise', () => {
  it('a short meaning: the first sense up to a semicolon, never cut in the middle, and without a long explanation', () => {
    expect(shortMeaning({ word: 'x', phonetic: '', definitions: [{ partOfSpeech: 'noun', text: 'house; home' }] }, 'en')).toBe('house');
    expect(shortMeaning({ word: 'x', phonetic: '', definitions: [{ partOfSpeech: 'noun', text: 'orange (the fruit or the colour)' }] }, 'en')).toBe('orange (the fruit or the colour)');
    const words = 'to do, perform, execute, carry out';
    const text = `${words} (in Latin America sometimes with dative of the person, to make someone do)`;
    expect(shortMeaning({ word: 'x', phonetic: '', definitions: [{ partOfSpeech: 'verb', text: `${text}; to cause` }] }, 'en')).toBe(words);
    expect(wholeMeaning({ word: 'x', phonetic: '', definitions: [{ partOfSpeech: 'verb', text: `${text}; to cause` }] }, 'en')).toBe(`${text}; to cause`);
    expect(shortMeaning({ word: 'x', phonetic: '', definitions: [{ partOfSpeech: 'verb', text: 'plural of y', formOf: true }] }, 'en')).toBeNull();
  });

  it("a word's own example is left out, as it would show which meaning is the right one", () => {
    const entry = (word: string, text: string) => ({ word, phonetic: '', definitions: [{ partOfSpeech: 'suffix', text }] });
    const sou = entry('そう', 'looks, seems (忙しそう: looks busy)');
    expect([shortMeaning(sou, 'ja'), wholeMeaning(sou, 'ja')]).toEqual(['looks, seems', 'looks, seems']);
    expect(wholeMeaning(entry('vorm', 'in front of the; of the (Angst vorm Wolf: fear of the wolf)'), 'de')).toBe('in front of the; of the');
    // What a bracket says about the meaning stays.
    expect(wholeMeaning(entry('sie', 'you (polite, written Sie)'), 'de')).toBe('you (polite)');
    expect(wholeMeaning(entry('naranja', 'orange (the fruit or the colour)'), 'es')).toBe('orange (the fruit or the colour)');
  });

  it('three different meanings, the same each time for a word, or none without two others', () => {
    const three = threeChoices('house', ['dog', 'House', 'cat', 'sun'], 'casa')!;
    expect(three).toHaveLength(3);
    expect(three).toContain('house');
    expect(three.filter((m) => m.toLowerCase() === 'house')).toHaveLength(1);
    expect(threeChoices('house', ['dog', 'House', 'cat', 'sun'], 'casa')).toEqual(three);
    expect(threeChoices('house', ['dog', 'house'], 'casa')).toBeNull();
  });

  it('takes the round\'s own meanings only when nothing else is left, so no card is answered by elimination (FS11)', () => {
    const round = new Set(['dog', 'cat']);
    for (const seed of ['casa', 'mesa', 'silla', 'perro']) {
      const three = threeChoices('house', ['dog', 'cat', 'sun', 'tree'], seed, round)!;
      expect(three.filter((m) => round.has(m))).toEqual([]);
    }
    const short = threeChoices('house', ['dog', 'cat', 'sun'], 'casa', round)!;
    expect(short).toContain('sun');
    expect(short.filter((m) => round.has(m))).toHaveLength(1);
  });

  it('puts the right meaning in a new place each time a card comes back (FS11)', () => {
    for (const seed of ['casa', 'mesa', 'silla', 'perro', 'gato']) {
      const places = [0, 1, 2, 3].map((n) => threeChoices('house', ['dog', 'cat', 'sun', 'tree'], seed, new Set(), n)!.indexOf('house'));
      for (let n = 1; n < places.length; n++) expect(places[n]).not.toBe(places[n - 1]);
    }
  });
});

describe('levelAfterAnswer: Practice moves words between levels (Ane, 10 Dec)', () => {
  const config: LevelConfig = [
    DEFAULT_LEVELS[0]!,
    { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
    { id: 3, name: 'Familiar', color: 'teal', style: 'highlight' },
    { id: 4, name: 'Names', color: 'grey', style: 'highlight' },
    DEFAULT_LEVELS[2]!,
  ];
  // Learning starts at Recognise, Familiar at Choose; Names is left out of practice.
  const starts = startSteps(config, { '3': CHOOSE, '4': 'off' });

  it('moves up where the end screen would suggest, and to Known only when ready', () => {
    expect(levelAfterAnswer(config, starts, 1, CHOOSE, true, false)).toBe(3);
    expect(levelAfterAnswer(config, starts, 1, REMEMBER, true, false)).toBeNull();
    expect(levelAfterAnswer(config, starts, 3, PRODUCE, true, false)).toBeNull();
    expect(levelAfterAnswer(config, starts, 3, PRODUCE, true, true)).toBe(KNOWN);
  });

  it('moves one level down when a miss takes the step below where the level starts, never below the lowest', () => {
    expect(levelAfterAnswer(config, starts, 3, REMEMBER, false, false)).toBe(1);
    expect(levelAfterAnswer(config, starts, 3, CHOOSE, false, false)).toBeNull();
    expect(levelAfterAnswer(config, starts, 1, RECOGNISE, false, false)).toBeNull();
    // A Known word (practised only when Practice made it Known) goes back to the highest practised level.
    expect(levelAfterAnswer(config, starts, KNOWN, CHOOSE, false, false)).toBe(3);
    // A level left out of practice is never moved.
    expect(levelAfterAnswer(config, starts, 4, RECOGNISE, false, false)).toBeNull();
  });
});

describe('bookOrder: words never practised come in the order the book gives them (Ane, 10 Dec)', () => {
  it('most frequent first, ties by first appearance, words not in the book last in the order given', () => {
    const counts = new Map([['ser', 3], ['casa', 9], ['perro', 3], ['gato', 9]]);
    expect(bookOrder(counts, ['abeja', 'gato', 'perro', 'casa', 'ser', 'zorro'])).toEqual(['casa', 'gato', 'ser', 'perro', 'abeja', 'zorro']);
  });

  it('counts an item under the word its level belongs to', () => {
    expect(bookOrder(new Map([['hablar', 5], ['casa', 2]]), ['casa', 'hablaba'], (w) => (w === 'hablaba' ? 'hablar' : w))).toEqual(['hablaba', 'casa']);
  });
});
