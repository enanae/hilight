/**
 * A word's parts that carry meaning (word parts round, story WP1), as the low word panel's parts row shows them.
 *
 * - A word the family file splits (Taschenlampe: Tasche + Lampe; unglaublich: un- + glauben + -lich) gets its parts,
 *   each with a plain meaning where the file has one it can trust. Readers trusted a wrong meaning less than none, so
 *   a part whose gloss is grammar talk ("Used to form adjectives"), only repeats the part ("re-"), or lists many
 *   senses (Bund: alliance, bundle...) is shown without one.
 * - A Sino-Korean word gets the syllable it shares with a word the reader already has (미술관: 관, as in 도서관), not a
 *   meaning per hanja: the file's first meaning of a hanja is often the wrong one for the word (館 "hotel").
 */
import { familyOf, type FamilyData, type RootsData } from './families';

export interface WordPart {
  /** The part as written in the word ("Lampe", "un-"). */
  text: string;
  /** Its meaning in a few plain words ("lamp"), or null where the file has none it can trust. */
  meaning: string | null;
}

/** A syllable of a Sino-Korean word that another word the reader has shares, written with the same hanja. */
export interface SharedSyllable {
  syllable: string;
  hanja: string;
  /** The reader's word that shares it ("도서관"). */
  example: string;
}

/** The most words a part's meaning may have: a short gloss, not a definition. */
const MAX_MEANING_WORDS = 4;

/** How many of a word's parts must have a meaning for the row to be worth its room. */
const MIN_MEANINGS = 2;

/** The most senses a gloss may list for its first to be shown: past that, which one fits the word is a guess. */
const MAX_SENSES = 2;

/** Glosses that say what a part does in grammar instead of what it means, which readers could not use. */
const GRAMMAR_TALK = /^(?:forms?|forming|used|use|suffix|prefix|separable|inseparable|added|adds|makes?|marks?|expresses|variant|alternative|abbreviation|see|(?:denot|indicat|creat|deriv|signif)\w*)\b/iu;

/** A part's gloss cut to its first sense, without a leading article, if it is plain enough to show; else null. */
export function plainMeaning(gloss: string | undefined, part: string): string | null {
  if (!gloss || /…$/u.test(gloss.trim())) return null;
  const senses = gloss
    .split(/[,;]/u)
    .map((sense) => sense.trim())
    .filter(Boolean);
  if (senses.length === 0 || senses.length > MAX_SENSES) return null;
  const first = senses[0]!
    .replace(/\(.*?\)/gu, '')
    .trim()
    .replace(/^(a|an|the)\s+/iu, '');
  if (!first || /^-|-$/u.test(first) || GRAMMAR_TALK.test(first)) return null;
  if (first.toLowerCase() === bareOf(part).toLowerCase()) return null;
  if (first.split(/\s+/u).length > MAX_MEANING_WORDS) return null;
  return first;
}

/**
 * The word's parts, or null unless the file splits it into two or more parts and at least two have a meaning: a word
 * made of one known word and a suffix (liquidement: liquide + -ment) is plain enough without a row.
 */
export function wordParts(data: FamilyData, word: string): WordPart[] | null {
  if (data.kind !== 'roots') return null;
  const listed = (data.words[word] ?? data.words[capitalised(word)])?.p;
  if (!listed || listed.length < 2) return null;
  const parts = listed.map((part, i) => partOf(data, part, i, listed.length));
  return parts.filter((part) => part.meaning !== null).length >= MIN_MEANINGS ? parts : null;
}

/**
 * The first syllable of a Sino-Korean word that a word the reader has (`has`) shares with the same hanja, or null.
 * Families list their most common words first, so the example is the most common such word.
 */
export function sharedSyllable(data: FamilyData, word: string, has: (other: string) => boolean): SharedSyllable | null {
  if (data.kind !== 'syllables') return null;
  const hanja = data.words[word]?.h;
  const syllables = [...word];
  const characters = hanja ? [...hanja] : [];
  if (characters.length === 0 || characters.length !== syllables.length) return null;
  for (const [i, character] of characters.entries()) {
    const syllable = syllables[i]!;
    const example = data.syllables[`${syllable}${character}`]?.find((other) => other !== word && has(other));
    if (example) return { syllable, hanja: character, example };
  }
  return null;
}

/** A part and its meaning: as a prefix at the start, a suffix at the end, else as a word of its own. */
function partOf(data: RootsData, part: string, index: number, count: number): WordPart {
  const bare = bareOf(part);
  const asAffix = [index === 0 ? `${bare}-` : null, index === count - 1 ? `-${bare}` : null].filter((key): key is string => key !== null);
  const affix = asAffix.find((key) => key in data.affixes);
  if (affix) return { text: affix, meaning: plainMeaning(data.affixes[affix], affix) };
  return { text: bare, meaning: plainMeaning(data.words[bare]?.g, bare) };
}

function bareOf(part: string): string {
  return part.replace(/^-|-$/gu, '');
}

function capitalised(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * A part as the Family tab offers it (story WP3, combined check W1): the part, a line under it (its meaning, or a
 * Korean syllable's hanja for a reader who reads them), and the family it grows when chosen. `family` is null for a
 * part no other word shares (most prefixes and endings): it shows, but cannot be chosen.
 */
export interface PartChoice {
  text: string;
  under: string | null;
  family: { key: string; word: string; syllable?: string } | null;
}

/**
 * The parts the Family tab shows above the tree, split as the low word panel splits the word (the same split on every
 * screen): a split word's parts, or a Sino-Korean word's syllables. Null for a word with fewer than two.
 */
export function familyParts(data: FamilyData, word: string, showHanja: boolean): PartChoice[] | null {
  if (data.kind === 'syllables') {
    const hanja = data.words[word]?.h;
    const syllables = [...word];
    const characters = hanja ? [...hanja] : [];
    if (syllables.length < 2 || characters.length !== syllables.length) return null;
    return syllables.map((syllable, i) => {
      const key = `${syllable}${characters[i]}`;
      const shared = (data.syllables[key] ?? []).some((other) => other !== word);
      return { text: syllable, under: showHanja ? characters[i]! : null, family: shared ? { key, word, syllable: key } : null };
    });
  }
  const parts = wordParts(data, word);
  if (!parts) return null;
  return parts.map((part) => {
    const bare = bareOf(part.text);
    const family = /^-|-$/u.test(part.text) ? null : familyOf(data, bare);
    const others = family?.relatives.some((relative) => relative.word !== word && relative.word !== capitalised(word));
    return { text: part.text, under: part.meaning, family: family && others ? { key: family.key, word: family.centre.word } : null };
  });
}
