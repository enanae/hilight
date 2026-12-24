/**
 * A word's parts that carry meaning (word parts round, stories WP1, WP3, WP5), as the low word panel, the Family tab
 * and Practice show them, split the same way on every screen.
 *
 * Readers trusted a wrong part less than none (interviews, and the walkthrough of 8 Dec), so a split is shown only when
 * the reader can check it against the word:
 * - each part can be seen, in order, in the written word (jetzt is not je + zu, which is the word's history);
 * - joining letters (Biene-n-stock, barn-e-barn) count for that but are never shown on their own;
 * - a prefix or ending takes its meaning from a short list checked by hand per language (AFFIXES), never from the
 *   dictionary's notes ("Regular construction of comparative");
 * - a short part, or a part whose meaning has several words, keeps its meaning only if it fits the whole word's
 *   definition (derfor: der "there" fits "therefore", for "too" does not), and at least one part must fit it
 *   (noensinne "ever" is not somebody + anger).
 * A Sino-Korean word gets the syllable it shares with another word, with that word's definition (미술관: 관, as in
 * 도서관 "library"), not a meaning per hanja: the file's first meaning of a hanja is often the wrong one (館 "hotel").
 */
import { characterFacts, familyOf, hanCharacters, isAffix, syllablesOf, type CharactersData, type FamilyData, type RootsData, type SyllablesData } from './families';
import { primaryLanguage } from '../text/word-key';

export interface WordPart {
  /** The part as written in the word ("Lampe", "un-"). */
  text: string;
  /** Its meaning in a few plain words ("lamp"), or null where none can be trusted. */
  meaning: string | null;
}

/** A syllable of a Sino-Korean word that another word shares, written with the same hanja. */
export interface SharedSyllable {
  syllable: string;
  hanja: string;
  /** A word that shares it ("도서관"): one the reader has, else the most common. */
  example: string;
  /** The example's definition, in a few words ("library"), or null. */
  exampleMeaning: string | null;
}

/** The most words a part's meaning may have: a short gloss, not a definition. */
const MAX_MEANING_WORDS = 4;

/** How many of a word's parts must have a meaning for the row to be worth its room. */
const MIN_MEANINGS = 2;

/** The most senses a gloss may list for its first to be shown: past that, which one fits the word is a guess. */
const MAX_SENSES = 2;

/** A part this short keeps its meaning only if the meaning fits the whole word's definition (for "too" in derfor, efter
 * "slow" in därefter): short words have many senses, and the file gives only the first. */
const SHORT_PART = 5;

/** The fewest letters a part must share with the word for the reader to see it there (sehn of sehnen in Sehnsucht). */
const SEEN_LETTERS = 3;

/** Glosses that say what a part does in grammar instead of what it means, which readers could not use. */
const GRAMMAR_TALK = /^(?:forms?|forming|used|use|suffix|prefix|separable|inseparable|added|adds|makes?|marks?|expresses|variant|alternative|abbreviation|see|regular|(?:denot|indicat|creat|deriv|signif)\w*)\b/iu;

/**
 * Prefixes and endings with a plain meaning that holds in nearly every word they make, written and checked by hand.
 * One not listed shows without a meaning: the dictionary's notes on affixes are grammar talk or the wrong sense.
 */
const AFFIXES: Record<string, Record<string, string>> = {
  de: { 'un-': 'not', 'zurück-': 'back', 'wieder-': 'again', 'vor-': 'before', 'nach-': 'after', 'aus-': 'out', 'mit-': 'with', 'über-': 'over', 'unter-': 'under', '-los': 'without', '-bar': '-able', '-heit': '-ness', '-keit': '-ness', '-chen': 'small', '-lein': 'small', '-in': 'woman', '-schaft': '-ship' },
  nb: { 'u-': 'not', 'gjen-': 'again', 'over-': 'over', 'under-': 'under', '-løs': 'without', '-het': '-ness', '-inne': 'woman' },
  nn: { 'u-': 'not', '-laus': 'without', '-het': '-ness' },
  da: { 'u-': 'not', 'gen-': 'again', '-løs': 'without', '-hed': '-ness', '-inde': 'woman' },
  sv: { 'o-': 'not', 'åter-': 'again', 'miss-': 'wrongly', '-lös': 'without', '-are': 'person who does it', '-het': '-ness', '-inna': 'woman' },
  nl: { 'on-': 'not', 'her-': 'again', '-loos': 'without', '-heid': '-ness', '-tje': 'small', '-je': 'small' },
  en: { 'un-': 'not', 're-': 'again', '-less': 'without', '-ness': '-ness', '-ful': 'full of' },
  es: { 're-': 'again', 'des-': 'reverse', 'mal-': 'badly', 'sub-': 'under', 'pre-': 'before', 'contra-': 'against', '-ito': 'small', '-ita': 'small', '-illo': 'small', '-uelo': 'small', '-mente': '-ly' },
  pt: { 're-': 'again', 'des-': 'reverse', 'mal-': 'badly', 'pre-': 'before', '-inho': 'small', '-inha': 'small', '-mente': '-ly' },
  // -ment is left out: it makes nouns (changement) as well as adverbs (rapidement).
  fr: { 're-': 'again', 'dé-': 'reverse', 'mal-': 'badly', 'sous-': 'under', 'pré-': 'before', '-ette': 'small' },
  it: { 'ri-': 'again', 'pre-': 'before', '-etto': 'small', '-etta': 'small', '-ino': 'small', '-ina': 'small', '-mente': '-ly' },
  pl: { 'nie-': 'not', '-ek': 'small', '-ik': 'small' },
  ru: { 'не-': 'not' },
  uk: { 'не-': 'not' },
  id: { 'ber-': 'having, doing', 'ter-': 'most; done by chance', 'se-': 'one, the same', 'tak-': 'not' },
  fi: { '-ton': 'without', '-tön': 'without' },
  tr: { '-siz': 'without', '-sız': 'without', '-suz': 'without', '-süz': 'without' },
};

/** Words too common to show that two definitions are about the same thing. */
const STOP_WORDS = new Set(['to', 'of', 'or', 'an', 'at', 'as', 'is', 'it', 'be', 'on', 'in', 'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'its', 'one', 'some', 'something', 'someone', 'used', 'kind', 'type']);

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
 * The word's parts, or null unless the file splits it into two or more parts the reader can see in it, at least two
 * have a meaning, and at least one of those fits the word's own definition (see the top of this file).
 */
export function wordParts(data: FamilyData, word: string, language = ''): WordPart[] | null {
  if (data.kind !== 'roots') return null;
  const entry = data.words[word] ?? data.words[capitalised(word)];
  const listed = entry?.p;
  const whole = entry?.g;
  if (!listed || !whole || !visibleIn(word, listed)) return null;
  const shown = listed.filter((part) => !isJoiner(part));
  if (shown.length < 2) return null;
  const affixes = AFFIXES[primaryLanguage(language)] ?? {};
  const parts = shown.map((part, i) => partOf(data, affixes, part, i, shown.length, whole));
  const meanings = parts.filter((part) => part.meaning !== null);
  if (meanings.length < MIN_MEANINGS) return null;
  return meanings.some((part) => fits(part.meaning!, whole)) ? parts : null;
}

/** A Sino-Korean word's hanja (美術館), or null: from the Korean family file, which has them for every such word. */
export function familyHanja(data: FamilyData, word: string): string | null {
  return data.kind === 'syllables' ? (data.words[word]?.h ?? null) : null;
}

/**
 * The first syllable of a Sino-Korean word that a word the reader has (`has`) shares with the same hanja, or null. Only
 * the reader's own words: the file lists a syllable's words in no useful order, so a word of its choosing is as often
 * a rare one (일루, "first base") as a word the reader could link to.
 */
export function sharedSyllable(data: FamilyData, word: string, has: (other: string) => boolean): SharedSyllable | null {
  if (data.kind !== 'syllables') return null;
  for (const { syllable, hanja, key } of syllablesWithHanja(data, word)) {
    const example = data.syllables[key]?.find((other) => other !== word && has(other) && plainMeaning(data.words[other]?.g, other) !== null);
    if (example) return { syllable, hanja, example, exampleMeaning: plainMeaning(data.words[example]?.g, example) };
  }
  return null;
}

function syllablesWithHanja(data: SyllablesData, word: string): { syllable: string; hanja: string; key: string }[] {
  const hanja = data.words[word]?.h;
  const syllables = [...word];
  const characters = hanja ? [...hanja] : [];
  if (characters.length === 0 || characters.length !== syllables.length) return [];
  // Only the syllables written in Hanja: 經驗하다's 하다 has no character to share.
  return syllables
    .map((syllable, i) => ({ syllable, hanja: characters[i]!, key: `${syllable}${characters[i]}` }))
    .filter(({ hanja }) => /^\p{Script=Han}$/u.test(hanja));
}

/** A part and its meaning: as a prefix at the start, an ending at the end, else as a word of its own. */
function partOf(data: RootsData, affixes: Record<string, string>, part: string, index: number, count: number, whole: string): WordPart {
  const bare = bareOf(part);
  const asAffix = [index === 0 ? `${bare}-` : null, index === count - 1 ? `-${bare}` : null].filter((key): key is string => key !== null);
  const affix = asAffix.find((key) => key in data.affixes || key in affixes);
  if (affix) return { text: affix, meaning: affixes[affix] ?? null };
  const meaning = plainMeaning((data.words[bare] ?? data.words[capitalised(bare)])?.g, bare);
  // A short part ("for", "tre") or a meaning of several words ("digital photograph") is often the wrong sense: it is
  // kept only where it fits the word's own definition.
  const doubtful = meaning !== null && (bare.length <= SHORT_PART || contentWords(meaning).length > 1);
  return { text: bare, meaning: doubtful && !fits(meaning, whole) ? null : meaning };
}

/** Whether a part's meaning and the word's definition share a word ("room" in "bedroom", "there" in "therefore"). */
function fits(meaning: string, whole: string): boolean {
  const theirs = contentWords(whole);
  return contentWords(meaning).some((mine) => theirs.some((other) => other.includes(stemOf(mine)) || mine.includes(stemOf(other)) || commonStart(mine, other) >= 5));
}

/** A word without its last letter when it is long enough to have an ending ("believe" in "unbelievable"). */
function stemOf(word: string): string {
  return word.length >= 5 ? word.slice(0, -1) : word;
}

function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/\p{L}+/gu) ?? []).filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/**
 * Whether the parts can be seen in the word, in order: each part starts where the last ended, allowing a verb or noun
 * to lose its ending inside the word (sehnen in Sehnsucht, glauben in unglaublich), and the parts reach its end.
 */
function visibleIn(word: string, parts: string[]): boolean {
  const text = word.toLowerCase();
  let at = 0;
  for (const part of parts) {
    const bare = bareOf(part).toLowerCase();
    const shared = commonStart(bare, text.slice(at));
    const needed = Math.min(bare.length, Math.max(SEEN_LETTERS, bare.length - 2));
    if (shared < needed) return false;
    at += shared;
  }
  return text.length - at <= 1;
}

function commonStart(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

/** A joining letter or two between parts, written with a hyphen on both sides ("-n-", "-er-", "-s-"). */
function isJoiner(part: string): boolean {
  return /^-.+-$/u.test(part);
}

function capitalised(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function bareOf(part: string): string {
  return part.replace(/^-|-$/gu, '');
}

/**
 * A part as the Family tab offers it (story WP3, combined check W1): the part, a line under it (its meaning; for a
 * Korean syllable, its hanja for a reader who reads them and a word that shares it), and the family it grows when
 * chosen: a prefix or an ending grows the family of the words built with it. `family` is null for a part no other
 * word shares: it shows, but cannot be chosen.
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
export function familyParts(data: FamilyData, word: string, showHanja: boolean, language = '', has: (other: string) => boolean = () => false): PartChoice[] | null {
  if (data.kind === 'characters') return characterParts(data, word);
  if (data.kind === 'syllables') {
    const syllables = syllablesWithHanja(data, word);
    if (syllables.length < 2) return null;
    return syllables.map(({ syllable, hanja, key }) => {
      const others = (data.syllables[key] ?? []).filter((other) => other !== word);
      // Under each syllable, as in the low word panel: a word of the reader's that shares it, with its definition.
      const example = others.find((other) => has(other) && plainMeaning(data.words[other]?.g, other) !== null);
      const under = [showHanja ? hanja : null, example ? `${example} ${plainMeaning(data.words[example]?.g, example)}` : null].filter(Boolean).join(' · ') || null;
      return { text: syllable, under, family: others.length > 0 ? { key, word, syllable: key } : null };
    });
  }
  const parts = wordParts(data, word, language);
  if (!parts) return null;
  return parts.map((part) => {
    const bare = bareOf(part.text);
    // A prefix or an ending grows the family of the words built with it (-løs: håpløs, lydløs).
    const affix = isAffix(part.text);
    const family = affix ? familyOf(data, word, part.text) : familyOf(data, bare);
    const others = family?.relatives.some((relative) => relative.word !== word && relative.word !== capitalised(word));
    if (!family || !others) return { text: part.text, under: part.meaning, family: null };
    return { text: part.text, under: part.meaning, family: affix ? { key: family.key, word: family.centre.word, syllable: part.text } : { key: family.key, word: family.centre.word } };
  });
}

/**
 * A Chinese or Japanese word's characters as the Family tab offers them (WF6): each with its reading in this word
 * first (readers' rule: reading before meaning), then its meaning where the file has one that fits its family.
 */
function characterParts(data: CharactersData, word: string): PartChoice[] | null {
  if (hanCharacters(word).length < 2) return null;
  const syllables = new Set(syllablesOf(data, word));
  const seen = new Set<string>();
  return characterFacts(data, word)
    .filter(({ character }) => !seen.has(character) && seen.add(character))
    .map(({ character, reading, meaning }) => ({
      text: character,
      under: [reading, meaning].filter(Boolean).join(' · ') || null,
      family: syllables.has(character) ? { key: character, word, syllable: character } : null,
    }));
}
