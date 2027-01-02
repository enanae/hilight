/** The menus and panels used from the keyboard. */
import assert from 'node:assert/strict';
import { DESKTOP, open, shot } from './lib/open-counting-lookups.mjs';

export const knownDefects = {};

const active = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return { tag: a?.tagName ?? null, id: a?.id ?? '', cls: a?.className ?? '', text: (a?.textContent ?? '').trim().slice(0, 40), label: a?.getAttribute?.('aria-label') ?? '' };
  });

export async function menusAndPanelsFromTheKeyboard(ctx) {
  const page = await open(ctx, { size: DESKTOP });
  const dir = ctx.tempDir('downloads');
  await page.allowDownloads(dir);
  const focused = async () => (await active(page)).text;

  // The vocabulary panel from the keyboard, once the book has saved words (a click marks one).
  for (const word of ['Marta', 'casa']) await page.markWord(word);
  await page.key('Escape');
  await page.key('v');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  // The panel's title takes focus (so the list's keys work at once); Tab goes on to Words, its first control (VT1).
  await page.waitFor(() => document.activeElement?.id === 'vocab-panel-title', { message: 'focus on the panel\'s title' });
  await page.key('Tab');
  await page.waitFor(() => document.activeElement?.textContent?.trim() === 'Words', { message: 'Tab reaches Words, the panel\'s first control' });
  await shot(page, 'desktop-04-vocab-keyboard');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Escape closes the panel' });
  const afterPanel = await active(page);
  assert.match(afterPanel.cls, /epub-scroller/, `the panel opened by a key gives focus to the text (${JSON.stringify(afterPanel)})`);

  // The desk, reached from the text with Shift+Tab: Enter opens it on its first place, Tab walks the places.
  await page.key('Tab', { shift: true });
  assert.equal((await active(page)).id, 'btn-desk', 'Shift+Tab from the text reaches the footline');
  await page.key('Enter');
  await page.waitFor(() => document.activeElement?.textContent === 'Vocabulary', { message: 'focus on Vocabulary, the first place' });
  await shot(page, 'desktop-04-desk-keyboard');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#desk'), { message: 'Escape closes the desk' });
  assert.equal((await active(page)).id, 'btn-desk');
  await page.key('Tab', { shift: true });
  await page.key('Tab');
  assert.equal((await active(page)).id, 'btn-desk', 'back on the footline by Tab');
  await page.key('Enter');
  await page.waitFor(() => document.activeElement?.textContent === 'Vocabulary', { message: 'the desk open again' });
  await page.key('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Practice');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('dialog.modal[open] .practice-note, .practice-content:is([open], .practice-column) .practice-sources'), { message: 'Practice from the desk by keys' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('dialog.modal[open]'), { message: 'practice closed' });
  // A place of the menu gives focus back to the text, where Space turns the page (PR 504, readers finding 9).
  const afterPractice = await active(page);
  assert.match(afterPractice.cls, /epub-scroller/, `focus back on the text after Practice (${JSON.stringify(afterPractice)})`);

  // Contents opened by a key: choosing an entry gives focus to the text, where Tab goes on word by word.
  await page.key('Escape');
  await page.key('t');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents' });
  // An entry's name, without the note under it.
  const entry = () => page.evaluate(() => document.activeElement?.querySelector('.toc-name')?.textContent ?? null);
  for (let i = 0; i < 6 && (await entry()) !== 'El puente'; i++) await page.key('Tab');
  assert.equal(await entry(), 'El puente', 'Tab reaches an entry');
  await page.key('Enter');
  // On a computer Contents stays open beside the page after a jump (W4); Escape closes it.
  // "Viewing", or "You are here" where no place was kept before the jump.
  await page.waitFor(() => document.querySelector('#toc-panel .toc-link[aria-current="true"] .toc-name')?.textContent === 'El puente' && !window.__e2e.busy(), { message: 'El puente shown' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'Contents closed' });
  const afterContents = await active(page);
  assert.match(afterContents.cls, /epub-scroller/, `focus on the text after Contents (${JSON.stringify(afterContents)})`);
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'Tab from the text starts word by word' });
  await page.key('Escape');
  // Help opened by its key, closed by Escape: focus on the text, not the page.
  await page.key('?');
  await page.waitFor(() => document.querySelector('dialog.modal[open]'), { message: 'help' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('dialog.modal[open]'), { message: 'help closed' });
  assert.match((await active(page)).cls, /epub-scroller/, 'focus on the text after Help');
}

/**
 * Contents closed with the mouse gives focus to the menu's button, with no ring: Space turns the page, and the next
 * one too. It opened the menu, and the next one a place in it (walkthrough of 29 Dec 2026).
 */
export async function spaceTurnsThePageAfterContentsWasClosedWithTheMouse(ctx) {
  const page = await open(ctx, { size: DESKTOP });
  const contents = await page.evaluate(() => window.__e2e.rect(document.querySelector('#btn-contents')));
  await page.click(contents.x, contents.y);
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents' });
  await page.clickButton('Close');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'Contents closed' });
  const place = () => page.evaluate(() => `${document.querySelector('#footline').textContent} ${Math.round(window.__e2e.scroller().scrollTop)}`);
  for (const press of ['first', 'second']) {
    const before = await place();
    await page.key(' ');
    await page.waitFor((was) => `${document.querySelector('#footline').textContent} ${Math.round(window.__e2e.scroller().scrollTop)}` !== was, { message: `the page turned by the ${press} Space` }, before);
    await page.settled({ atLeast: 300 });
    assert.equal(await page.evaluate(() => document.querySelector('#desk, #vocab-panel.open')), null, `the ${press} Space opens nothing`);
  }
  // Also after another key: ← goes back a page and Space reads on.
  await page.click(contents.x, contents.y);
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents again' });
  await page.clickButton('Close');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'Contents closed again' });
  await page.key('ArrowLeft');
  await page.settled({ atLeast: 500 });
  const back = await place();
  await page.key(' ');
  await page.waitFor((was) => `${document.querySelector('#footline').textContent} ${Math.round(window.__e2e.scroller().scrollTop)}` !== was, { message: 'the page turned by Space after ←' }, back);
  assert.equal(await page.evaluate(() => document.querySelector('#desk')), null, 'Space after ← opens nothing');
  await page.close();
}

/** The letter that opens a place is not typed into its search (walkthrough of 29 Dec 2026). */
export async function theLetterThatOpensThePlaceIsNotTypedIntoIt(ctx) {
  const page = await open(ctx, { size: DESKTOP });
  await page.markWord('casa');
  await page.key('Escape');
  await page.key('g');
  await page.waitFor(() => document.querySelector('.diary-search'), { message: 'the Reading log with its search' });
  // Without the tip above it, the search is the place's first control, and takes the focus.
  await page.clickButton('Close tip');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.diary-search'), { message: 'the Reading log closed' });
  await page.key('g');
  await page.waitFor(() => document.activeElement?.matches('.diary-search, .diary-search input'), { message: 'the search has the focus' });
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => document.activeElement.value), '');
  await page.close();
}
