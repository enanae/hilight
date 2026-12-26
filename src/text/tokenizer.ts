/**
 * The one rule for what a word and a sentence are, and how a word is
 * normalised. Segmentation uses Intl.Segmenter, so scripts written without
 * spaces (Chinese, Japanese, Thai) split into words too. A language can have
 * an analyser registered instead (see analysers/), which also supplies each
 * word's dictionary form.
 */
import { withMarkedWords } from './analysers/japanese-marked-words';
import { withListedHyphens } from './hyphenated-words';
import { applyCorrections, correctionsFor } from './corrections';
import { joinVietnameseWords } from './vietnamese-words';
import { withParticleVerbs } from './particle-verbs';
import { withThaiCompounds } from './thai-words';
import { normalizeWord } from './normalize-word';
import { skippedWordsIn } from './skipped-words';
import { primaryLanguage } from './word-key';
import { sentenceEndsWithSpace } from '../languages/words';
import { OFFERED, descriptionOf } from '../languages/all';
import { listed, type Answer, type StepAfterDividing } from '../languages/shape';

// Their homes are small modules of their own (launch checklist 4.7); every caller of the tokenizer still finds them here.
export { normalizeWord } from './normalize-word';
export { setSkippedWords } from './skipped-words';

export interface Token {
  text: string;
  isWord: boolean;
  /** The word's dictionary form, already normalised. Absent when no analyser supplied one. */
  lemma?: string;
  /** How the printed form is read (Japanese: hiragana). */
  reading?: string;
  /**
   * A short definition that came with the analyser's dictionary. A word with
   * several entries (a Chinese character with several readings) has one line
   * per entry, each starting with the entry's reading and a tab.
   */
  gloss?: string;
  /** Every sense of the analyser's dictionary entry, when the gloss leaves some out (Chinese: 被 "quilt", "by", ...). */
  senses?: string[];
  /** The form to ask the online dictionary for, when it differs from the saved key (Chinese: the traditional form). */
  lookup?: string;
  /**
   * The word under the suffixes the analyser found on it, which a dictionary lists less often than the word itself:
   * Korean 해님 (해 + the polite 님) is 해. Looked up when the word has no entry of its own.
   */
  head?: string;
  /**
   * The word's class in its sentence, as the analyser read it and as Wiktionary names its sections ('Noun', 'Verb',
   * 'Particle'...): of a word's senses, those of this class fit it here (Korean 이 before a noun is the determiner
   * "this", not the noun "tooth"). Only from analysers that tag words: Korean and Japanese.
   */
  wordClass?: string;
  /** The hanja of the sense the gloss gives (Korean 면 "side": 面), where the word's dictionary page has look-alikes with others. */
  hanja?: string;
  /** The dictionary words a compound is made of (Korean 이웃사람: 이웃, 사람), looked up when the compound has no entry of its own. */
  parts?: string[];
  /**
   * The endings and particles after the word's dictionary word, as "form/TAG" (Korean 돌아왔더니: 었/EP, 더니/EC), so that
   * the word panel can say what they add (korean-endings.ts). Only from Kiwi, the Korean analyser.
   */
  endings?: string[];
  /** A verb or particle saved under the verb they make together (see particle-verbs.ts): the two as printed ("fängt … an"). */
  joined?: string;
  /** The reader said the word is a name (see Corrections.names): not highlighted, not counted, not vocabulary. */
  isName?: true;
  /** The analyser said the word is grammar (Japanese particles and auxiliaries): not highlighted, not counted, not vocabulary. */
  isGrammar?: true;
  /** The reader put the word outside the levels with Not for me (story SP11): not highlighted, not counted, not vocabulary. */
  isSkipped?: true;
}

/** Whether a token is a word that counts as vocabulary: not a name, not a grammar word. */
export function isVocabulary(token: Token): boolean {
  return token.isWord && !token.isName && !token.isGrammar && !token.isSkipped;
}

/** Splits one language's text into tokens. Tokens must cover the text exactly: their `text` values joined give the input. */
export interface Analyser {
  tokenize(text: string): Token[];
  /** Which analyser this is, its version, and what it has learnt that its words follow (splitting-key.ts). */
  key?(): string;
  /** Whether the words it gives for the text now are its last word on it, not a guess until its worker answers; true when absent. */
  isSettled?(text: string): boolean;
}

const analysers = new Map<string, Analyser>();

/** Use this analyser for a language (primary subtag, e.g. 'ja') from now on; null goes back to the browser's splitter. */
export function setAnalyser(language: string, analyser: Analyser | null): void {
  const key = primaryLanguage(language);
  if (analyser) analysers.set(key, analyser);
  else analysers.delete(key);
}

/**
 * The word under the suffixes the language's analyser finds on it (Token.head: Korean 해님 is 해), for looking up when
 * the word has no entry of its own; undefined without an analyser or such a suffix.
 */
export function analysedHead(word: string, language: string): string | undefined {
  const words = analysers.get(primaryLanguage(language))?.tokenize(word).filter((token) => token.isWord) ?? [];
  return words.length === 1 ? words[0]!.head : undefined;
}

export function hasAnalyser(language: string): boolean {
  return analysers.has(primaryLanguage(language));
}

/** The language's analyser (for splitting-key.ts), 'browser' without one; null for one that does not say which it is. */
export function analyserKey(language: string): string | null {
  const analyser = analysers.get(primaryLanguage(language));
  return analyser ? (analyser.key?.() ?? null) : 'browser';
}

/** Whether the text's words are known for good, not guessed until the analyser's worker answers. */
export function isSplitSettled(text: string, language: string): boolean {
  return analysers.get(primaryLanguage(language))?.isSettled?.(text) ?? true;
}

/** The key a word is saved and looked up under: its dictionary form when the analyser gave one, else the normalised printed form. */
export function wordKey(token: Token, locale: string): string {
  return token.lemma ?? normalizeWord(token.text, locale);
}

const segmenters = new Map<string, Intl.Segmenter>();

/** One segmenter per locale and granularity; an invalid locale tag falls back to 'und'. */
function segmenterFor(locale: string, granularity: 'word' | 'sentence'): Intl.Segmenter {
  const key = `${locale}:${granularity}`;
  let segmenter = segmenters.get(key);
  if (!segmenter) {
    try {
      segmenter = new Intl.Segmenter(locale, { granularity });
    } catch {
      segmenter = new Intl.Segmenter('und', { granularity });
    }
    segmenters.set(key, segmenter);
  }
  return segmenter;
}

/** For each language, a word that starts with one of its short words joined by an apostrophe ("l'eau"). */
const elisions = new Map<string, RegExp | null>();

function elisionFor(locale: string): RegExp | null {
  const language = primaryLanguage(locale);
  let pattern = elisions.get(language);
  if (pattern === undefined) {
    const prefixes = listed(descriptionOf(language)?.words?.joinedByApostrophe);
    pattern = prefixes.length > 0 ? new RegExp(`^((?:${prefixes.join('|')})['\u2019])(\\p{L}.*)$`, 'iu') : null;
    elisions.set(language, pattern);
  }
  return pattern;
}

/**
 * A printed word with its elided article or pronoun split off ("l'origine": l', origine; "s'est": s', est), as the page
 * splits it; any other word alone. The apostrophe is written ' in the parts.
 */
export function elidedParts(word: string, locale: string): string[] {
  const found = elisionFor(locale)?.exec(word);
  return found?.[1] && found[2] ? [found[1].replace('’', "'"), found[2]] : [word];
}

/** The elided article or pronoun a gap between two words ends in (" l’" before "origine"), or null. */
export function elidedAtEnd(gap: string, locale: string): string | null {
  const found = elisionFor(locale)?.exec(`${gap.trimStart()}x`);
  return found?.[1] && found[2] === 'x' ? found[1].replace('’', "'") : null;
}

/**
 * Split text into words and the gaps between them (spaces, punctuation),
 * with the language's analyser when one is registered, then apply the
 * reader's corrections for the language (see corrections.ts), then save a
 * verb whose particle stands apart under the joined verb (particle-verbs.ts). A word
 * contains at least one letter, so numbers are gaps.
 */
export function tokenize(text: string, locale: string): Token[] {
  const tokens = splitWords(text, locale);
  const corrections = correctionsFor(locale);
  const normalize = (word: string) => normalizeWord(word, locale);
  // The reader's corrections first, so that a word they gave a form keeps it; then verbs whose particle stands apart.
  const corrected = withParticleVerbs(corrections ? applyCorrections(tokens, corrections, normalize) : tokens, locale, normalize);
  const skipped = skippedWordsIn(locale);
  if (!skipped || skipped.size === 0) return corrected;
  return corrected.map((token) => (token.isWord && !token.isName && skipped.has(wordKey(token, locale)) ? { ...token, isSkipped: true } : token));
}

/** A word with digits or underscores stuck to its start or end: the gap before, the word, the gap after. */
const GLUED = /^([\d_]*)(\p{L}.*?\p{L}|\p{L})([\d_]*)$/su;
/** Fewer letters than this after a number are its ending ("3rd", "1er", "2º"), not a word of their own. */
const MIN_UNGLUED = 3;

/** The word split from digits or underscores stuck to it (see GLUED); an ordinal stays whole. */
function unglued(segment: string): string[] {
  const match = GLUED.exec(segment);
  if (!match) return [];
  const [whole, lead = '', core = '', tail = ''] = match;
  const digits = /\d/u.test(lead + tail);
  if (digits && [...core].length < MIN_UNGLUED) return [whole, '', segment, ''];
  return [whole, lead, core, tail];
}

/** The words after the step that the language needs once its text is divided, where it needs one. */
function afterDividing(tokens: Token[], step: Answer<StepAfterDividing> | undefined): Token[] {
  switch (step) {
    case 'leave out the t of a-t-il':
      return withoutEuphonicT(tokens);
    case 'leave out printed readings':
      return withoutPrintedReadings(tokens);
    case 'join syllables':
      return joinVietnameseWords(tokens);
    case 'join compounds':
      return withThaiCompounds(tokens);
    default:
      return tokens;
  }
}

function splitWords(text: string, locale: string): Token[] {
  const language = primaryLanguage(locale);
  const analyser = analysers.get(language);
  const step = descriptionOf(language)?.words?.afterDividing;
  if (analyser) return step === 'leave out printed readings' ? withoutPrintedReadings(withMarkedWords(analyser.tokenize(text), text)) : analyser.tokenize(text);
  const elision = elisionFor(locale);
  const tokens: Token[] = [];
  for (const part of segmenterFor(locale, 'word').segment(text)) {
    const isWord = part.isWordLike === true && /\p{L}/u.test(part.segment);
    // A page number or italic markup stuck to a word ("111ombrello", "_amen_") is not part of it.
    const [, lead = '', core = part.segment, tail = ''] = isWord ? unglued(part.segment) : [];
    if (lead) tokens.push({ text: lead, isWord: false });
    const elided = isWord ? elision?.exec(core) : null;
    if (elided?.[1] && elided[2]) {
      tokens.push({ text: elided[1], isWord: false }, { text: elided[2], isWord: true });
    } else {
      tokens.push({ text: core, isWord });
    }
    if (tail) tokens.push({ text: tail, isWord: false });
  }
  const stepped = afterDividing(tokens, step);
  if (descriptionOf(language)?.words?.hyphenJoins === 'yes') return withHyphenatedWords(stepped);
  const whole = withListedHyphens(stepped, language);
  const proclitic = procliticFor(language);
  return proclitic ? withProclitics(whole, proclitic) : whole;
}

const proclitics = new Map<string, RegExp | null>();

/** The language's short words written with an apostrophe in front (Dutch 't), as the browser's splitter leaves them: t. */
function procliticFor(language: string): RegExp | null {
  let pattern = proclitics.get(language);
  if (pattern === undefined) {
    const words = listed(descriptionOf(language)?.words?.startWithApostrophe);
    pattern = words.length > 0 ? new RegExp(`^(?:${words.join('|')})$`, 'iu') : null;
    proclitics.set(language, pattern);
  }
  return pattern;
}
const APOSTROPHE = /['\u2019]$/u;
/** A gap that ends with an apostrophe after a space or an opening mark. */
const OPENING_APOSTROPHE = /[\s(\[«"“„‘—–-]['\u2019]$/u;

/** Whether the gap token at `index` ends with an apostrophe that starts a word: not one right after a word (zebra'). */
function opensWord(tokens: Token[], index: number): boolean {
  const gap = tokens[index];
  if (!gap || gap.isWord || !APOSTROPHE.test(gap.text)) return false;
  return OPENING_APOSTROPHE.test(gap.text) || (gap.text.length === 1 && tokens[index - 1]?.isWord !== true);
}

/** The tokens with each proclitic joined to the apostrophe in front of it, as one word ('t, 's). */
function withProclitics(tokens: Token[], proclitic: RegExp): Token[] {
  const out: Token[] = [];
  for (const token of tokens) {
    const before = out.at(-1);
    if (before && token.isWord && proclitic.test(token.text) && opensWord(out, out.length - 1)) {
      const gap = before.text.slice(0, -1);
      const apostrophe = before.text.slice(-1);
      if (gap) before.text = gap;
      else out.pop();
      out.push({ text: apostrophe + token.text, isWord: true });
    } else {
      out.push(token);
    }
  }
  return out;
}

const HYPHEN = /^[-\u2010\u2011]$/u;

/**
 * The French "t" put between a verb and its pronoun for the sound ("a-t-il", "va-t-on") is not a word: it becomes a
 * gap, so that it is not underlined, counted or looked up as the letter t.
 */
function withoutEuphonicT(tokens: Token[]): Token[] {
  return tokens.map((token, i) => {
    const between = HYPHEN.test(tokens[i - 1]?.text ?? '') && HYPHEN.test(tokens[i + 1]?.text ?? '');
    return token.isWord && between && token.text.toLowerCase() === 't' ? { text: token.text, isWord: false } : token;
  });
}

/**
 * The tokens with each run of words joined by single hyphens made one word, its pieces kept as its parts. The browser's
 * splitter cuts at the hyphen, so кто-то was the words кто and то, and Жила-была gave жила "sinew" (8 Dec): the
 * dictionary has most such words whole (кто-то, по-моему), and the panel shows the pieces' entries for one it lacks
 * (брата-птицу). A hyphen with a space or a line break beside it is no joiner.
 */
function withHyphenatedWords(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (!token.isWord) {
      out.push(token);
      continue;
    }
    const pieces = [token.text.toLowerCase()];
    let text = token.text;
    while (HYPHEN.test(tokens[i + 1]?.text ?? '') && tokens[i + 2]?.isWord) {
      text += tokens[i + 1]!.text + tokens[i + 2]!.text;
      pieces.push(tokens[i + 2]!.text.toLowerCase());
      i += 2;
    }
    out.push(pieces.length > 1 ? { text, isWord: true, parts: pieces } : token);
  }
  return out;
}

/** Kana only, with the long-vowel mark: how a reading is written. */
const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const HAS_HAN = /\p{Script=Han}/u;

/**
 * Japanese books from Project Gutenberg print a word's reading after it in brackets, where the original had ruby:
 * 鴉の糞（くそ）が. The reading is not a word of the text: its tokens become gaps, so that it is not underlined,
 * counted or saved (in 料（しろ）, the analyser read しろ as the verb する). Only kana right after a word with a
 * kanji, between an opening bracket and a closing one, counts as a reading.
 */
function withoutPrintedReadings(tokens: Token[]): Token[] {
  const out = [...tokens];
  for (let i = 1; i < out.length; i++) {
    const open = out[i]!;
    if (open.isWord || !/^[（(]$/u.test(open.text) || !out[i - 1]!.isWord || !HAS_HAN.test(out[i - 1]!.text)) continue;
    let close = i + 1;
    while (close < out.length && out[close]!.isWord && KANA_ONLY.test(out[close]!.text)) close++;
    if (close === i + 1 || close >= out.length || !/^[）)]/u.test(out[close]!.text)) continue;
    for (let j = i + 1; j < close; j++) out[j] = { text: out[j]!.text, isWord: false };
    i = close;
  }
  return out;
}

/** The keys (see wordKey) of a text's words, in order, with repeats. */
export function wordsOf(text: string, locale: string): string[] {
  return tokenize(text, locale)
    .filter((token) => token.isWord)
    .map((token) => wordKey(token, locale));
}

/** Trimmed, non-empty sentences. */
export function splitSentences(text: string, locale: string): string[] {
  return sentenceBounds(text, locale)
    .map(({ start, end }) => text.slice(start, end).trim())
    .filter(Boolean);
}

/** The titles of every language, as a book in one names people of others ("Mme de Staël"). */
const TITLES = [...new Set(OFFERED.flatMap(({ words }) => listed(words.titlesWithFullStop)))].join('|');
/**
 * A sentence's piece ends with an initial ("S. M.", "J. R. Jiménez") or a title before a name ("Mr. Dursley",
 * "Sra. López", "Dr. Watson"), not the sentence's end.
 */
const ENDS_WITH_INITIAL = new RegExp(`(?:^|[\\s(«"“‘])(?:\\p{Lu}|${TITLES})\\.\\s*$`, 'u');
/**
 * A piece that starts with a lowercase letter goes on the sentence before it, when that one ends with a full stop
 * (an abbreviation: "etc. y luego"). After "!" or "?" a lowercase word may start a new sentence ("¡Marta! vivía").
 */
const STARTS_LOWER = /^\s*\p{Ll}/u;
const ENDS_WITH_STOP = /\.\s*$/u;

/** One line break on its own, as books' sources break their lines inside a paragraph; a blank line is two. */
const LONE_LINE_BREAK = /(?<![\r\n])(?:\r\n|\r|\n)(?![\r\n])/g;

/**
 * The text with each lone line break as spaces, the same length so that places in it are places in the text: the
 * segmenter ends a sentence at every line break, which would cut a paragraph of a book into its source lines.
 */
const withLinesJoined = (text: string) => text.replace(LONE_LINE_BREAK, (lineBreak) => ' '.repeat(lineBreak.length));

/**
 * Where each sentence of the text starts and ends, as the browser's sentence
 * segmenter finds them, with its pieces put back together where it broke a
 * sentence at an initial ("Pero S. M. no dijo nada") or before a lowercase word after a full stop. Thai is cut
 * again at its spaces (atThaiSpaces).
 */
export function sentenceBounds(text: string, locale: string): { start: number; end: number }[] {
  const bounds: { start: number; end: number }[] = [];
  for (const part of segmenterFor(locale, 'sentence').segment(withLinesJoined(text))) {
    const start = part.index;
    const end = part.index + part.segment.length;
    const last = bounds.at(-1);
    if (last && (ENDS_WITH_INITIAL.test(text.slice(last.start, last.end)) || (STARTS_LOWER.test(part.segment) && ENDS_WITH_STOP.test(text.slice(last.start, last.end))))) last.end = end;
    else bounds.push({ start, end });
  }
  const whole = bounds.flatMap((bound) => (isListLike(text.slice(bound.start, bound.end)) ? atEntries(text, bound) : [bound]));
  return sentenceEndsWithSpace(locale) ? whole.flatMap((bound) => atThaiSpaces(text, bound)) : whole;
}

/**
 * List-like text, such as a book's glossary or index ("Dieu, God. différent,-e, different. difficile, hard."): its
 * entries each end with a full stop, but most start in lower case, so the segmenter (and the joining of pieces after
 * an abbreviation, above) takes a whole page of them as one sentence (R22, Ruth). It is told by its shape: at least
 * LIST_LEAST_ENTRIES entries of two words or more, each ending in a full stop or semicolon, at least half of those
 * after the first starting in lower case, and short (half of them at most LIST_ENTRY_WORDS words). A piece of one
 * word is an abbreviation ("p.", "ej."), not an entry, and a sentence of running text with an abbreviation or two in
 * it ("Vino a las 5 p. m. y se fue") has too few entries.
 */
const LIST_LEAST_ENTRIES = 6;
const LIST_ENTRY_WORDS = 5;
/** Where one entry of a list ends: a full stop or semicolon and a space. */
const ENTRY_END = /[.;]\s+/gu;

/** Whether the text is a run of short entries, as a glossary or an index is, and not running text. */
export function isListLike(text: string): boolean {
  const pieces = text.trim().split(ENTRY_END);
  // Most sentences have no full stop inside them: told at once, as every sentence of a book is asked about.
  if (pieces.length < LIST_LEAST_ENTRIES) return false;
  const entries = pieces.map((entry) => entry.split(/\s+/u).filter((word) => /\p{L}/u.test(word))).filter((words) => words.length >= 2);
  if (entries.length < LIST_LEAST_ENTRIES) return false;
  const later = entries.slice(1);
  if (later.filter((words) => /^\P{L}*\p{Ll}/u.test(words[0]!)).length * 2 < later.length) return false;
  const sizes = entries.map((words) => words.length).sort((a, b) => a - b);
  return sizes[Math.floor((sizes.length - 1) / 2)]! <= LIST_ENTRY_WORDS;
}

/** A list-like sentence cut into its entries, each ending after its full stop or semicolon and the space after it. */
function atEntries(text: string, { start, end }: { start: number; end: number }): { start: number; end: number }[] {
  const pieces: { start: number; end: number }[] = [];
  let from = start;
  for (const stop of text.slice(start, end).matchAll(ENTRY_END)) {
    const to = start + stop.index + stop[0].length;
    pieces.push({ start: from, end: to });
    from = to;
  }
  if (from < end) pieces.push({ start: from, end });
  return pieces;
}

/**
 * Thai ends a sentence with a space, not a full stop, so the browser's segmenter gives a whole paragraph as one
 * sentence. A space (or a run of them) between two Thai characters ends a sentence; the space stays with the
 * sentence before it, as the segmenter keeps a full stop's space. A space next to a number or a word in another
 * script ("ปี 2024 เขา") does not.
 */
const THAI_SENTENCE_GAP = /(?<=\p{Script=Thai})[ \t\u00a0]+(?=\p{Script=Thai})/gu;

function atThaiSpaces(text: string, { start, end }: { start: number; end: number }): { start: number; end: number }[] {
  const pieces: { start: number; end: number }[] = [];
  let from = start;
  for (const gap of text.slice(start, end).matchAll(THAI_SENTENCE_GAP)) {
    const to = start + gap.index + gap[0].length;
    pieces.push({ start: from, end: to });
    from = to;
  }
  pieces.push({ start: from, end });
  return pieces;
}
