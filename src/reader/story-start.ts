/**
 * Where a Project Gutenberg book's own text starts. Gutenberg puts an English
 * notice before the book, and many books open with a title page, a list of
 * contents or a transcriber's note. A reader opening such a book for the
 * first time is taken to the first full sentence in the book's language
 * instead; the pages before it stay in the book.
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

/** The end of a sentence somewhere in a text. */
const SENTENCE_END = /[.!?…](?=$|[\s"'»”’)\]])|[。！？]/u;

/** Lines a list has at least, and the characters a line of a list has on average at most. */
const MIN_LIST_LINES = 4;
const MAX_LIST_LINE = 50;

/** Lowercase words a sentence in a cased script has at least, so that a title or an address is not taken for one. */
const MIN_WORDS = 5;
/** Characters a sentence in Chinese or Japanese has at least. */
const MIN_CHARACTERS = 10;

/** Sections a Gutenberg book has at most before the one with its notice. */
const SECTIONS_BEFORE_NOTICE = 3;

/** A place to open a book at: a section and how far into its text. */
export interface StoryStart {
  sectionIndex: number;
  textOffset: number;
}

/** Where the first full sentence of a Gutenberg book is, or null for a book that is not from Gutenberg or has none. */
export async function storyStart(book: Book, language: string): Promise<StoryStart | null> {
  const copy = document.implementation.createHTMLDocument('').createElement('div');
  let fromGutenberg = false;
  for (let sectionIndex = 0; sectionIndex < book.sectionCount; sectionIndex++) {
    copy.innerHTML = (await book.section(sectionIndex).catch(() => null))?.html ?? '';
    fromGutenberg ||= copy.querySelector('#pg-header') !== null;
    // Gutenberg's notice comes before the book's text, after at most a cover and a title page.
    if (!fromGutenberg) {
      if (sectionIndex >= SECTIONS_BEFORE_NOTICE) return null;
      continue;
    }
    const textOffset = firstFullSentence(copy, language);
    if (textOffset !== null) return { sectionIndex, textOffset };
  }
  return null;
}

/** How many characters of text under root come before the first full sentence in `language`, or null when there is none. */
export function firstFullSentence(root: Element, language: string): number | null {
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
    const start = sentenceStarts(run.text).find((at) => isFullSentence(sentenceAt(run.text, at), language));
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
  return (sentence.match(/(?<![\p{L}\p{M}])\p{Ll}[\p{Ll}\p{M}'’-]*(?![\p{L}\p{M}])/gu)?.length ?? 0) >= MIN_WORDS;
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
