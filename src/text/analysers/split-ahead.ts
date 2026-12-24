/**
 * A very long book split into words before the app opens it, in a page that holds nothing else (src/app/getting-ready.ts):
 * the language pack, the book's text and the part of the split under way. Neither the book's pages nor the saved words'
 * levels are in memory, and each part goes to the device (kept-splits.ts) as soon as it is split. The app then opens the
 * book from what was kept, without starting the pack.
 *
 * It keeps the same parts as PreparedAnalyser does, so a split begun in either goes on in the other.
 */
import type { BookInParts, KeptPart, KeptSplits } from './kept-splits';
import { BATCH, PART_TEXTS, type LoadShares, type PreparedOptions, type SleepingWorker } from './prepared';

/** A language pack for a visit that only splits a book: its worker, where its splits are kept, and how they become words. */
export interface BookSplitter<Piece> {
  worker: SleepingWorker<Piece>;
  kept: KeptSplits<Piece>;
  options: PreparedOptions<Piece>;
  shares: LoadShares;
}

/** Of what is left once the pack has started, the share that is the book; the rest is its dictionary forms. */
const BOOK_SHARE = 0.85;

/** Whether the pack has split this whole book before, its dictionary forms included. */
export async function isSplitWhole(kept: KeptSplits<unknown>, texts: readonly string[]): Promise<boolean> {
  const book = await kept.openInParts(texts);
  if (!book || book.count() === 0) return false;
  return (await book.read(book.count() - 1))?.forms === 'all';
}

/**
 * Split what is left of the book made of `texts`, then the dictionary forms of its words and `words` (saved words the
 * app will ask for as it opens). Resolves once everything is kept on the device and the pack has ended.
 */
export async function splitAhead<Piece>(splitter: BookSplitter<Piece>, texts: readonly string[], words: readonly string[], onProgress: (fraction: number) => void): Promise<void> {
  const { worker, kept, options, shares } = splitter;
  const book = await kept.openInParts(texts);
  if (!book) return;
  try {
    const already = await readBack(book, options);
    if (already.formsWhole) return;
    await worker.wake((fraction) => onProgress(fraction * shares.downloaded));
    const after = (from: number, to: number) => (fraction: number) => onProgress(shares.started + (from + fraction * (to - from)) * (1 - shares.started));
    if (!already.bookWhole) {
      await splitInParts(splitter, book, unsplit(texts, already.texts), after(0, BOOK_SHARE), { observe: true }, () => {
        options.book?.settle();
        return { book: options.book?.kept() };
      });
    }
    const forms = await dictionaryForms(book, options);
    const bookTexts = new Set(texts);
    await splitInParts(splitter, book, unsplit([...forms, ...words].filter((text) => !bookTexts.has(text)), already.texts), after(BOOK_SHARE, 1), { forms: true }, () => ({ forms: 'all' }));
    onProgress(1);
  } finally {
    worker.stop();
  }
}

/** What an earlier visit kept: which texts, and whether the book and its dictionary forms were finished. What its texts show of the book's names is counted again. */
async function readBack<Piece>(book: BookInParts<Piece>, options: PreparedOptions<Piece>): Promise<{ texts: Set<string>; bookWhole: boolean; formsWhole: boolean }> {
  const texts = new Set<string>();
  let bookWhole = false;
  let formsWhole = false;
  for (let i = 0; i < book.count(); i++) {
    const part = await book.read(i);
    if (!part) continue;
    part.texts.forEach((text) => texts.add(text));
    if (part.book !== undefined) options.book?.restore(part.book);
    if (part.forms === 'all') formsWhole = true;
    else if (!part.forms && !part.partial) bookWhole = true;
    else if (!part.forms) options.book?.observe(part.texts, part.pieces);
  }
  return { texts, bookWhole, formsWhole };
}

/** The texts with a letter that are not split yet, each once. */
function unsplit(texts: readonly string[], split: ReadonlySet<string>): string[] {
  return [...new Set(texts)].filter((text) => !split.has(text) && /\p{L}/u.test(text));
}

/** Split `todo`, keeping each part on the device as it is done and letting go of it; `last` adds to the last part. */
async function splitInParts<Piece>(
  { worker, options }: BookSplitter<Piece>,
  book: BookInParts<Piece>,
  todo: readonly string[],
  onProgress: (fraction: number) => void,
  kind: { observe?: boolean; forms?: true },
  last: () => Partial<KeptPart<Piece>>,
): Promise<void> {
  const forms = kind.forms && { forms: true as const };
  let part: KeptPart<Piece> = { texts: [], pieces: [] };
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH);
    const pieces = await worker.analyse(batch);
    if (kind.observe) options.book?.observe(batch, pieces);
    part.texts.push(...batch);
    part.pieces.push(...pieces);
    if (part.texts.length >= PART_TEXTS && i + BATCH < todo.length) {
      await book.add({ ...part, partial: true, ...forms });
      part = { texts: [], pieces: [] };
    }
    onProgress(Math.min(1, (i + BATCH) / todo.length));
  }
  await book.add({ ...part, ...forms, ...last() });
}

/** The dictionary forms of the book's words, read from its kept parts one at a time. */
async function dictionaryForms<Piece>(book: BookInParts<Piece>, options: PreparedOptions<Piece>): Promise<Set<string>> {
  const forms = new Set<string>();
  for (let i = 0; i < book.count(); i++) {
    const part = await book.read(i);
    if (!part || part.forms) continue;
    part.texts.forEach((text, j) => {
      for (const token of options.tokens(text, part.pieces[j] ?? [])) if (token.isWord && token.lemma) forms.add(token.lemma);
    });
  }
  return forms;
}
