/**
 * The way into a book for a new reader (src/app/sort-first.tsx, common-words-offer.ts): the title page above the first
 * paragraph of the reader's own book, in its own shadow root, and the offer of a round of common words once five words
 * are marked Known.
 */

/** The title page above the first paragraph, or null. */
export const titlePage = () => window.__e2e.root().querySelector('.hl-lead-row')?.shadowRoot?.querySelector('.hl-title-page') ?? null;

/** Wait for the title page, press Start reading, and wait until it is gone. */
export async function startFromTitlePage(page) {
  await page.waitFor(titlePage, { message: 'the title page' });
  await page.evaluate(`(${titlePage})().querySelector('.hl-title-page-start').click()`);
  await page.waitFor(`!(${titlePage})()`, { message: 'the title page gone' });
}

/** Mark the first `count` different words on the page Known, one by one, each in its word panel. */
export async function markKnownByHand(page, count = 5) {
  const words = await page.evaluate((n) => {
    const h = window.__e2e;
    const unknown = h.words().filter((s) => h.inView(s) && s.dataset.level === '0');
    return [...new Map(unknown.map((s) => [s.dataset.word, s.textContent])).values()].slice(0, n);
  }, count);
  for (const word of words) await page.markWord(word, 'Known');
  // The panel has moved on to the next word: closed, as a reader closes it to read on.
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
}

/** The offer of a round of common words, by its button. */
export const roundOffer = () => [...document.querySelectorAll('button')].find((b) => /^Check \d+ words?$/.test(b.textContent.trim())) ?? null;

/** Mark five words Known, then take the round of common words offered for it. */
export async function takeTheRound(page) {
  await markKnownByHand(page);
  await page.waitFor(`(${roundOffer})() !== null`, { message: 'the offer of a round of common words' });
  await page.evaluate(`(${roundOffer})().click()`);
}
