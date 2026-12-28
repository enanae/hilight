/**
 * A reader who knows much of the open book. The bottom bar shows how much is known only from a share on (SHOWN_FROM_KNOWN
 * in src/app/top-strip.ts), so a test of it starts from here.
 */

/** Waits until the words of the open book are counted, about two seconds after it is opened for the first time. */
export const bookIsCounted = (page) => page.waitFor(countsAreKept, { timeout: 30_000, message: 'the words of the book counted' });

/**
 * Makes the most common words of the book on the shelf Known until they are `share` of its text, and opens it again.
 * `except`: words the test marks itself. `rareFirst`: begins with the words that come least often, for a small share. Page and app are read again, as after a visit in between.
 */
export async function knowMuchOfTheBook(page, { share = 0.5, except = [], rareFirst = false } = {}) {
  await bookIsCounted(page);
  await page.evaluate(markWordsKnown, share, except, rareFirst);
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
}

/** In the page: whether the book's word counts are on the device. */
async function countsAreKept() {
  const open = indexedDB.open('hilight-library');
  const db = await new Promise((done) => (open.onsuccess = () => done(open.result)));
  const keys = db.transaction('books').objectStore('books').getAllKeys();
  const found = await new Promise((done) => (keys.onsuccess = () => done(keys.result.some((key) => String(key).startsWith('words:')))));
  db.close();
  return found;
}

/** In the page: the commonest or the rarest words made Known. */
async function markWordsKnown(share, except, rareFirst) {
  const answer = (request) => new Promise((done, fail) => ((request.onsuccess = () => done(request.result)), (request.onerror = () => fail(request.error))));
  const library = await answer(indexedDB.open('hilight-library'));
  const books = library.transaction('books').objectStore('books');
  const key = (await answer(books.getAllKeys())).find((k) => String(k).startsWith('words:'));
  const { language, words } = await answer(books.get(key));
  library.close();
  const total = words.reduce((sum, [, count]) => sum + count, 0);
  const vocab = await answer(indexedDB.open('hilight-vocab'));
  const writing = vocab.transaction('words', 'readwrite');
  let known = 0;
  for (const [word, count] of [...words].sort((a, b) => (rareFirst ? a[1] - b[1] : b[1] - a[1]))) {
    if (known / total >= share) break;
    if (except.includes(word)) continue;
    writing.objectStore('words').put({ language, word, level: 2, createdAt: Date.now(), updatedAt: Date.now() });
    known += count;
  }
  await new Promise((done) => (writing.oncomplete = done));
  vocab.close();
}
