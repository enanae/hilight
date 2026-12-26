/**
 * A very long book split into words before its pages are laid out (src/app/split-first.ts): each part goes to the
 * device (kept-splits.ts) as soon as it is split and is let go of, and the language pack ends once the last is kept.
 * The book is then opened from what was kept, without starting the pack, so that the pack and the book's pages are
 * never in memory together.
 *
 * It keeps the same parts as PreparedAnalyser does, so a split begun in either goes on in the other.
 */
import { packProgressed } from '../../big-workers';
import type { BookInParts, KeptPart, KeptSplits } from './kept-splits';
import { BATCH, PART_TEXTS, type LoadShares, type PreparedOptions, type SleepingWorker } from './prepared';

/** A language pack that only splits a book: its worker, where its splits are kept, and how they become words. */
export interface BookSplitter<Piece> {
  worker: SleepingWorker<Piece>;
  kept: KeptSplits<Piece>;
  options: PreparedOptions<Piece>;
  shares: LoadShares;
}

/** Of what is left once the pack has started, the share that is the book; then the saved words, then the book's dictionary forms. */
const BOOK_SHARE = 0.9;
const FORMS_FROM = 0.97;

/** Whether the pack has split this whole book before, its dictionary forms included. */
export async function isSplitWhole(kept: KeptSplits<unknown>, texts: readonly string[]): Promise<boolean> {
  const book = await kept.openInParts(texts);
  if (!book) return false;
  // From the last part: a few looked up since may follow the one that finished the book.
  for (let i = book.count() - 1; i >= 0; i--) {
    const part = await book.read(i);
    if (part?.forms === 'all') return true;
    if (part?.partial) return false;
  }
  return false;
}

/**
 * Split what is left of the book made of `texts`, then the dictionary forms of its words and `words` (saved words the
 * app will ask for as it opens). Resolves once everything is kept on the device, or once `stopped` says that the
 * reader left the book, with what was split by then kept; the pack has ended either way.
 */
export async function splitAhead<Piece>(splitter: BookSplitter<Piece>, texts: readonly string[], words: readonly string[], onProgress: (fraction: number) => void, stopped: () => boolean = () => false): Promise<void> {
  const { worker, kept, options, shares } = splitter;
  const book = await kept.openInParts(texts);
  if (!book) return;
  try {
    const already = await readBack(book, options);
    if (already.formsWhole || stopped()) return;
    await worker.wake((fraction) => onProgress(fraction * shares.downloaded));
    // The tab was out of sight on a phone, and meanwhile the reader opened the same book in another, which split it all.
    const splitElsewhere = () => isSplitWhole(kept, texts);
    const after = (from: number, to: number) => (fraction: number) => onProgress(shares.started + (from + fraction * (to - from)) * (1 - shares.started));
    if (!already.bookWhole) {
      const whole = await splitInParts(splitter, book, unsplit(texts, already.texts), after(0, BOOK_SHARE), stopped, splitElsewhere, { observe: true }, () => {
        options.book?.settle();
        return { book: options.book?.kept() };
      });
      if (!whole) return;
    }
    const splitAlready = new Set(texts);
    already.texts.forEach((text) => splitAlready.add(text));
    // The pack splits the saved words while the book's dictionary forms are looked for, so that neither waits.
    const savedWords = unsplit(words, splitAlready);
    const [forms, wordsSplit] = await Promise.all([
      dictionaryForms(book, options),
      savedWords.length === 0 || splitInParts(splitter, book, savedWords, after(BOOK_SHARE, FORMS_FROM), stopped, splitElsewhere, { forms: true }, () => ({})),
    ]);
    if (!wordsSplit) return;
    savedWords.forEach((text) => splitAlready.add(text));
    await splitInParts(splitter, book, unsplit([...forms], splitAlready), after(FORMS_FROM, 1), stopped, splitElsewhere, { forms: true }, () => ({ forms: 'all' }));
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
    else if (!part.forms) options.book?.observe(part.texts, part.texts.map((_, j) => part.piecesOf(j)));
  }
  return { texts, bookWhole, formsWhole };
}

/** The texts with a letter that are not split yet, each once. */
function unsplit(texts: readonly string[], split: ReadonlySet<string>): string[] {
  return [...new Set(texts)].filter((text) => !split.has(text) && /\p{L}/u.test(text));
}

/** Split `todo`, keeping each part on the device as it is done and letting go of it; `last` adds to the last part. False when `stopped` ended it before, or `splitElsewhere` says that nothing is left to do. */
async function splitInParts<Piece>(
  { worker, options }: BookSplitter<Piece>,
  book: BookInParts<Piece>,
  todo: readonly string[],
  onProgress: (fraction: number) => void,
  stopped: () => boolean,
  splitElsewhere: () => Promise<boolean>,
  kind: { observe?: boolean; forms?: true },
  last: () => Partial<KeptPart<Piece>>,
): Promise<boolean> {
  const forms = kind.forms && { forms: true as const };
  let part: KeptPart<Piece> = { texts: [], pieces: [] };
  const keepPart = async (more: Partial<KeptPart<Piece>>) => {
    await book.add({ ...part, ...forms, ...more });
    if (part.texts.length > 0) packProgressed();
    part = { texts: [], pieces: [] };
  };
  let { timesPutAway } = worker;
  for (let i = 0; i < todo.length; i += BATCH) {
    if (worker.timesPutAway !== timesPutAway) {
      ({ timesPutAway } = worker);
      if (await splitElsewhere()) return false;
    }
    if (stopped()) {
      if (part.texts.length > 0) await keepPart({ partial: true });
      return false;
    }
    const batch = todo.slice(i, i + BATCH);
    const pieces = await worker.analyse(batch);
    if (kind.observe) options.book?.observe(batch, pieces);
    part.texts.push(...batch);
    part.pieces.push(...pieces);
    if (part.texts.length >= PART_TEXTS && i + BATCH < todo.length) await keepPart({ partial: true });
    onProgress(Math.min(1, (i + BATCH) / todo.length));
  }
  await keepPart(last());
  return true;
}

/** The dictionary forms of the book's words, read from its kept parts one at a time. */
async function dictionaryForms<Piece>(book: BookInParts<Piece>, options: PreparedOptions<Piece>): Promise<Set<string>> {
  const forms = new Set<string>();
  // Not the parts of saved words kept meanwhile.
  const count = book.count();
  for (let i = 0; i < count; i++) {
    const part = await book.read(i);
    if (!part || part.forms) continue;
    part.texts.forEach((text, j) => {
      for (const token of options.tokens(text, part.piecesOf(j))) if (token.isWord && token.lemma) forms.add(token.lemma);
    });
  }
  return forms;
}
