/**
 * Words never practised come in the order the open book gives them (Ane, 10 Dec): the ones that come up most in it
 * first, ties in the order they are first met; before, they came in the order of the alphabet.
 */
import assert from 'node:assert/strict';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

// In the Spanish fixture: puerta 4 times; jardín and carta 3 (jardín met first); árbol and viento 2 (árbol first);
// agua and sopa once (agua first).
const SAVED = ['agua', 'árbol', 'carta', 'jardín', 'puerta', 'sopa', 'viento'];
const BY_BOOK = ['puerta', 'jardín', 'carta', 'árbol', 'viento', 'agua', 'sopa'];

/** Open the Spanish book and save SAVED at Learning, then wait for the book's words to be counted. */
async function saveTheWords(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of SAVED) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    assert.ok(rect, `"${word}" is in the chapter`);
    await page.click(rect.x, rect.y);
    // A tap opens the word's panel on a phone: its Learning button sets the level.
    await page.waitFor(() => window.__e2e.popup()?.querySelector('button'), { message: `"${word}" open` });
    await page.clickButton('Learning', { within: '.hl-popup', partial: true });
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
    await page.key('Escape');
  }
  // The book's words are counted a moment after it opens.
  await new Promise((resolve) => setTimeout(resolve, 2500));
  return page;
}

/** Start the words to practise today from Practice's start screen, answer each card, and return the words in the order they came. */
async function practiseInOrder(page) {
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  const order = [];
  for (let i = 0; i < 20 && order.length < SAVED.length; i++) {
    const word = await page.waitFor(
      () => (document.querySelector('.practice-card .hl-placeholder') ? null : (document.querySelector('.practice-card .practice-word')?.textContent ?? null)),
      { timeout: 15_000, message: 'a card with its word' },
    );
    if (i === 0) await shot(page, 'practice-new-order-first-card');
    if (!order.includes(word)) order.push(word);
    const kind = await page.waitFor(
      () => (document.querySelector('.practice-choice') ? 'choice' : document.querySelector('.practice-show') ? 'recall' : [...document.querySelectorAll('.practice button')].some((b) => b.textContent.trim() === 'Skip') ? 'skip' : null),
      { timeout: 15_000, message: 'the card ready' },
    );
    if (kind === 'skip') {
      // The canned dictionary has no definition for most of these words: the card is skipped.
      await page.clickButton('Skip', { within: '.practice' });
    } else if (kind === 'choice') {
      await page.key('1');
      await page.waitFor(() => document.querySelector('.practice-choice.right, .practice-choice.wrong'), { message: 'the pick shown' });
      await page.key('Enter');
    } else {
      await page.key(' ');
      await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
      await page.key('2');
    }
    await page.waitFor((w) => document.querySelector('.practice-end') || document.querySelector('.practice-card .practice-word')?.textContent !== w, { message: 'the next card' }, word);
    if (await page.evaluate(() => document.querySelector('.practice-end') !== null)) break;
  }
  console.log(`  new words in order: ${order.join(', ')}`);
  return order;
}

export async function newWordsComeMostFrequentFirst(ctx) {
  const page = await saveTheWords(ctx);
  await page.key('l').catch(() => {});
  await page.evaluate(() => {
    if (!document.querySelector('.practice-content')) document.querySelector('#btn-practice')?.click();
  });
  const order = await practiseInOrder(page);
  assert.deepEqual(order.slice(0, 5), BY_BOOK.slice(0, 5), 'the first session takes the most frequent first');
}

/**
 * From the start page, with no book open, the order still comes from the reader's books: the counts of each shelf book
 * are kept once its words are read (Ane, 10 Dec: "i hardly think these are the most frequent words?").
 */
export async function withNoBookOpenTheOrderStillComesFromTheReadersBooks(ctx) {
  const page = await saveTheWords(ctx);
  await page.key('h');
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
  await page.clickButton('Practice', { within: '.start-row', partial: true }).catch(() =>
    page.evaluate(() => [...document.querySelectorAll('.start-row')].find((b) => b.textContent.includes('Practice'))?.click()),
  );
  const order = await practiseInOrder(page);
  assert.deepEqual(order.slice(0, 5), BY_BOOK.slice(0, 5), 'the most frequent first, with no book open');
}
