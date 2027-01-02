/** The Spanish book with "volvió a" three times, for the tests of a phrase the reader has marked. */
import { pressPhraseCard } from './phrase-card.mjs';

/** A translator in the browser that knows the book's sentences and says which words the phrase turned into. */
export const TRANSLATOR = `Object.defineProperty(globalThis, 'Translator', { configurable: true, value: {
  availability: async () => 'available',
  create: async () => ({ translate: async (text) => ({
    'Marta volvió a leer la carta.': 'Marta read the letter again.',
    'Nadie volvió a hablar del viaje.': 'Nobody spoke of the journey again.',
    'Al final su hermana volvió a cantar en la cocina.': 'In the end her sister sang in the kitchen again.',
  })[text] ?? 'something else', destroy() {} }),
} });`;
export const NO_TRANSLATOR = `Object.defineProperty(globalThis, 'Translator', { value: undefined, configurable: true });`;

export async function openBook(ctx, script, size = {}) {
  const page = await ctx.newPage({ newReaderDefaults: true, formTables: 'real', ...size });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: script });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishVolvioA);
  await page.waitForBook();
  return page;
}

export async function openWord(page, text, nth = 0) {
  const at = await page.wordRect(text, nth, { scroll: true });
  await page.longPress(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup(), { message: `the panel of ${text}` });
}

export async function close(page) {
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
}

/** Marks the pattern "volvió a" from the card the word's panel offers it on. */
export async function markPattern(page) {
  await openWord(page, 'volvió');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('button.pattern-card'), { message: "the pattern's card", timeout: 10_000 });
  await pressPhraseCard(page);
  await page.waitFor(() => window.__e2e.button('Learning', '.hl-popup') && !window.__e2e.popup().querySelector('button.pattern-card'), { message: "the pattern's own panel" });
  await page.settled({ atLeast: 200 });
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]'), { message: 'the pattern marked' });
  await close(page);
}
