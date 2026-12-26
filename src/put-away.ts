/**
 * Saves under way when Safari puts the page away. When the reader leaves HiLight for another page in the same tab,
 * Safari keeps the page as it is, frozen, for a quick Back, and with it any database transaction that has not ended.
 * That transaction keeps its place in line: HiLight opened anew in the same tab waited for a page that would never go
 * on, and its book stayed on "Opening the book" (iPhone simulator, 26 Dec 2026, in 2.4.0 too).
 *
 * So as the page is put away, nothing of the shelf (vocab/db.ts, changeBooks) is left that needs the page to end:
 * - A read gets no further question, and ends once it is answered.
 * - A save, which reads before it writes, is ended with nothing written, and is made again when the page is shown again
 *   (againWhenShown). It is told when it was first made, to leave alone what was changed since.
 *
 * Only the shelf's saves are ended. A level, a note or a practice record made again later could replace a newer one,
 * given in the page opened anew.
 *
 * Other browsers drop a page that holds up another one, so nothing is ended there.
 */

/** Browsers made on Safari's engine: every browser on an iPhone, and Safari on a Mac. */
const isSafarisEngine = (): boolean => /AppleWebKit\//.test(navigator.userAgent) && !/Chrom(e|ium)\//.test(navigator.userAgent);

/** The transactions of this page that have not ended. */
const unfinished = new Set<IDBTransaction>();
let timesPutAway = 0;
/** Resolves once the page is shown again; null while it is shown. */
let shownAgain: Promise<void> | null = null;

/** Whether the page is put away, or being so. */
export const isPutAway = (): boolean => shownAgain !== null;

function endWithoutThePage(transaction: IDBTransaction): void {
  try {
    if (transaction.mode === 'readonly') transaction.commit?.();
    else transaction.abort();
  } catch {
    // Handed over whole already: it ends without the page.
  }
}

/** Follow this database's transactions, so that none is left unfinished when the page is put away. */
export function endWhenPutAway(db: IDBDatabase): void {
  db.transaction = (...given: Parameters<IDBDatabase['transaction']>) => {
    const transaction = IDBDatabase.prototype.transaction.apply(db, given);
    unfinished.add(transaction);
    for (const end of ['complete', 'abort']) transaction.addEventListener(end, () => unfinished.delete(transaction), { once: true });
    // Begun as the page is left: a save whose requests are all made is handed over whole by the end of this turn.
    if (isPutAway()) queueMicrotask(() => endWithoutThePage(transaction));
    return transaction;
  };
}

/**
 * Make a save that reads before it writes, and make it again if the page was put away meanwhile and is shown again:
 * then with the time it was first made.
 */
export async function againWhenShown<T>(save: (firstMadeAt: number | null) => Promise<T>): Promise<T> {
  const start = Date.now();
  for (let again = false; ; again = true) {
    const before = timesPutAway;
    try {
      return await save(again ? start : null);
    } catch (error) {
      if (!isPutAway() && timesPutAway === before) throw error;
      await shownAgain;
    }
  }
}

function putAway(): void {
  timesPutAway++;
  shownAgain = new Promise((resolve) => {
    const shown = () => {
      shownAgain = null;
      resolve();
    };
    window.addEventListener('pageshow', shown, { once: true });
  });
  for (const transaction of [...unfinished]) endWithoutThePage(transaction);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', (event) => {
    if (event.persisted && isSafarisEngine() && !isPutAway()) putAway();
  });
}
