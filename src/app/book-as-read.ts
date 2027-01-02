/**
 * What HiLight decided about a book the first time it opened: the language it reads it in, why, and where the story
 * starts. The slip says it, but only what differs from the file; its Change opens the sheet "This book, as HiLight read
 * it" (BookAsRead.tsx), where each decision is one tap to correct.
 */
import { signal } from '@preact/signals';
import type { FoundStart } from '../reader/story-start';
import { wholePages } from './contents';
import { formatCount } from './format';
import { pointsWithMouse } from './input-modality';
import type { LanguageSource } from './choose-book-language';
import { languageName } from './state';

export interface AsRead {
  /** The language the book is read in, and where that came from. */
  language: string;
  source: LanguageSource;
  /** The book's own language label, as given (a primary subtag such as "en"), or null when it has none. */
  tag: string | null;
  /** Where the story was found to start, or null when the book opens at its beginning. */
  start: FoundStart | null;
  /** For a text the reader pasted, which has no file and no label: the language they had chosen when they pasted it. */
  pastedWhileLearning?: string;
}

/** What was decided for the book open now, when it opened for the first time in this visit; else null. */
export const asRead = signal<AsRead | null>(null);

/**
 * The reader chose "Choose…" for where the story starts or ends: the next entry picked in Contents is the story's first
 * chapter, or the first one after it. Null when not choosing.
 */
export const choosingEdge = signal<'start' | 'end' | null>(null);

/** The language a label names, as the reader would say it ("English"), or null for none. */
export function labelName(tag: string | null): string | null {
  if (!tag || tag === 'und') return null;
  const known = languageName(tag);
  if (known !== tag) return known;
  // A label no language name is known for ("undefined", "xx") names none: it is never printed as it is.
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' }).of(tag);
    return name && name.toLowerCase() !== tag.toLowerCase() ? name : null;
  } catch {
    return null;
  }
}

/** The language was decided by HiLight, not taken from the book's label. */
export function languageAssumed(read: AsRead): boolean {
  // A pasted text is taken to be in the language being learned, so only another language is news.
  if (read.pastedWhileLearning !== undefined) return read.language !== read.pastedWhileLearning || read.source === 'unlike';
  return read.source !== 'remembered' && read.source !== 'tag';
}

/**
 * Why HiLight chose the language it did, in plain words about the file and the text
 * (Ane, 15 Dec: no object acts or speaks, never "the book said" or "the file says"; HiLight's own acts go without a subject, "Opened the book…").
 */
export function saidLanguage(read: AsRead): string {
  if (read.pastedWhileLearning !== undefined) return `The text ${read.source === 'unlike' ? 'does not look' : 'looks'} like ${languageName(read.language)}.`;
  const said = labelName(read.tag);
  if (read.source === 'current' || read.source === 'unlike') {
    return said
      ? `The file is marked as ${said}, a language HiLight cannot read yet, so HiLight used the language you have set.`
      : 'HiLight could not tell from the file which language the book is in, so it used the language you have set.';
  }
  return said ? `The file is marked as ${said}, but the text looks like ${languageName(read.language)}.` : 'HiLight could not tell from the file which language the book is in, so it guessed from the text.';
}

/**
 * "Skipped the 9 pages before it.", in the pages Contents counts
 * (`charsPerPage`, the reader's screen where measured): each section passed over at least one, as Contents gives each
 * entry.
 */
export function skippedPages(start: FoundStart, charsPerPage: number): string {
  const pages = start.skippedChars.reduce((sum, chars) => sum + wholePages(chars / charsPerPage), 0);
  return pages === 1 ? 'Skipped the page before it.' : `Skipped the ${formatCount(pages)} pages before it.`;
}

/** The slip's lines for a pasted text: why it is not in the language being learned, or why its words cannot be looked up. */
function pastedSlip({ language, source }: AsRead): { message: string; detail: string } {
  const name = languageName(language);
  if (source !== 'unlike') return { message: `The text was opened in ${name}, because it looks like ${name}.`, detail: '' };
  return { message: `This text does not look like ${name}, so you cannot look up the words in it.`, detail: `To choose the language of the text, ${pointsWithMouse() ? 'click' : 'tap'} Change.` };
}

/**
 * The slip's two lines for a book just opened, saying only what differs from the file: the language when HiLight
 * chose it, the place when it passed pages over. Null when nothing differs (no slip shows). bookWords: the words of
 * the book in the message (the chapter's name), which keep their own direction in it.
 */
export function assumedSlip(read: AsRead, charsPerPage: number): { message: string; detail: string; bookWords?: string } | null {
  const language = languageAssumed(read);
  if (!language && !read.start) return null;
  if (read.pastedWhileLearning !== undefined) return pastedSlip(read);
  const inLanguage = language ? ` in ${languageName(read.language)}` : '';
  const at = read.start ? (read.start.label ? ` at ${read.start.label}` : ' where the story starts') : '';
  const detail = [read.start && skippedPages(read.start, charsPerPage), language && saidLanguage(read)].filter(Boolean).join(' ');
  // A label that ends a sentence itself ("Jeg kan lide at læse!") takes no full stop after it.
  const end = /[.!?…。！？]$/.test(at) ? '' : '.';
  const message = `Opened the book${inLanguage}${at}${end}`;
  return read.start?.label ? { message, detail, bookWords: read.start.label } : { message, detail };
}
