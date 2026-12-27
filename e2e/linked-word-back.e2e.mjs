/**
 * Back from a linked word (Ane, 10 Dec 2026: "when I click a word referenced inside the vocab panel I want a way to
 * quickly get back to the word I was studying"). A word opened from another word's family or history goes over it,
 * one step at a time; its Back button names the word it came from and goes there, on the tab that word was left on,
 * and from the first word back to the book.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

/** LINKED_BACK_SHOTS=<folder> keeps a screenshot of each step; E2E_THEME=light|sepia|dark picks the colours. */
async function shot(page, name) {
  if (process.env.LINKED_BACK_SHOTS) await page.screenshot(`${process.env.LINKED_BACK_SHOTS}/${name}.png`);
}

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);

/** The word page shown in Vocabulary: its word, its chosen tab and its Back button's words. */
const shown = (page) =>
  page.evaluate(() => {
    const sheet = document.querySelector('.vocab-panel .vt-word');
    if (!sheet) return null;
    return {
      word: sheet.getAttribute('aria-label'),
      tab: sheet.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim() ?? null,
      back: sheet.querySelector('.vt-word-back')?.getAttribute('aria-label') ?? null,
    };
  });

/** In the Family tab of the word shown, opens a relative's own page. */
async function openRelative(page, word) {
  await page.waitFor(() => document.querySelector('.vocab-panel .vb-tree-relatives .vb-node') !== null, { message: 'the family tree' });
  const found = await page.evaluate((w) => {
    const node = [...document.querySelectorAll('.vocab-panel .vb-tree-relatives .vb-node')].find((n) => n.querySelector('.vb-node-word')?.textContent === w);
    node?.click();
    return Boolean(node);
  }, word);
  assert.ok(found, `${word} in the family tree`);
  await page.waitFor(() => document.querySelector('.vocab-panel .vb-tp-open') !== null, { message: 'Open entry' });
  await page.evaluate(() => document.querySelector('.vocab-panel .vb-tp-open').scrollIntoView({ block: 'center' }));
  await wait(page, 300);
  await page.clickButton('Open entry', { within: '.vocab-panel .vt-word-page' });
  await page.waitFor((w) => document.querySelector('.vocab-panel .vt-word')?.getAttribute('aria-label') === w, { message: `${word}'s page` }, word);
  await wait(page, 300);
}

/** A word in casita's family that is neither casa nor casita. */
async function anotherRelative(page) {
  await page.waitFor(() => document.querySelector('.vocab-panel .vb-tree-relatives .vb-node') !== null, { message: 'the family tree' });
  const word = await page.evaluate(() =>
    [...document.querySelectorAll('.vocab-panel .vb-tree-relatives .vb-node:not(.vb-node-more) .vb-node-word')].map((n) => n.textContent).find((w) => w !== 'casa' && w !== 'casita'),
  );
  assert.ok(word, "another word in casita's family");
  return word;
}

async function back(page) {
  await page.clickButton(await page.evaluate(() => document.querySelector('.vocab-panel .vt-word-back').getAttribute('aria-label')), { within: '.vocab-panel .vt-word-last' });
  await wait(page, 400);
  return shown(page);
}

export async function backGoesToTheWordStudiedOneLinkAtATime(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812 });
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  }
  await page.openBook(ctx.books.spanish);
  const rect = await page.evaluate(() => {
    const span = window.__e2e.words('casa').find((s) => window.__e2e.inView(s));
    const box = span?.getBoundingClientRect();
    return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
  });
  assert.ok(rect, 'casa on screen');
  await page.waitFor((r) => document.elementFromPoint(r.x, r.y)?.closest('.book-cover') == null, { message: 'the text uncovered' }, rect);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel of casa' });
  await wait(page, 400);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('.vocab-panel .vt-word')?.getAttribute('aria-label') === 'casa', { message: "casa's page" });
  assert.equal((await shown(page)).back, 'Back to El reloj de la montaña');

  // Two links in a row, both from the Family tab.
  await page.clickButton('Family', { within: '.vocab-panel .vt-word-last' });
  await wait(page, 400);
  await shot(page, '1-casa-family');
  await openRelative(page, 'casita');
  await shot(page, '2-casita-back-to-casa');
  assert.deepEqual(await shown(page), { word: 'casita', tab: 'Define', back: 'Back to casa' }, 'a linked word opens on Define, its first tab (10 Dec), its Back names the word studied');
  await page.clickButton('Family', { within: '.vocab-panel .vt-word-last' });
  const second = await anotherRelative(page);
  await openRelative(page, second);
  assert.deepEqual(await shown(page), { word: second, tab: 'Define', back: 'Back to casita' });

  // Back, one step at a time, each word on the tab it was left on.
  const backOnCasita = await back(page);
  await shot(page, '3-back-on-casita');
  assert.deepEqual(backOnCasita, { word: 'casita', tab: 'Family', back: 'Back to casa' }, 'back to casita, on Family');
  assert.deepEqual(await back(page), { word: 'casa', tab: 'Family', back: 'Back to El reloj de la montaña' }, 'back to casa, on Family');
  await shot(page, '3-back-on-casa-family');
  await back(page);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: "back in the book, casa's word panel open again" });
}

export async function thePhonesBackStepsTheSameWay(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const rect = await page.evaluate(() => {
    const span = window.__e2e.words('casa').find((s) => window.__e2e.inView(s));
    const box = span?.getBoundingClientRect();
    return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
  });
  await page.waitFor((r) => document.elementFromPoint(r.x, r.y)?.closest('.book-cover') == null, { message: 'the text uncovered' }, rect);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel of casa' });
  await wait(page, 400);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('.vocab-panel .vt-word')?.getAttribute('aria-label') === 'casa', { message: "casa's page" });
  await page.clickButton('Family', { within: '.vocab-panel .vt-word-last' });
  await openRelative(page, 'casita');
  await page.clickButton('Family', { within: '.vocab-panel .vt-word-last' });
  await openRelative(page, await anotherRelative(page));
  await page.evaluate(() => window.history.back());
  await wait(page, 500);
  assert.deepEqual(await shown(page), { word: 'casita', tab: 'Family', back: 'Back to casa' }, "the phone's Back goes to casita, on Family");
  await page.evaluate(() => window.history.back());
  await wait(page, 500);
  assert.deepEqual(await shown(page), { word: 'casa', tab: 'Family', back: 'Back to El reloj de la montaña' }, "the phone's Back goes to casa, on Family");
}
