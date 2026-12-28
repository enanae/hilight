/**
 * The dictionary's pages for every word of a starter book, in one small file (40 to 120 kB) fetched when the book opens
 * and kept on the device: its words have their definitions at once, also offline (Ane, 27 Dec 2026, of the first line of
 * the Ukrainian starter book: "very slow load"). The pages are those of the downloadable dictionary, so a reader sees the
 * definitions the starter books are checked with. Any other word is asked for as before.
 *
 * public/starters/definitions-<language>.txt.gz, built by tools/starters/build-definitions.mjs: a first line that says
 * what it was made from and its format (see offline-dictionary.ts), then the dictionary's lines. A line with a word alone
 * is a word the dictionary was asked for and does not have, so that nobody waits for an answer that is known.
 */
import { siteLists } from '../downloads/site-lists';
import { primaryLanguage } from '../text/word-key';
import { parsePart, sectionsFromLines } from './offline-dictionary';
import { nameOnWiktionary, type Section } from './wiktionary';

interface StarterPages {
  format: number;
  lines: ReadonlyMap<string, string[]>;
}

export function readStarterPages(text: string): StarterPages {
  const end = text.indexOf('\n');
  return { format: Number(/ format (\d+)/u.exec(text.slice(0, end))?.[1] ?? 1), lines: parsePart(text.slice(end + 1)) };
}

const files = siteLists((language) => `starters/definitions-${language}.txt.gz`, readStarterPages);
/** The files asked for in this session: a word looked up while its file is on its way waits for it. */
const opened = new Map<string, Promise<StarterPages | null>>();

/** Have the definitions of the language's starter book ready from now on. */
export function openStarterDefinitions(language: string): void {
  const code = primaryLanguage(language);
  const file = files.load(code);
  opened.set(code, file);
  // Asked for again with the next book: this one's words are looked up online.
  void file.then((pages) => pages === null && opened.get(code) === file && opened.delete(code));
}

/** The word's sections; an empty list when the dictionary has no page for it; null when the starter book does not ask for it. */
export async function starterSections(language: string, word: string): Promise<Section[] | null> {
  const code = primaryLanguage(language);
  const pages = await opened.get(code);
  const lines = pages && linesFor(pages, word, code);
  return pages && lines ? sectionsFromLines([...lines], nameOnWiktionary(code) ?? '', code, pages.format) : null;
}

/** Whether the open starter book's file answers for the word. */
export async function isInStarterBook(language: string, word: string): Promise<boolean> {
  const code = primaryLanguage(language);
  const pages = await opened.get(code);
  return pages ? linesFor(pages, word, code) !== undefined : false;
}

/** The word with its first letter the other way: Воск for воск, воск for Воск. */
export function withOtherCapital(word: string, language: string): string {
  const [first = '', ...rest] = word;
  const lower = first.toLocaleLowerCase(language);
  return (first === lower ? first.toLocaleUpperCase(language) : lower) + rest.join('');
}

/** The word's lines. The file has both spellings of a word, with a capital and without, wherever the dictionary does: one it lacks has no page. */
function linesFor({ lines }: StarterPages, word: string, language: string): readonly string[] | undefined {
  return lines.get(word) ?? (lines.has(withOtherCapital(word, language)) ? [] : undefined);
}

/** Use these pages for the language, for tests and tools; null for none. */
export function setStarterPages(language: string, text: string | null): void {
  if (text === null) opened.delete(language);
  else opened.set(language, Promise.resolve(readStarterPages(text)));
}
