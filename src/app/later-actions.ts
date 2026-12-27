/**
 * The start page's doors into the reading app. The start page is drawn before the reader's code has arrived (main.tsx,
 * felt speed 9 Dec), so what it asks of that code goes through here: each call waits for the files that open books and
 * switch the language, which are fetched once, right after the start page shows, and are usually there long before the
 * first tap.
 */
import { expectShelfBook, opening } from './opening';
import type { KeptBook } from './shelf';
import { readingPartOnceHere, readingPartWhenItComes } from './reading-part-loader';

/**
 * One promise for every call: calls that wait on the same promise go on in the order they were made. Each call's own
 * import() resolved in no set order, and a book chosen while another was still being fetched could be opened first
 * and then lose to the one chosen before it (edge-files, 5 in 30 tries under load, 16 Dec 2026).
 */
let loading: Promise<LaterActions> | null = null;

/** What the start page asks of the reading app. */
type LaterActions = typeof import('./open-book') & Pick<typeof import('./book-language'), 'changeLanguage'>;

const fetchActions = async (): Promise<LaterActions> => {
  // actions.ts comes with them: it answers the reader's taps and hears of every change to the words.
  const [books, { changeLanguage: change }] = await Promise.all([import('./open-book'), import('./book-language'), import('./actions')]);
  return { ...books, changeLanguage: change };
};

/** A fetch that failed (a shaky connection) is tried again on the next call, not held as failed until a reload. */
const actions = () =>
  (loading ??= fetchActions().catch((error: unknown) => {
    loading = null;
    throw error;
  }));
/**
 * A book opens into the reading app: a fetch of it that failed is tried again now, and the book opens once it is
 * there (reading-part-loader.ts), its opening shown meanwhile. Otherwise "Start with this book" did nothing until a
 * reload. The actions come with the reading app (reading-part.tsx imports them), so they are asked for once it has
 * arrived: asked for alongside, a connection that dropped both failed the actions at once, and the book chosen was
 * dropped with "Part of HiLight could not load", though the reading app came a few seconds later.
 */
const bookActions = async () => {
  await readingPartWhenItComes();
  return actions();
};

/** The reader's choice of language (book-language.ts). */
export async function changeLanguage(code: string): Promise<void> {
  return (await actions()).changeLanguage(code);
}

/** Open a book kept on this device (open-book.ts). */
export async function openShelfBook(entry: KeptBook): Promise<void> {
  expectShelfBook(entry);
  const shown = opening.peek();
  try {
    return (await bookActions()).openShelfBook(entry);
  } catch (error) {
    // The code that opens books did not come: the start page is there again to press.
    if (opening.peek() === shown) opening.value = null;
    throw error;
  }
}

/** Open the first of the files chosen or dropped (open-book.ts). */
export async function openBookFiles(files: ArrayLike<File>): Promise<void> {
  (await bookActions()).openBookFiles(files);
}

/** Open a file, with the book's language when the app knows it (open-book.ts). */
export async function openBookFile(...args: Parameters<Awaited<ReturnType<typeof actions>>['openBookFile']>): Promise<void> {
  return (await bookActions()).openBookFile(...args);
}

/** Fetch the word lists of a language a book is about to open in (open-book.ts), while the book itself is still on its way. */
export function fetchWordLists(language: string): void {
  // The book asks for them again as it opens, and does without them when they cannot be had.
  void readingPartOnceHere()
    .then(actions)
    .then((books) => books.loadWordLists(language))
    .catch(() => false);
}
