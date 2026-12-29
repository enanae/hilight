/**
 * The layout of a family's ring of circles, apart from drawing it: which words get a circle, where the circles go, and
 * the short words written in them. The ring has a fixed size, so that a family of three and a family of twenty take the
 * same room and nothing below it moves.
 */
import { characterFacts, hanCharacters, koreanHanja, type FamilyData, type Relative } from './families';

/** The width every ring takes, in CSS pixels at full size. */
export const RING_WIDTH = 328;
/** The radius of the middle circle and of each word's. */
export const CENTRE_RADIUS = 46;
export const WORD_RADIUS = 43;
/** How many circles go around the middle; a bigger family gives its last place to "N more". */
export const RING_PLACES = 6;

export interface Place {
  x: number;
  y: number;
}

/** Where the circles go, for one shape of the ring. */
export interface RingShape {
  height: number;
  centre: Place;
  /** The places of `count` circles, going clockwise. */
  places(count: number): Place[];
}

/** The ring as Ane chose it (29 Dec 2026, number 17): evenly around the middle, the first at the top. */
export const ROUND: RingShape = {
  height: 288,
  centre: { x: RING_WIDTH / 2, y: 144 },
  places(count) {
    // Five or six circles are spread a little wider than tall, so that neighbours do not touch.
    const stretch = count >= 5 ? 1.12 : 1;
    return Array.from({ length: count }, (_, i) => {
      const angle = ((-90 + (i * 360) / count) * Math.PI) / 180;
      return { x: this.centre.x + 100 * Math.cos(angle) * stretch, y: this.centre.y + 100 * Math.sin(angle) };
    });
  },
};

const FLAT_MIDDLE = { x: RING_WIDTH / 2, y: 111 };
const aroundFlatMiddle = (x: number, y: number): Place => ({ x: FLAT_MIDDLE.x + x, y: FLAT_MIDDLE.y + y });
const [TOP_LEFT, TOP_RIGHT, RIGHT, BOTTOM_RIGHT, BOTTOM_LEFT, LEFT] = [
  aroundFlatMiddle(-62, -67),
  aroundFlatMiddle(62, -67),
  aroundFlatMiddle(121, 0),
  aroundFlatMiddle(62, 67),
  aroundFlatMiddle(-62, 67),
  aroundFlatMiddle(-121, 0),
] as const;
const FLAT_PLACES: readonly (readonly Place[])[] = [
  [],
  [RIGHT],
  [RIGHT, LEFT],
  [TOP_LEFT, RIGHT, BOTTOM_LEFT],
  [TOP_LEFT, TOP_RIGHT, BOTTOM_RIGHT, BOTTOM_LEFT],
  [TOP_LEFT, TOP_RIGHT, RIGHT, BOTTOM_RIGHT, BOTTOM_LEFT],
  [TOP_LEFT, TOP_RIGHT, RIGHT, BOTTOM_RIGHT, BOTTOM_LEFT, LEFT],
];

/**
 * The same circles, as large, 66 px lower in all: two above, two below and one on each side. For a window too short for
 * the round ring, whose lowest circles were out of sight there (a phone 659 px high, 29 Dec 2026).
 */
export const FLAT: RingShape = { height: 222, centre: FLAT_MIDDLE, places: (count) => [...FLAT_PLACES[count]!] };

/** The line from the middle circle's edge to a word's edge. */
export function branch(centre: Place, to: Place): { from: Place; to: Place } {
  const dx = to.x - centre.x;
  const dy = to.y - centre.y;
  const length = Math.hypot(dx, dy) || 1;
  return {
    from: { x: centre.x + (dx / length) * CENTRE_RADIUS, y: centre.y + (dy / length) * CENTRE_RADIUS },
    to: { x: to.x - (dx / length) * WORD_RADIUS, y: to.y - (dy / length) * WORD_RADIUS },
  };
}

/**
 * The words in the circles, one screen of them at a time. Up to six are all shown; of more, five, and the last place is
 * the button that shows the next five, so that it stays under the finger. `left`: how many come after these.
 */
export function ringPage(words: readonly Relative[], page: number): { shown: Relative[]; left: number; paged: boolean } {
  if (words.length <= RING_PLACES) return { shown: [...words], left: 0, paged: false };
  const size = RING_PLACES - 1;
  const from = (page % Math.ceil(words.length / size)) * size;
  const shown = words.slice(from, from + size);
  return { shown, left: words.length - from - shown.length, paged: true };
}

/** A word longer than this is written on two lines in its circle, where it has a part to divide it at. */
const ONE_LINE_LETTERS = 10;

/** Not divided where one line would still hold this much of it ("pas-/amontañas"). */
const LONGEST_LINE = 0.75;

/**
 * Where a long word is divided on two lines in its circle: where one of its parts begins, nearest the middle
 * ("Eintritts-/karte", "descom-/poner"), or where one ends if none begins inside it. Null for a word that fits one line,
 * or that has no good place to divide it at.
 */
export function divideAt({ word, p: parts = [] }: Pick<Relative, 'word' | 'p'>, shared: string | null): number | null {
  if (word.length <= ONE_LINE_LETTERS) return null;
  const inside = (at: number) => at > 1 && at < word.length - 1;
  const fromMiddle = (at: number) => Math.abs(at - word.length / 2);
  const found = [shared ?? '', ...parts]
    .map((part) => part.replace(/^-|-$/gu, '').toLowerCase())
    .map((part) => ({ part, at: word.toLowerCase().lastIndexOf(part) }))
    .filter(({ part, at }) => part !== '' && at >= 0);
  const starts = found.map(({ at }) => at).filter(inside);
  const ends = found.map(({ part, at }) => at + part.length).filter(inside);
  const at = (starts.length > 0 ? starts : ends).sort((a, b) => fromMiddle(a) - fromMiddle(b))[0] ?? 0;
  return Math.max(at, word.length - at) < LONGEST_LINE * word.length ? at : null;
}

/** The meaning short enough for a circle: its first piece, without a final "…" ("to do, perform" → "to do"). */
export function circleGloss(gloss: string | undefined): string {
  if (!gloss) return '';
  return gloss.split(/[,;(]/)[0]!.replace(/…$/, '').trim();
}

/** The same without the "to" of a verb, which took a third of a circle's line. */
export const circleText = (gloss: string | undefined): string => circleGloss(gloss).replace(/^to (?=\S)/, '');

/** One piece of how a word is built: a part, and its meaning where the file has one. */
export interface BuildPart {
  part: string;
  /** For Korean, the Hanja of a syllable. */
  hanja?: string;
  /** For Chinese and Japanese, the character's reading in this word. */
  reading?: string;
  meaning?: string;
}

/** One Han character. */
const HAN = /^\p{Script=Han}$/u;

/**
 * How a word is built, from what the file says: its parts with the meanings
 * of its prefixes and suffixes ("des-" "undo", "hacer"), or for Korean each
 * syllable with its Hanja and that character's meaning; a Chinese or Japanese
 * word, each character with its reading in the word and its meaning where one
 * fits. Empty when the file does not say.
 */
export function howBuilt(data: FamilyData, word: string): BuildPart[] {
  const facts = data.words[word];
  if (data.kind === 'syllables') {
    const hanja = koreanHanja(data, word);
    if (!hanja) return [];
    // A word written partly in Hanja (經驗하다): the Hangul after the Hanja is one part ("경 經 + 험 驗 + 하다").
    const sounds = [...word];
    const parts: BuildPart[] = [];
    [...hanja].forEach((char, i) => {
      const sound = sounds[i] ?? '';
      const last = parts.at(-1);
      if (HAN.test(char)) parts.push({ part: sound, hanja: char, meaning: data.hanja[char]?.[1] });
      else if (last && last.hanja === undefined) last.part += sound;
      else parts.push({ part: sound });
    });
    return parts;
  }
  if (data.kind === 'letters') return [];
  if (data.kind === 'characters') {
    if (hanCharacters(word).length < 2) return [];
    return characterFacts(data, word).map(({ character, reading, meaning }) => ({ part: character, reading, meaning }));
  }
  return (facts?.p ?? []).map((part) => ({ part, meaning: data.affixes[part] }));
}
