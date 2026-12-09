/**
 * A book's language as an older version kept it (R22, ruth-1). A French reader of the 3 Dec 2026 version (627556b)
 * read a French book whose epub says "en", and told HiLight it is French: that version kept the choice in
 * hilight-book-languages and left the shelf entry with the "en" it was first kept in. After the update the start page
 * took the shelf entry's language: "I am learning English", no words in Vocabulary, on every reopen. The reader's
 * choice wins over the epub's tag and over the language the shelf entry was kept in.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { epub, paragraphs } from './fixtures/books.mjs';

export const knownDefects = {};

const TITLE = 'Contes de la maison';
const AUTHOR = 'Test E2E';
const KEY = `${TITLE}\n${AUTHOR}`;

/** French text, labelled English, as the reader's Gutenberg download was. */
function mislabelledFrench() {
  const text = [
    'La petite fille marchait dans la forêt avec sa mère. Elle portait un panier plein de pain et de fromage pour sa grand-mère.',
    'Il faisait froid et le vent soufflait sur la maison. Le feu brûlait dans la cheminée, et la princesse regardait par la fenêtre.',
    'Les trois ours revinrent à la maison. Le grand ours dit que quelqu’un avait mangé sa soupe, et le petit ours se mit à pleurer.',
  ];
  return epub({
    id: 'e2e-fr-mislabelled',
    title: TITLE,
    author: AUTHOR,
    lang: 'en',
    toc: [{ label: 'Premier conte', href: 'c1.xhtml' }, { label: 'Deuxième conte', href: 'c2.xhtml' }],
    sections: [
      { file: 'c1.xhtml', title: 'Premier conte', body: `<h2>Premier conte</h2>\n${paragraphs(text)}` },
      { file: 'c2.xhtml', title: 'Deuxième conte', body: `<h2>Deuxième conte</h2>\n${paragraphs([...text].reverse())}` },
    ],
  });
}

const WORDS = [['maison', 1], ['princesse', 2], ['feu', 3], ['forêt', 1]];

/**
 * On the privacy page (the same origin, without the app), leave storage as 627556b left the reader: the shelf entry
 * in "en", her choice of French under hilight-book-languages, hilight-lang "fr", her French words, and no
 * hilight-learning (that version did not have it).
 */
async function leaveAsTheOldVersionDid(page, ctx) {
  await page.goto(new URL('privacy/', ctx.appUrl).href);
  await page.evaluate(
    async (key, words) => {
      const open = (name) =>
        new Promise((resolve, reject) => {
          const request = indexedDB.open(name);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const done = (tx) => new Promise((resolve, reject) => ((tx.oncomplete = resolve), (tx.onerror = () => reject(tx.error))));
      const library = await open('hilight-library');
      const shelfTx = library.transaction('books', 'readwrite');
      const store = shelfTx.objectStore('books');
      store.get('shelf').onsuccess = (e) => {
        const shelf = e.target.result.map((b) => (b.id === key ? { ...b, language: 'en', sectionIndex: 1, scrollFraction: 0.2, progress: 0.3 } : b));
        store.put(shelf, 'shelf');
      };
      await done(shelfTx);
      library.close();
      const vocab = await open('hilight-vocab');
      const wordsTx = vocab.transaction('words', 'readwrite');
      for (const [word, level] of words) wordsTx.objectStore('words').put({ language: 'fr', word, level });
      await done(wordsTx);
      vocab.close();
      localStorage.setItem('hilight-lang', 'fr');
      localStorage.removeItem('hilight-learning');
      localStorage.setItem('hilight-learning-asked', 'yes');
      localStorage.setItem('hilight-book-languages', JSON.stringify([{ book: key, language: 'fr' }]));
      localStorage.setItem('hilight-book-positions', JSON.stringify([{ book: key, sectionIndex: 1, scrollFraction: 0.2 }]));
    },
    KEY,
    WORDS,
  );
}

const storedShelfLanguage = (page) =>
  page.evaluate(
    (key) =>
      new Promise((resolve) => {
        const request = indexedDB.open('hilight-library');
        request.onsuccess = () => {
          const get = request.result.transaction('books').objectStore('books').get('shelf');
          get.onsuccess = () => {
            resolve(get.result?.find((b) => b.id === key)?.language ?? null);
            request.result.close();
          };
        };
      }),
    KEY,
  );

async function startPageSaysFrench(page, when) {
  if (await page.evaluate(() => document.querySelector('#upload-area.hidden') !== null)) await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-language'), { message: `the start page (${when})` });
  await page.waitFor(() => document.querySelector('.start-language')?.textContent?.includes('French'), {
    timeout: 5000,
    message: `the start page says French ${when}, not "${await page.evaluate(() => document.querySelector('.start-language')?.textContent)}"`,
  });
  // Given time to follow the shelf, it stays French.
  await new Promise((done) => setTimeout(done, 800));
  const after = await page.evaluate(() => ({ text: document.querySelector('.start-language')?.textContent, lang: localStorage.getItem('hilight-lang'), learning: localStorage.getItem('hilight-learning') }));
  assert.ok(after.text?.includes('French'), `the start page still says French ${when} (${after.text})`);
  assert.equal(after.lang, 'fr', `the language in use is French ${when}`);
  assert.equal(after.learning, 'fr', `the language being learned is French ${when}`);
}

export async function aBookTheReaderToldAnOlderVersionIsFrenchOpensAsFrenchWithHerWords(ctx) {
  const path = join(ctx.tempDir(), 'contes.epub');
  writeFileSync(path, mislabelledFrench());
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(path);
  for (let i = 0; i < 50 && (await storedShelfLanguage(page)) === null; i++) await new Promise((done) => setTimeout(done, 100));
  assert.notEqual(await storedShelfLanguage(page), null, 'the book is on the shelf');
  await leaveAsTheOldVersionDid(page, ctx);

  // The update. The start page is about French, her words are there, and the book opens in French with them.
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-language') || window.__e2e.content(), { message: 'the start page or the book' });
  await startPageSaysFrench(page, 'after the update');
  assert.equal(await storedShelfLanguage(page), 'fr', 'the shelf entry is put right');
  await page.clickButton('Continue reading');
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.levelsOf('maison').length > 0 && window.__e2e.levelsOf('maison').every((l) => l === '1'), { message: '"maison" is Learning in the book' });
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-lang')), 'fr', 'the book opens in French');

  // Reopened with the book open, it is still French.
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.levelsOf('princesse').length > 0, { message: '"princesse" is marked in the book after a reopen' });
  await startPageSaysFrench(page, 'after a reopen');
}

/**
 * A reader who changes a book's language in the book: its shelf entry follows, so that the start page (which takes the
 * language of the book in progress from the shelf) is about the language chosen, not the one the book was kept in.
 */
export async function aLanguageChosenInTheBookIsKeptOnTheShelf(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  // Labelled English, its text Spanish: opened, and kept on the shelf, in Spanish.
  await page.openBook(ctx.books.messy);
  const key = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-book-languages') ?? '[]')[0]?.book ?? null);
  const shelfLanguage = (k) =>
    page.evaluate(
      (id) =>
        new Promise((resolve) => {
          const request = indexedDB.open('hilight-library');
          request.onsuccess = () => {
            const get = request.result.transaction('books').objectStore('books').get('shelf');
            get.onsuccess = () => {
              resolve((id ? get.result.find((b) => b.id === id) : get.result[0])?.language ?? null);
              request.result.close();
            };
          };
        }),
      k,
    );
  assert.equal(await shelfLanguage(key), 'es', 'kept in Spanish');
  const change = await page.waitFor(() => {
    const link = window.__e2e.root().querySelector('.hl-chapter-start-row')?.shadowRoot?.querySelector('.hl-assumed-change');
    return link ? window.__e2e.rect(link) : null;
  }, { message: 'Change, in the line about what was assumed' });
  await page.click(change.x, change.y);
  await page.waitFor(() => document.querySelector('#book-as-read.open'), { message: 'Book details' });
  await page.clickButton('English', { within: '#book-as-read' });
  await page.waitFor(() => document.querySelector('#book-as-read .joined-row button[aria-pressed="true"]')?.textContent === 'English', { message: 'read as English' });
  for (let i = 0; i < 20 && (await shelfLanguage(key)) !== 'en'; i++) await new Promise((done) => setTimeout(done, 100));
  assert.equal(await shelfLanguage(key), 'en', 'the shelf entry says English, as chosen');
}
