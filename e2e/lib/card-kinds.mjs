/**
 * Every kind of card a word or a phrase opens while reading, and how a reader gets to it, in the book `cardKinds`
 * (fixtures/books.mjs). card-rules.e2e.mjs holds the same rules for each of them, so a new kind of card belongs here.
 */
import { pointsAlong } from './points.mjs';

const LAPTOP = { width: 1280, height: 800, mobile: false };

export async function openCardKinds(ctx, device) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true, ...(device === 'laptop' ? LAPTOP : {}) });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    // Next goes to every word, so that a step's end does not depend on the levels given on the way.
    localStorage.setItem('hilight-word-mode-all-words', 'on');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.cardKinds);
  await page.waitForBook();
  return page;
}

/** The word brought to the middle of the page, as a reader has it who is reading there. */
async function inTheMiddle(page, word) {
  await page.evaluate((word) => {
    const span = window.__e2e.words(word)[0];
    const scroller = window.__e2e.scroller();
    const box = span.getBoundingClientRect();
    scroller.scrollBy({ top: box.top - scroller.clientHeight * 0.4, behavior: 'instant' });
  }, word);
  await page.settled();
  return page.wordRect(word);
}

const shows = (page, text) => page.waitFor((text) => window.__e2e.popup()?.textContent.includes(text), { message: `the card shows "${text}"`, timeout: 10_000 }, text);

async function openWord(page, word, text) {
  const at = await inTheMiddle(page, word);
  if (page.mobile) await page.click(at.x, at.y);
  else await page.longPress(at.x, at.y);
  await shows(page, text ?? word);
}

async function dragPhrase(page, from, to, text) {
  await inTheMiddle(page, from);
  const [a, b] = [await page.wordRect(from), await page.wordRect(to)];
  if (page.mobile) {
    await page.holdFinger(a);
    await page.moveFinger(pointsAlong(a, b).slice(1));
    await page.touch('touchEnd', []);
  } else await page.dragMouse(pointsAlong(a, b));
  await shows(page, text);
}

/** Press the card's own button for the bigger thing the word is part of. */
async function pressWhole(page) {
  await page.waitFor(() => window.__e2e.popup()?.querySelector('button.pattern-card'), { message: 'the card for the whole phrase', timeout: 10_000 });
  await page.settled();
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('button.pattern-card')));
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase:'), { message: 'the whole phrase open' });
}

/** Its word's card first, which shows the pattern once the word's forms have arrived: until then no pattern is found. */
async function openInPattern(page) {
  await openWord(page, 'vuelto', 'volver a');
  await page.key('Escape');
  await page.settled();
  await dragPhrase(page, 'vuelto', 'perder', 'he vuelto a perder');
}

/** A phrase given a level, closed, and opened again. */
async function openSaved(page) {
  await dragPhrase(page, 'agua', 'fresca', 'agua fresca');
  const saved = () => window.__e2e.popup()?.querySelector('[role="group"] [aria-pressed="true"]') !== null;
  if (await page.evaluate(saved)) return;
  await page.key('2');
  await page.waitFor(saved, { message: 'the phrase saved' });
  await page.key('Escape');
  await page.settled();
  await dragPhrase(page, 'agua', 'fresca', 'agua fresca');
}

/** `what`: whether the card is a word's or a phrase's. `words`: the first and the last word it is about. */
export const CARD_KINDS = [
  { id: 'word', name: 'A word', what: 'word', words: ['hablaba', 'hablaba'], open: (page) => openWord(page, 'hablaba', 'speak') },
  { id: 'no-definition', name: 'A word with no definition', what: 'word', words: ['sombrero', 'sombrero'], open: (page) => openWord(page, 'sombrero', 'No definition') },
  { id: 'expression-word', name: 'A word in a fixed expression', what: 'word', words: ['través', 'través'], open: (page) => openWord(page, 'través', 'a través de') },
  { id: 'pattern-word', name: 'A word in a grammar pattern', what: 'word', words: ['tratando', 'tratando'], open: (page) => openWord(page, 'tratando', 'tratar de') },
  { id: 'name', name: 'A name of several words', what: 'word', words: ['Rubeus', 'Rubeus'], open: (page) => openWord(page, 'Rubeus', 'Rubeus') },
  { id: 'phrase', name: 'A phrase picked by hand', what: 'phrase', words: ['mesa', 'grande'], open: (page) => dragPhrase(page, 'mesa', 'grande', 'mesa grande') },
  { id: 'phrase-in-pattern', name: 'A phrase picked inside a grammar pattern', what: 'phrase', words: ['he', 'perder'], open: openInPattern },
  { id: 'expression', name: 'A fixed expression, whole', what: 'phrase', words: ['a', 'del'], open: async (page) => { await openWord(page, 'través', 'a través de'); await pressWhole(page); } },
  { id: 'pattern', name: 'A grammar pattern, whole', what: 'phrase', words: ['tratando', 'pasar'], open: async (page) => { await openWord(page, 'tratando', 'tratar de'); await pressWhole(page); } },
  { id: 'saved-phrase', name: 'A saved phrase', what: 'phrase', words: ['agua', 'fresca'], open: openSaved },
  { id: 'sentence', name: 'A whole sentence', what: 'phrase', words: ['Entonces', 'largo'], open: async (page) => { await openWord(page, 'perros', 'perros'); await page.key('s'); await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: Entonces'), { message: 'the sentence open' }); } },
];
