/**
 * "Paste a text" (thread "Help readers find their next book"): a reader with a book opens a message they were sent. It is
 * there from its first word, stands under Recent books, and opens there again after a reload.
 */
import assert from 'node:assert/strict';

const SCREENS = [
  { name: 'phone', width: 375, height: 812, mobile: true },
  { name: 'small phone', width: 320, height: 568, mobile: true },
  { name: 'laptop', width: 1280, height: 800, mobile: false },
];
const MESSAGE = 'Hola Marta,\n¿cómo estás? Mañana vamos a la casa de la abuela y comemos juntos en el jardín.\nUn abrazo, Luis';
const TITLE = 'Hola Marta, ¿cómo estás? Mañana vamos a…';

async function openPastePlace(page) {
  await page.moreBooks();
  await page.waitFor(() => window.__e2e.button('Paste a text') || null, { message: 'the row on Home' });
  await page.clickButton('Paste a text', { reveal: true });
  await page.waitFor(() => document.querySelector('.paste-place[open]') && !document.querySelector('.paste-place')?.getAnimations({ subtree: true }).length, { message: 'the place open' });
}

/** What is pressed must be on the screen, above Close and clear of the box. */
const layout = (page) =>
  page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const field = box('.paste-field');
    const actions = box('.paste-actions');
    const close = box('.paste-place .frame-close');
    const start = window.__e2e.button('Start reading', '.paste-place').getBoundingClientRect();
    return {
      inOrder: field.bottom <= actions.top && actions.bottom <= close.top && close.bottom <= innerHeight,
      wide: document.querySelector('.paste-place').scrollWidth <= innerWidth,
      boxHeight: field.height,
      buttonHeight: start.height,
    };
  });

export async function aPastedTextOpensLikeABook(ctx) {
  for (const { name, ...size } of SCREENS) {
    const page = await ctx.newPage(size);
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    await openPastePlace(page);

    const seen = await layout(page);
    assert.ok(seen.inOrder && seen.wide, `${name}: the box, the buttons and Close under each other, all on the screen`);
    assert.ok(seen.boxHeight >= 140 && seen.buttonHeight >= (size.mobile ? 44 : 32), `${name}: ${JSON.stringify(seen)}`);
    assert.equal(await page.evaluate(() => window.__e2e.button('Start reading', '.paste-place').disabled), true, `${name}: nothing to read yet`);

    await page.evaluate(() => document.querySelector('.paste-field').focus());
    await page.session.send('Input.insertText', { text: MESSAGE });
    await page.clickButton('Start reading', { within: '.paste-place' });
    await page.waitFor(() => window.__e2e.root()?.textContent.includes('Hola Marta') && !window.__e2e.busy() || null, { message: `${name}: the text open` });
    const shown = await page.evaluate(() => ({ text: window.__e2e.root().textContent.replace(/\s+/g, ' ').trim(), place: document.querySelector('.paste-place') !== null, titlePage: window.__e2e.button('Start reading') !== null }));
    assert.match(shown.text, /Hola Marta, ¿cómo estás\?.*Un abrazo, Luis/);
    assert.equal(shown.text.split('The End')[0].split('Hola Marta').length, 2, `${name}: the first words are there once`);
    assert.doesNotMatch(shown.text, /which language/, `${name}: nothing is said of a language that is the reader's own`);
    assert.deepEqual([shown.place, shown.titlePage], [false, false], `${name}: the place is gone and no title page asks for another press`);

    await page.moreBooks();
    const titles = () => page.evaluate(() => [...document.querySelectorAll('.start-recent-list .start-book-title')].map((t) => t.textContent));
    await page.waitFor(() => document.querySelectorAll('.start-recent-list .start-book').length === 2, { message: `${name}: both on Home` });
    assert.equal((await titles())[0], TITLE);
    await page.reload();
    await page.waitFor(() => document.querySelectorAll('.start-recent-list .start-book').length === 2, { message: `${name}: both on Home after a reload` });
    await page.clickButton('Continue reading', { within: '.start-current' });
    await page.waitForBook();
    assert.ok(await page.evaluate(() => window.__e2e.root().textContent.includes('Hola Marta')), `${name}: opened again from Home`);
    await page.close?.();
  }
}

/**
 * Heuristic walkthrough, 28 Dec 2026: a short English text pasted by a reader who learns Spanish had no word that could be
 * pressed, and nothing said why. The line that says so stands in the text's column, though such a text has no heading.
 */
export async function aShortTextInEnglishIsOpenedInEnglish(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openPastePlace(page);
  await page.evaluate(() => document.querySelector('.paste-field').focus());
  await page.session.send('Input.insertText', { text: 'The weather was cold and she walked home slowly through the empty streets of the town.' });
  await page.clickButton('Start reading', { within: '.paste-place' });
  const words = await page.waitFor(() => (window.__e2e.root()?.querySelector('[data-word="weather"]') && !window.__e2e.busy() ? window.__e2e.words().length : null), { message: 'words that can be pressed' });
  assert.ok(words >= 16, `${words} words`);
  const { said, line, text } = await page.waitFor(() => {
    const row = window.__e2e.root().querySelector('.hl-chapter-start-row');
    const shown = row?.shadowRoot.querySelector('.hl-assumed-line');
    const sides = (el) => [el.getBoundingClientRect().left, el.getBoundingClientRect().right].map(Math.round);
    return shown ? { said: shown.querySelector('.hl-assumed-message').textContent, line: sides(row), text: sides(window.__e2e.root().querySelector('#hilight-book p')) } : null;
  }, { message: 'the line that names the language' });
  assert.equal(said, 'The text was opened in English, because it looks like English.');
  assert.deepEqual(line, text, 'the line is as wide as the text');
  await page.close();
}

/** Coordinator, 27 Dec 2026: a short text must never push a book off Recent books. */
export async function pastedTextsNeverTakeThePlaceOfABook(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const text of ['Uno.', 'Dos.', 'Tres.', 'Cuatro.']) {
    await openPastePlace(page);
    await page.evaluate(() => document.querySelector('.paste-field').focus());
    await page.session.send('Input.insertText', { text });
    await page.clickButton('Start reading', { within: '.paste-place' });
    await page.waitFor((t) => (window.__e2e.root()?.textContent.includes(t) && !window.__e2e.busy()) || null, { message: `${text} open` }, text);
  }
  await page.moreBooks();
  const titles = await page.waitFor(() => {
    const shown = [...document.querySelectorAll('.start-recent-list .start-book-title')].map((t) => t.textContent);
    return shown[0] === 'Cuatro.' ? shown : null;
  }, { message: 'the last text first on Home' });
  assert.deepEqual(titles, ['Cuatro.', 'Tres.', 'Dos.', 'El reloj de la montaña'], 'three texts, and the book');
}

export async function aTextIsNotLostWhenThePlaceIsClosed(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openPastePlace(page);
  await page.evaluate(() => document.querySelector('.paste-field').focus());
  await page.session.send('Input.insertText', { text: 'Buenos días.' });
  await page.clickButton('Close', { within: '.paste-place' });
  await page.waitFor(() => document.querySelector('.paste-place') === null, { message: 'the place closed' });
  await page.clickButton('Paste a text', { reveal: true });
  await page.waitFor(() => document.querySelector('.paste-field')?.value === 'Buenos días.', { message: 'the text still in the box' });
}
