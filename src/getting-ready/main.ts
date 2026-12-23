/**
 * getting-ready.html: splits the last book opened into words, with nothing of the app in memory but the language pack,
 * then opens the app, which shows the book (src/app/split-first.ts says when and why). A trial, not for release.
 */
import { convertedLanguages, markedWithoutPackSince } from '../app/marked-without-pack';
import { openEpub } from '../epub/epub';
import { percentOf } from '../percent';
import { readStored, removeStored, writeStored } from '../storage';
import { bookSplitterFor } from '../text/analysers/index';
import { splitAhead } from '../text/analysers/split-ahead';
import { setChineseScript } from '../text/chinese-script';
import { closeDatabases, getWords, loadBook } from '../vocab/db';

/** localStorage: how many times this page has started for the book, so that one it can never finish still opens. */
const STARTS_KEY = 'hilight-split-first-starts';
const MOST_STARTS = 8;

const APP = import.meta.env.BASE_URL;

/** The text of every block of the last book opened; the book itself is let go of. */
async function lastBookTexts(): Promise<string[]> {
  const saved = await loadBook();
  if (!saved) return [];
  const book = await openEpub(saved.file);
  const texts: string[] = [];
  for (let i = 0; i < book.sectionCount; i++) texts.push(...(await book.textBlocks(i).catch(() => [])));
  book.close();
  return texts;
}

/** The saved words the app will move to the pack's dictionary forms as it opens: all of them the first time. */
async function wordsToMove(language: string): Promise<string[]> {
  const moved = convertedLanguages().some((entry) => entry.split('-')[0] === language);
  if (moved && markedWithoutPackSince(language) === undefined) return [];
  return (await getWords(language)).map((row) => row.word);
}

function showProgress(fraction: number): void {
  const percent = percentOf(fraction);
  document.querySelector<HTMLProgressElement>('progress')!.value = percent;
  document.querySelector('#percent')!.textContent = `${percent}%`;
}

async function getReady(language: string): Promise<void> {
  const starts = Number(readStored(STARTS_KEY) ?? 0) + 1;
  if (starts > MOST_STARTS) return;
  writeStored(STARTS_KEY, String(starts));
  setChineseScript(readStored('hilight-chinese-variant') === 'cn' ? 'simplified' : 'traditional');
  const texts = await lastBookTexts();
  const words = await wordsToMove(language);
  await closeDatabases();
  const splitter = await bookSplitterFor(language, texts);
  if (splitter) await splitAhead(splitter, texts, words, showProgress);
}

const language = new URLSearchParams(location.search).get('language') ?? '';
getReady(language)
  .catch((error: unknown) => console.error('[hilight] could not split the book before opening it:', error))
  .finally(() => {
    removeStored(STARTS_KEY);
    location.replace(APP);
  });
