import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { compare } from '../tools/eye/compare.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { chanceOfMissing, clutterMs, travelMs } from '../tools/eye/gaze.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { likeness, withSurroundings } from '../tools/eye/likeness.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { NUMBERS, SOURCES, valuesOf } from '../tools/eye/numbers.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { atEveryHeight } from '../tools/eye/page.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { costOfWord, faultsInDesign, READERS } from '../tools/eye/session.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { DESIGNS as TODAY } from '../tools/eye/word-panel.mjs';

type NumberEntry = { value: number; low: number; high: number; kind: string; source?: string[]; why: string };

const v = valuesOf();
const PAPER = [253, 252, 249];
const CARD = [248, 242, 230];
const PITCH = 31;
const WORDS_IN_A_LINE = [40, 110, 180, 250, 320];

const wordAt = (x: number, y: number, more = {}) => ({ text: 'palabra', x, y, w: 60, h: 23, size: 19, bold: false, family: 'Serif', ink: [31, 29, 26], mark: '', surfaces: [0], book: true, ...more });
const line = (y: number) => WORDS_IN_A_LINE.map((x) => wordAt(x, y));
const DEFINITION_LOOK = { book: false, text: 'firewood', size: 20, bold: true, family: 'Sans' };

const page = { width: 390, height: 660 };
const wholePage = { colour: PAPER, edge: false, x: 195, y: 330, w: 390, h: 660 };
const card = { colour: CARD, edge: true, x: 195, y: 560, w: 390, h: 200 };

/** Ten lines of a book, and a definition on a card at the foot or between the third line and the fourth. */
function design({ definitionY = 520, onCard = true, look = DEFINITION_LOOK, gap = 0, wordStays = true } = {}) {
  const lines = Array.from({ length: 10 }, (_, i) => line(80 + i * PITCH + (i > 2 ? gap : 0)));
  const definition = wordAt(110, definitionY, { ...look, book: false, surfaces: onCard ? [0, 1] : [0] });
  const place = (y: number) => ({ x: 110, y, w: 60, h: 23 });
  return { id: 'x', name: 'x', path: [], wordStays, scene: { page, surfaces: [wholePage, card], words: [...lines.flat(), definition], looks: { word: place(80 + 2 * PITCH), definition: place(definitionY) } } };
}

describe('the numbers behind the eye simulation', () => {
  it.each(Object.entries(NUMBERS) as [string, NumberEntry][])('%s lies in its range and says where it comes from', (_, n) => {
    expect(n.low).toBeLessThanOrEqual(n.value);
    expect(n.high).toBeGreaterThanOrEqual(n.value);
    expect(['measured', 'assumed']).toContain(n.kind);
    if (n.kind === 'measured') expect(n.source?.every((s) => s in SOURCES)).toBe(true);
    expect(n.why).not.toBe('');
  });

  it('refuses a number it does not know', () => {
    expect(() => valuesOf({ blinks: 1 })).toThrow('blinks');
  });
});

describe('one move of the eyes', () => {
  it('costs more the longer it is, and a long one more than its share', () => {
    expect(travelMs(200, v)).toBeGreaterThan(travelMs(100, v));
    expect(travelMs(400, v) - travelMs(300, v)).toBeGreaterThan(travelMs(200, v) - travelMs(100, v));
  });

  it('lands on the wrong line more often after a long way', () => {
    expect(chanceOfMissing(12, 0.5, v)).toBeGreaterThan(chanceOfMissing(2, 0.5, v));
  });

  it('meets more lookalikes on a long way than on a short one', () => {
    const words = withSurroundings({ page, surfaces: [wholePage], words: Array.from({ length: 18 }, (_, i) => line(60 + i * PITCH)).flat() });
    const target = { x: 180, y: 300, look: words[0] };
    expect(clutterMs({ x: 180, y: 60 }, target, words, v)).toBeGreaterThan(clutterMs({ x: 180, y: 240 }, target, words, v));
  });
});

describe('how much two words look alike', () => {
  const pair = (more: object) => withSurroundings({ page, surfaces: [wholePage, card], words: [wordAt(40, 80), wordAt(110, 80, more)] });
  const alike = (more: object) => {
    const [a, b] = pair(more);
    return likeness(a, b, v);
  };

  it('is complete for two words of the same line', () => {
    expect(alike({})).toBe(1);
  });

  it('is less with a highlight, another typeface or a surface of its own, and least with all of them', () => {
    const all = { mark: 'yellow', family: 'Sans', surfaces: [0, 1] };
    for (const one of [{ mark: 'yellow' }, { family: 'Sans' }, { surfaces: [0, 1] }]) {
      expect(alike(one)).toBeLessThan(1);
      expect(alike(all)).toBeLessThan(alike(one));
    }
  });
});

describe('one marked word', () => {
  const cost = (d: object, reader = READERS.usual) => costOfWord(d, v, reader);

  it('costs more when the definition is far from the word', () => {
    expect(cost(design({ definitionY: 600 })).ms).toBeGreaterThan(cost(design({ definitionY: 460 })).ms);
  });

  it('costs less when the definition lies on a card than when it looks and lies like the text', () => {
    const likeTheBook = design({ onCard: false, look: { ...DEFINITION_LOOK, size: 19, bold: false, family: 'Serif' } });
    expect(cost(design()).clutter).toBeLessThan(cost(likeTheBook).clutter);
    expect(cost(design(), READERS.new).ms).toBeLessThan(cost(likeTheBook, READERS.new).ms);
  });

  it('charges for lines that are parted, and for the text moving, and not for a whole text that stays', () => {
    const whole = cost(design({ wordStays: false }));
    const parted = cost(design({ definitionY: 80 + 2 * PITCH + 45, gap: 60, onCard: false, wordStays: false }));
    expect(whole.split).toBe(0);
    expect(parted.split).toBeGreaterThan(0);
  });

  it('never costs a new reader less than one who knows the buttons', () => {
    expect(cost(TODAY[0], READERS.new).ms).toBeGreaterThan(cost(TODAY[0]).ms);
  });
});

describe('the page behind the panel', () => {
  it('stands at five heights, always whole and above the card', () => {
    const scenes = atEveryHeight({ ...design().scene, wordStays: false });
    expect(scenes).toHaveLength(5);
    for (const { words, looks } of scenes) {
      const book = words.filter((w: { book: boolean }) => w.book);
      expect(Math.max(...book.map((w: { y: number }) => w.y))).toBeLessThan(520);
      expect(book.some((w: { x: number; y: number }) => w.x === looks.word.x && Math.abs(w.y - looks.word.y) < 1)).toBe(true);
    }
  });
});

describe('the comparison', () => {
  it('puts the first design at 100 and its parts add up', () => {
    const [today] = compare(TODAY);
    const parts = Object.values(today.parts as Record<string, number>).reduce((a, b) => a + b, 0);
    expect(today.cost).toBe(100);
    expect(Math.abs(parts - 100)).toBeLessThanOrEqual(2);
  });

  it('says when a design does not name its places', () => {
    const { scene } = design();
    expect(faultsInDesign({ scene, path: ['next'] })).toEqual(['its scene does not say where "next" is']);
  });
});
