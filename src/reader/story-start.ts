/**
 * Where a book's own text starts (stories S2 and O2). Gutenberg puts an English notice before the book, and many
 * books open with a title page, a copyright page, a list of contents or a dedication. A reader opening such a book
 * for the first time is taken past them instead: in a Gutenberg book to the first full sentence in the book's
 * language, in any other to the first section of real text, at its chapter heading. The pages before stay in the book.
 */
import type { Book } from '../types';
import { blockOf, NOT_TEXT, textRuns, type TextRun } from '../text/blocks';
import { textOffsetOf } from './text-place';

/** Notes added by whoever transcribed the book, in the transcriber's language. */
const TRANSCRIBER_NOTES = ['tnote', 'trnote', 'tnbox', 'transcri'].map((name) => `[class*="${name}" i], [id*="${name}" i]`).join(', ');

const SKIPPED = `${NOT_TEXT}, ${TRANSCRIBER_NOTES}`;

/** Common English words that are not words of the other languages HiLight reads. */
const ENGLISH = new Set([
  'the', 'and', 'with', 'which', 'this', 'that', 'these', 'those', 'you', 'your', 'from', 'have', 'has', 'were',
  'been', 'would', 'should', 'must', 'they', 'their', 'its', 'are', 'what', 'when', 'where', 'there', 'it', 'by',
]);
/** The share of a sentence's words that are English ones above, from which it is taken for English. */
const ENGLISH_SHARE = 0.08;

/** The end of a sentence somewhere in a text: also the Arabic question mark and the Devanagari full stop (danda). */
const SENTENCE_END = /[.!?…؟](?=$|[\s"'»”’)\]])|[。！？।]/u;

/** Lines a list has at least, and the characters a line of a list has on average at most. */
const MIN_LIST_LINES = 4;
const MAX_LIST_LINE = 50;

/** Lowercase words a sentence in a cased script has at least, so that a title or an address is not taken for one. */
const MIN_WORDS = 5;
/** Characters a sentence in Chinese or Japanese has at least. */
const MIN_CHARACTERS = 10;

/** Sections a Gutenberg book has at most before the one with its notice. */
const SECTIONS_BEFORE_NOTICE = 3;

/** Sections a book that is not from Gutenberg has at most before its own text. */
const MAX_FRONT_SECTIONS = 12;

/** What a copyright page or a dedication says, in the languages HiLight reads. */
const FRONT_MARKS =
  /©|\bcopyright\b|\bisbn\b|all rights reserved|derechos reservados|droits réservés|rechte vorbehalten|diritti riservati|direitos reservados|dedicated to|dedicad[oa]|dédié|gewidmet|opgedragen|tillägnad|tilegnet/iu;
/** Characters a copyright page or a dedication has at most: a longer section with those words in it is text. */
const FRONT_MAX_CHARS = 3000;
/** Characters the front matter before a section's first sentence has at most when it is not worth passing over. */
const SHORT_LEAD = 300;

/** A heading that names a chapter or a part: a word for it, a number or a Roman numeral, or 第…章. */
const CHAPTER_HEADING =
  /^(chapter|capítulo|capitulo|chapitre|kapitel|capitolo|hoofdstuk|kapittel|luku|rozdział|bölüm|chương|part|parte|partie|teil|book|libro|livre|buch|[ivxlc]+\b|\d+\b)|^第.{1,6}[章回節节]/iu;

const HEADINGS = 'h1, h2, h3, h4, h5, h6';
/** Characters a heading has at most to name the place a book opens at: a longer one is a title with its author. */
const MAX_LABEL = 40;

/** A place to open a book at: a section and how far into its text. */
export interface StoryStart {
  sectionIndex: number;
  textOffset: number;
  /** The text before the place as a share of the section's text (0..1): what how far the reader is counts from (story RK3). */
  share: number;
}

/**
 * A story start as found, with what is said about it: the heading it is under, and the text passed over before it, in
 * characters, a section at a time (the text before the start in its own section last), for saying it in pages.
 */
export interface FoundStart extends StoryStart {
  label: string | null;
  skippedChars: number[];
}

/** Where a book's own text starts, or null for a book that starts at its beginning. */
export async function storyStart(book: Book, language: string): Promise<StoryStart | null> {
  const found = await findStoryStart(book, language);
  return found && { sectionIndex: found.sectionIndex, textOffset: found.textOffset, share: found.share };
}

/** Where a book's own text starts, with the heading it is under and the pages passed over, or null (see storyStart). */
export async function findStoryStart(book: Pick<Book, 'sectionCount' | 'section' | 'title'>, language: string): Promise<FoundStart | null> {
  const copy = document.implementation.createHTMLDocument('').createElement('div');
  let fromGutenberg = false;
  const passed: number[] = [];
  const found = (sectionIndex: number, textOffset: number): FoundStart => ({
    sectionIndex,
    textOffset,
    share: textOffset / Math.max(1, copy.textContent?.length ?? 0),
    label: headingAt(copy, textOffset, book.title),
    skippedChars: [...passed, textOffset].filter((n, i) => i < passed.length || n > 0),
  });
  for (let sectionIndex = 0; sectionIndex < book.sectionCount; sectionIndex++) {
    copy.innerHTML = (await book.section(sectionIndex).catch(() => null))?.html ?? '';
    fromGutenberg ||= copy.querySelector('#pg-header') !== null;
    if (fromGutenberg) {
      const textOffset = firstFullSentence(copy, language);
      if (textOffset !== null) return found(sectionIndex, textOffset);
    } else if (sectionIndex >= Math.max(MAX_FRONT_SECTIONS, SECTIONS_BEFORE_NOTICE)) {
      return null;
    } else if (!isFrontMatter(copy, language)) {
      const textOffset = startWithin(copy, language);
      return sectionIndex === 0 && textOffset === 0 ? null : found(sectionIndex, textOffset);
    }
    passed.push(copy.textContent?.replace(/\s+/gu, ' ').trim().length ?? 0);
  }
  return null;
}

/** A section before a book's own text: a list of contents, a page with no sentence (a title page), a short copyright page or dedication. */
function isFrontMatter(root: Element, language: string): boolean {
  if (root.querySelector('nav, [role="doc-toc"]') || /\btoc\b/u.test([...root.querySelectorAll('[epub\\:type]')].map((e) => e.getAttribute('epub:type')).join(' '))) return true;
  if (!hasSentence(root)) return true;
  // A copyright page or a dedication, with no text of the book after it.
  const marks = pastFrontMarks(root);
  return marks > 0 && (root.textContent?.length ?? 0) < FRONT_MAX_CHARS && firstFullSentence(root, language, marks) === null;
}

/** Where the last copyright notice or dedication in a section's first characters ends, or 0 when there is none. */
function pastFrontMarks(root: Element): number {
  const lead = (root.textContent ?? '').slice(0, FRONT_MAX_CHARS);
  const marks = [...lead.matchAll(new RegExp(FRONT_MARKS, 'giu'))].at(-1);
  if (!marks) return 0;
  // To the end of the sentence the mark is in; the next block's text may follow with no space between.
  const end = /[.!?…](?=$|[\s"'»”’)\]]|\p{Lu})/u.exec(lead.slice(marks.index));
  return marks.index + (end ? end.index + end[0].length : marks[0].length);
}

/** Lowercase words, or Chinese and Japanese characters, a short sentence has at least (a story for children has many). */
const MIN_SHORT_WORDS = 3;
const MIN_SHORT_CHARACTERS = 4;
/** Thai marks no sentence ends: a line of this many letters outside a heading is taken for one, and a title or a name is shorter. */
const MIN_THAI_LETTERS = 25;

/** Whether any sentence is under root, however short ("Jeg liker å lese."), as a title page has none. */
function hasSentence(root: Element): boolean {
  if (textRuns(root, `${SKIPPED}, ${HEADINGS}`).some((run) => (run.text.match(/\p{Script=Thai}/gu)?.length ?? 0) >= MIN_THAI_LETTERS)) return true;
  return textRuns(root, SKIPPED).some((run) =>
    sentenceStarts(run.text).some((at) => {
      const sentence = sentenceAt(run.text, at);
      if (!SENTENCE_END.test(sentence)) return false;
      const characters = sentence.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0;
      return characters >= MIN_SHORT_CHARACTERS || lowercaseWords(sentence) >= MIN_SHORT_WORDS;
    }),
  );
}

/** Words in lowercase, or in Arabic or Devanagari, which have no capitals: a name or a title in capitals is not counted. */
function lowercaseWords(sentence: string): number {
  return sentence.match(/(?<![\p{L}\p{M}])(?:\p{Ll}[\p{Ll}\p{M}'’-]*|(?=[\p{Script=Arabic}\p{Script=Devanagari}])\p{Lo}[\p{Lo}\p{M}]*)(?![\p{L}\p{M}])/gu)?.length ?? 0;
}

/** Where a section of real text starts: at its beginning, unless front matter comes first, then at the heading over its first sentence. */
function startWithin(root: Element, language: string): number {
  const marks = pastFrontMarks(root);
  const sentence = firstFullSentence(root, language, marks) ?? marks;
  if (marks === 0 && (root.textContent ?? '').slice(0, sentence).replace(/\s+/gu, '').length < SHORT_LEAD) return 0;
  // The chapter's heading stays on the page.
  const heading = headingsOf(root, sentence).filter((h) => h.offset >= marks).at(-1);
  return heading?.offset ?? sentence;
}

/** The headings under root that start at or before `until` characters of its text, with the characters before each. */
function headingsOf(root: Element, until: number): { offset: number; text: string }[] {
  const headings: { offset: number; text: string }[] = [];
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let offset = 0;
  for (let node = walker.nextNode(); node && offset <= until; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) offset += (node as Text).data.length;
    else if ((node as Element).matches(HEADINGS)) headings.push({ offset, text: node.textContent?.replace(/\s+/gu, ' ').trim() ?? '' });
  }
  return headings.filter((h) => h.offset <= until);
}

/**
 * The name of the place a book opens at, as the reader would say it ("Capítulo I"): the last heading at or before
 * it, or else one right after it, in sentence case when printed in capitals. Null when there is none, or it is only
 * the book's title.
 */
function headingAt(root: Element, offset: number, title: string): string | null {
  const headings = headingsOf(root, offset + SHORT_LEAD).filter((h) => h.text);
  const near = headings.filter((h) => h.offset <= offset).at(-1) ?? headings.find((h) => h.offset - offset < SHORT_LEAD);
  // Without a footnote's mark ("Les trois ours. [1]") and the full stop after it.
  const text = near?.text.replace(/\s*[[(]\d+[\])]$/u, '').replace(/[.:]$/u, '') ?? '';
  if (!near || !text || text.length > MAX_LABEL || text.toLowerCase() === title.trim().toLowerCase()) return null;
  return CHAPTER_HEADING.test(text) || near.offset >= offset - SHORT_LEAD ? sentenceCase(text) : null;
}

/** "CAPÍTULO I" as "Capítulo I": a heading printed in capitals, each word in lowercase after its first letter, Roman numerals kept. */
function sentenceCase(text: string): string {
  if (/\p{Ll}/u.test(text) || !/\p{Lu}.*\p{Lu}/u.test(text)) return text;
  return text
    .split(' ')
    .map((word, i) => (/^[IVXLC]+\.?$/u.test(word) ? word : i === 0 ? word.charAt(0) + word.slice(1).toLowerCase() : word.toLowerCase()))
    .join(' ');
}

/** How many characters of text under root come before the first full sentence in `language` (at or past `after`), or null when there is none. */
export function firstFullSentence(root: Element, language: string, after = 0): number | null {
  // A sentence in the book's language quoted in an English note is not where the book starts.
  const english = (run: TextRun) => language !== 'en' && isEnglish(run.text);
  const lettered = textRuns(root, SKIPPED).filter((run) => /\p{L}/u.test(run.text));
  const followedByEnglish = (run: TextRun) => {
    const next = lettered[lettered.indexOf(run) + 1];
    return next !== undefined && english(next);
  };
  const runs = lettered.filter((run) => !isList(run, root) && !english(run));
  for (const [index, run] of runs.entries()) {
    if (followedByEnglish(run)) continue;
    const start = sentenceStarts(run.text).find((at) => isFullSentence(sentenceAt(run.text, at), language) && (after === 0 || offsetIn(root, run, at) >= after));
    if (start === undefined) continue;
    // A book made from plain text has each line as a paragraph: a sentence that starts a line may start on an earlier one.
    let first = index;
    if (start === 0) while (first > 0 && /^\p{Ll}/u.test(runs[first]!.text.trim()) && !SENTENCE_END.test(runs[first - 1]!.text.trim())) first--;
    return first < index ? offsetIn(root, runs[first]!, 0) : offsetIn(root, run, start);
  }
  return null;
}

/** Where each sentence of a block's text starts, at its first letter or opening mark. */
function sentenceStarts(text: string): number[] {
  const starts = [0];
  for (const end of text.matchAll(new RegExp(SENTENCE_END, 'gu'))) starts.push(end.index + end[0].length);
  return starts.map((at) => at + (text.slice(at).match(/^\s*/u)?.[0].length ?? 0)).filter((at, i, all) => at < text.length && all.indexOf(at) === i);
}

/** The sentence of text that starts at `at`. */
function sentenceAt(text: string, at: number): string {
  const end = new RegExp(SENTENCE_END, 'u').exec(text.slice(at));
  return end ? text.slice(at, at + end.index + end[0].length) : text.slice(at);
}

/** Characters of text under root before the character at `at` in run's text. */
function offsetIn(root: Element, run: TextRun, at: number): number {
  let k = 0;
  while (k + 1 < run.offsets.length && run.offsets[k + 1]! <= at) k++;
  const node = run.nodes[k]!;
  return textOffsetOf(root, node) + Math.min(at - run.offsets[k]!, node.data.length);
}

function isFullSentence(sentence: string, language: string): boolean {
  if (!SENTENCE_END.test(sentence)) return false;
  if (language !== 'en' && isEnglish(sentence)) return false;
  const characters = sentence.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0;
  if (characters >= MIN_CHARACTERS) return true;
  return lowercaseWords(sentence) >= MIN_WORDS;
}

/** A block of short lines broken by hand: a list of contents, an imprint, a dedication set as lines. */
function isList(run: TextRun, root: Element): boolean {
  const parent = run.nodes[0]!.parentElement;
  if (!parent) return false;
  const lines = linesOf(blockOf(parent, root));
  return lines.length >= MIN_LIST_LINES && lines.join('').length / lines.length < MAX_LIST_LINE;
}

/** The lines of text a block is broken into by <br>, empty ones left out. */
function linesOf(block: Element): string[] {
  const lines = [''];
  const walker = block.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) lines[lines.length - 1] += (node as Text).data;
    else if ((node as Element).localName === 'br') lines.push('');
  }
  return lines.map((line) => line.trim()).filter(Boolean);
}

function isEnglish(text: string): boolean {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const english = words.filter((word) => ENGLISH.has(word)).length;
  return english >= 2 && english / words.length >= ENGLISH_SHARE;
}
