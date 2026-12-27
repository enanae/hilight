/**
 * A very long Korean book, opened for the first time, is split into words by its language pack before its pages are
 * laid out, under the same loading page (cover.ts). iOS closes a page that holds too much memory. In the iPhone
 * simulator, a book of a million characters with 30,000 saved words needed 540 to 720 MB with the pages and the pack in
 * memory together, and 400 to 560 MB this way (six runs of each; what was measured: docs/iphone-probe.md). What was
 * split is kept on the device as it goes, so a book closed meanwhile goes on from there when it is opened again. A
 * split that fails, or stops getting further, leaves the book to be opened as any other.
 *
 * Only Korean: Chinese gained nothing (its highest point comes as the app reads the whole book), and the smaller
 * Japanese pack needs far less.
 */
import { analyserFor, bookSplitterFor, isAnalyserLoaded, otherAnalyserHeld } from '../text/analysers/index';
import { isSplitWhole, splitAhead } from '../text/analysers/split-ahead';
import type { Book } from '../types';
import { vocabulary } from '../vocab/vocabulary';
import { analyserAnswer, isAnalyserStarting, isBookKeptWhole, KEPT_PACK_WAIT_MS, PACK_STANDSTILL_SECONDS, refreshAnalyserDownloaded, savedWordsToMove } from './analysers';
import { whileItMoves } from '../while-it-moves';
import { lightVisit } from './crash-guard';
import { inTime } from '../in-time';
import { analyserStates, type AnalyserState } from './state';

/** From how many characters a book is split first: shorter ones are split within seconds and need less memory. */
const VERY_LONG = 300_000;

/** A book being split before it is shown. */
export interface SplitFirst {
  /** Resolves once the book can be shown: split, or not to be split after all. Never rejects. */
  done: Promise<void>;
  /** The opening is over: the bar goes, unless the pack is being loaded for the book shown. */
  end(): void;
}

/** The split shown by the bar; one that a newer replaced leaves it alone. */
let shown: SplitFirst | null = null;

/** The texts of a very long book that its pack has not split yet, or null when there is no need to split it first. */
async function textsToSplit(book: Book, language: string): Promise<string[] | null> {
  // A pack loaded already, or another language's still in memory (the page is loaded again for it: reloadForAnalyser).
  if (analyserAnswer(language) !== 'yes' || lightVisit.peek() || isAnalyserLoaded(language) || otherAnalyserHeld(language) !== null) return null;
  // Split already, or storage that does not answer: the parts could not be kept there either.
  if ((await isBookKeptWhole(book, language)) !== false) return null;
  const splitter = await bookSplitterFor(language);
  if (!splitter) return null;
  const texts: string[] = [];
  for (let i = 0; i < book.sectionCount; i++) texts.push(...(await book.textBlocks(i).catch(() => [])));
  if (texts.reduce((sum, text) => sum + text.length, 0) < VERY_LONG) return null;
  return (await inTime(isSplitWhole(splitter.kept, texts), KEPT_PACK_WAIT_MS)) === false ? texts : null;
}

/** Start splitting the book when it is to be split first, else null. `stopped`: the reader has left the book. */
export async function beginSplitFirst(book: Book, language: string, stopped: () => boolean): Promise<SplitFirst | null> {
  if (analyserFor(language) === null) return null;
  const texts = await textsToSplit(book, language).catch(() => null);
  if (!texts || stopped()) return null;
  const setState = (state: AnalyserState) => {
    if (shown === mine && !isAnalyserStarting(language)) analyserStates.value = { ...analyserStates.value, [language]: state };
  };
  const mine: SplitFirst = {
    done: Promise.resolve(),
    end: () => {
      if (analyserStates.peek()[language]?.kind === 'loading') setState({ kind: 'off' });
    },
  };
  shown = mine;
  setState({ kind: 'loading', progress: 0 });
  let givenUp = false;
  mine.done = whileItMoves(PACK_STANDSTILL_SECONDS, (moved) => {
    const onProgress = (progress: number) => {
      moved();
      if (!givenUp) setState({ kind: 'loading', progress });
    };
    return split(texts, language, onProgress, () => givenUp || stopped());
  }).catch((error: unknown) => {
    givenUp = true;
    console.warn('[hilight] could not split the book before showing it:', error);
    setState({ kind: 'loading', progress: 0 });
  });
  return mine;
}

async function split(texts: readonly string[], language: string, onProgress: (fraction: number) => void, stopped: () => boolean): Promise<void> {
  await Promise.all([refreshAnalyserDownloaded(language), vocabulary.load(language)]);
  const splitter = await bookSplitterFor(language);
  if (splitter) await splitAhead(splitter, texts, savedWordsToMove(language).map(({ word }) => word), onProgress, stopped);
}
