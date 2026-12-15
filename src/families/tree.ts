/**
 * The layout of a family tree (story V5), apart from drawing it: which
 * relatives get a circle, where the circles go, and the short words written
 * in them. The tree has a fixed size, so that a family of three and a family
 * of twenty take the same room and nothing below it moves.
 */
import { characterFacts, hanCharacters, koreanHanja, type FamilyData, type Relative } from './families';

/** The tree's box, in CSS pixels at full size. */
export const TREE_WIDTH = 328;
export const TREE_HEIGHT = 288;
/** The radius of the middle circle and of each relative's. */
export const CENTRE_RADIUS = 46;
export const RELATIVE_RADIUS = 40;
/** How many circles go around the middle; a bigger family gives its last place to "N more". */
export const TREE_PLACES = 6;

const CENTRE = { x: TREE_WIDTH / 2, y: 142 };
const RING = 100;
/** Five or six circles are spread a little wider than tall, so that neighbours do not touch. */
const WIDE_RING = 1.12;

export interface Place {
  x: number;
  y: number;
}

/** The tree's middle. */
export function centrePlace(): Place {
  return { ...CENTRE };
}

/** The places of `count` circles around the middle, the first at the top, going clockwise. */
export function ringPlaces(count: number): Place[] {
  const stretch = count >= 5 ? WIDE_RING : 1;
  return Array.from({ length: count }, (_, i) => {
    const angle = ((-90 + (i * 360) / count) * Math.PI) / 180;
    return { x: CENTRE.x + RING * Math.cos(angle) * stretch, y: CENTRE.y + RING * Math.sin(angle) };
  });
}

/** The line from the middle circle's edge to a relative's edge. */
export function branch(to: Place): { from: Place; to: Place } {
  const dx = to.x - CENTRE.x;
  const dy = to.y - CENTRE.y;
  const length = Math.hypot(dx, dy) || 1;
  return {
    from: { x: CENTRE.x + (dx / length) * CENTRE_RADIUS, y: CENTRE.y + (dy / length) * CENTRE_RADIUS },
    to: { x: to.x - (dx / length) * RELATIVE_RADIUS, y: to.y - (dy / length) * RELATIVE_RADIUS },
  };
}

/**
 * The relatives in the order the tree shows them, those met first (each part
 * keeps the file's order, most common first), cut into the circles and the
 * rest listed under "N more".
 */
export function arrange(relatives: readonly Relative[], isMet: (word: string) => boolean): { circles: Relative[]; rest: Relative[] } {
  const ordered = [...relatives.filter((r) => isMet(r.word)), ...relatives.filter((r) => !isMet(r.word))];
  if (ordered.length <= TREE_PLACES) return { circles: ordered, rest: [] };
  return { circles: ordered.slice(0, TREE_PLACES - 1), rest: ordered.slice(TREE_PLACES - 1) };
}

/** The meaning short enough for a circle: its first piece, without a final "…" ("to do, perform" → "to do"). */
export function circleGloss(gloss: string | undefined): string {
  if (!gloss) return '';
  return gloss.split(/[,;(]/)[0]!.replace(/…$/, '').trim();
}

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
