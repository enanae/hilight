/**
 * "Next chapter" follows the book's contents, not its files (bug check, 4 Dec): in a book that keeps several
 * chapters in one file, Next goes to the next chapter in that file, and Contents marks nothing skipped as read.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

const POTTER = new URL('../public/starters/en.epub', import.meta.url).pathname;

export async function nextChapterGoesToTheNextContentsEntryInTheSameFile(ctx) {
  const page = await ctx.newPage({ width: 390, height: 844 });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => { localStorage.setItem('hilight-fetch-ahead', 'off'); localStorage.setItem('hilight-bottom-bar', 'book'); });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(POTTER);
  const where = () => page.evaluate(() => ({ chapter: document.querySelector('.footline-chapter')?.textContent ?? '', place: document.querySelector('.footline-place')?.textContent ?? '' }));
  // At the top of the first file, where "Next chapter" is.
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book open' });
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
  await new Promise((r) => setTimeout(r, 400));
  const before = await where();
  await new Promise((r) => setTimeout(r, 400));
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-start-next').click());
  await new Promise((r) => setTimeout(r, 800));
  const after = await where();
  const percent = Number(/(\d+)%/.exec(after.place)?.[1] ?? NaN);
  assert.notEqual(after.chapter, before.chapter, `a new chapter (${JSON.stringify(after)})`);
  assert.ok(percent < 30, `the next story, not one far into the book (${JSON.stringify(after)})`);

  // Contents says "You are here" on that story, not on the first one in the file; the first goes back to the first.
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'Contents open' });
  await new Promise((r) => setTimeout(r, 400));
  const names = await page.evaluate(() => [...document.querySelectorAll('#toc-panel .toc-link')].map((b) => ({ name: b.querySelector('.toc-name')?.textContent.trim(), here: b.getAttribute('aria-current') === 'true' })));
  const here = names.filter((n) => n.here).map((n) => n.name);
  assert.deepEqual(here, [names[1].name], `"You are here" on the second story (${JSON.stringify(names.slice(0, 3))})`);
  await page.evaluate(() => document.querySelectorAll('#toc-panel .toc-link')[0].click());
  await new Promise((r) => setTimeout(r, 800));
  const back = await where();
  assert.equal(back.chapter, before.chapter, `the first story's entry goes back to it (${JSON.stringify(back)})`);
  await page.close();
}

/** The partEnd card of the first tale, as the reader sees it, or null before it is drawn. */
const firstPartEnd = () => {
  const host = window.__e2e.root().querySelector('#hilight-book .hl-part-end-row');
  const end = host?.shadowRoot?.querySelector('.hl-part-end');
  if (!end) return null;
  const btn = end.querySelector('.hl-mark-rest-btn');
  return { title: end.querySelector('.hl-end-title')?.textContent, line: end.querySelector('.hl-mark-rest p')?.textContent ?? null, ready: btn ? !btn.disabled : null, rows: window.__e2e.root().querySelectorAll('#hilight-book .hl-part-end-row').length };
};

/** Live round, 4 Dec: a file of several tales ended only after the last. Each tale now ends with its own end and Mark the rest. */
export async function eachTaleInOneFileEndsWithItsOwnEnd(ctx) {
  const page = await ctx.newPage({ width: 390, height: 844 });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(POTTER);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book open' });
  const first = await page.evaluate(() => document.querySelector('.footline-chapter')?.textContent ?? '');
  await page.waitFor(() => window.__e2e.root().querySelector('#hilight-book .hl-part-end-row')?.shadowRoot?.querySelector('.hl-mark-rest-btn:not(:disabled)'), {
    message: 'the first tale end, counted',
    timeout: 15000,
  });
  const end = await page.evaluate(firstPartEnd);
  assert.ok(end?.rows >= 1, `a tale end in the file (${JSON.stringify(end)})`);
  assert.match(end.title, /^End of /, JSON.stringify(end));
  assert.match(end.line, /^\d+ words? in .+ (is|are) still unknown\.$/, JSON.stringify(end));
  // Its text is not the book's: no word spans in it, and the book's text has no "End of" from it.
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('#hilight-book').textContent.includes('still unknown')), false, 'the card is not in the text');

  // Mark them Known marks that tale's words, and only from its own card; a tap on the card opens no word.
  const unmarked = Number(/^(\d+)/.exec(end.line)[1]);
  const tap = async (selector) => {
    const box = await page.evaluate((s) => window.__e2e.rect(window.__e2e.root().querySelector('#hilight-book .hl-part-end-row').shadowRoot.querySelector(s)), selector);
    await page.evaluate((s) => window.__e2e.root().querySelector('#hilight-book .hl-part-end-row').shadowRoot.querySelector(s).scrollIntoView({ block: 'center' }), selector);
    await new Promise((r) => setTimeout(r, 300));
    const at = await page.evaluate((s) => window.__e2e.rect(window.__e2e.root().querySelector('#hilight-book .hl-part-end-row').shadowRoot.querySelector(s)), selector);
    await page.click(at.x, at.y);
    return box;
  };
  await tap('.hl-mark-rest-btn');
  await page.waitFor(() => window.__e2e.root().querySelector('#hilight-book .hl-part-end-row').shadowRoot.querySelector('.hl-mark-rest-yes[data-ready]'), { message: 'the question' });
  assert.equal(await page.evaluate(() => document.querySelector('.hl-popup.open, .hl-popup[open]')), null, 'no word opened by the tap');
  await tap('.hl-mark-rest-yes[data-ready]');
  // The tale's card says what it marked, with Undo (round A, MA4).
  const note = await page.waitFor(() => window.__e2e.root().querySelector('#hilight-book .hl-part-end-row').shadowRoot.querySelector('.hl-mark-rest-done')?.textContent.match(/^Marked ([\d,]+) words? Known/), { message: 'the card says what it marked' });
  assert.ok(note, 'marked');
  // The end of the file still counts the last tale's words, which were left as they were.
  const lastLeft = await page.evaluate(() => {
    const spans = [...window.__e2e.root().querySelectorAll('#hilight-book .hl-word')];
    const after = window.__e2e.root().querySelectorAll('#hilight-book .hl-part-end-row');
    const lastRow = after[after.length - 1];
    return spans.filter((s) => lastRow.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING).filter((s) => s.dataset.level === '0').length;
  });
  assert.ok(lastLeft > 0, `the last tale's words untouched (${lastLeft}), ${unmarked} marked in the first (${first})`);
  if (process.env.E2E_SHOTS) {
    await page.evaluate(() => window.__e2e.root().querySelector('#hilight-book .hl-part-end-row').scrollIntoView({ block: 'center' }));
    await new Promise((r) => setTimeout(r, 300));
    await page.screenshot(`${process.env.E2E_SHOTS}/tale-end.png`);
  }
}
