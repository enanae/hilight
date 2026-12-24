/**
 * A trial (23 Dec 2026, not for release): a very long Korean book that its language pack has not split into words yet is
 * split in a page of its own (getting-ready.html) before the app opens it. There the pack is in memory without the
 * book's pages and the saved words, and the app then opens the book without the pack. In the iPhone simulator, a book
 * of a million characters with 30,000 saved words needed about 390 to 420 MB at most, against 710 to 720 MB (footprint,
 * which iOS closes a page by), and took as long to open. Chinese gained nothing: its highest point comes as the app
 * reads the whole book, not as the pack splits it.
 */
import { analyserFor, bookSplitterFor, isAnalyserLoaded } from '../text/analysers/index';
import { isSplitWhole } from '../text/analysers/split-ahead';
import { readStored, writeStored } from '../storage';
import type { Book } from '../types';

/** From how many characters a book is split first: shorter ones are split within seconds and need less memory. */
const VERY_LONG = 300_000;
/** localStorage: the book sent to be split first, so that one that could not be is opened as any other the next time. */
export const SPLIT_FIRST_KEY = 'hilight-split-first';

/** Whether the book is to be split before it opens. `inUse`: the reader uses the language's pack. */
async function needsSplit(book: Book, id: string, language: string, inUse: boolean): Promise<boolean> {
  if (!inUse || analyserFor(language) === null || isAnalyserLoaded(language) || readStored(SPLIT_FIRST_KEY) === id) return false;
  const texts: string[] = [];
  for (let i = 0; i < book.sectionCount; i++) texts.push(...(await book.textBlocks(i).catch(() => [])));
  if (texts.reduce((sum, text) => sum + text.length, 0) < VERY_LONG) return false;
  const splitter = await bookSplitterFor(language);
  return splitter !== null && !(await isSplitWhole(splitter.kept, texts));
}

/**
 * When the book is to be split first, leave for the page that does it, which opens the app again when it is done, and
 * never resolve; resolve at once when there is no need. `keep` puts the book on the shelf, without which neither page
 * could open it.
 */
export async function splitVeryLongBookFirst(book: Book, id: string, language: string, inUse: boolean, keep: () => Promise<boolean>): Promise<void> {
  if (!(await needsSplit(book, id, language, inUse).catch(() => false)) || !(await keep())) return;
  writeStored(SPLIT_FIRST_KEY, id);
  location.replace(`${import.meta.env.BASE_URL}getting-ready.html?language=${encodeURIComponent(language)}`);
  await new Promise<never>(() => {});
}
