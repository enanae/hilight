/**
 * One status for all forms of a word (sprint F1, src/vocab/vocabulary.ts): a
 * level set on any form belongs to its dictionary form, and every form on the
 * page shows it in the same frame. The test book's last paragraph has
 * "mostraban" and "mostraba"; the canned dictionary has both as forms of
 * "mostrar", and "era" as a noun and as a form of "ser".
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

const DESKTOP = { width: 1280, height: 800, mobile: false };
/** Where the popup's screenshots go, for a person to look at; set HILIGHT_SHOTS to keep them. */
const SHOTS = process.env.HILIGHT_SHOTS ?? null;

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await sleep(300);
  await page.screenshot(`${SHOTS}/${name}.png`);
}

async function openChapter(ctx, title, size = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  if (title) {
    await page.clickButton('Contents', { within: '.reader-toolbar' });
    await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
    await page.clickButton(title, { within: '#toc-panel' });
    await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: `${title} shown` });
  }
  return page;
}

/** Long-press a word and wait for its definition; closed again with `close`. */
async function lookUp(page, text, { close = true, nth = 0 } = {}) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `"${text}" is on the page`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor((t) => window.__e2e.popup()?.getAttribute('aria-label') === `Definition of ${t}`, { message: `the definition of ${text}` }, text);
  await page.waitFor(() => !window.__e2e.popup()?.querySelector('.hl-placeholder'), { message: 'the entry shown' });
  if (close) {
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
  }
}

const savedCount = (page) => page.evaluate(() => Number(document.querySelector('#bottom-bar .stat-saved')?.textContent.replace(/[^0-9]/g, '')));

export async function phoneMarkingAFormMarksEveryFormInTheSameFrame(ctx) {
  const page = await openChapter(ctx, 'La montaña');
  // Both forms looked up: the dictionary says each is a form of mostrar.
  await lookUp(page, 'mostraba');
  await lookUp(page, 'mostraban');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('mostraba')), ['0']);

  // Every frame from here on records both words' levels; none may show one changed and not the other.
  await page.evaluate(() => {
    const h = window.__e2e;
    window.__frames = [];
    window.__recording = true;
    const tick = () => {
      window.__frames.push([...h.levelsOf('mostraban'), ...h.levelsOf('mostraba')].join(''));
      if (window.__recording) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const rect = await page.wordRect('mostraban', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('mostraban').join('') === '1' && window.__e2e.levelsOf('mostraba').join('') === '1', {
    message: 'both forms learning',
  });
  await sleep(100);
  const frames = await page.evaluate(() => {
    window.__recording = false;
    return window.__frames;
  });
  assert.ok(frames.includes('11'), 'a frame with both forms learning');
  assert.deepEqual(
    frames.filter((f) => f !== '00' && f !== '11'),
    [],
    'no frame shows one form changed without the other',
  );

  // Counted as one word saved; the bar's level counts are occurrences, both of them.
  await page.waitFor(() => Number(document.querySelector('#bottom-bar .stat-saved')?.textContent.replace(/[^0-9]/g, '')) === 1, { message: 'one word saved' });
  assert.equal((await page.counts()).learning, 2);

  // The popup on either form says which word the status belongs to.
  await lookUp(page, 'mostraba', { close: false });
  const owner = await page.evaluate(() => window.__e2e.popup().querySelector('.hl-popup-owner')?.textContent);
  assert.equal(owner, 'Status of mostrar, shared by its forms');
  await shot(page, 'phone-status-of-mostrar');
  await page.key('Escape');

  // After a reload: the level is on mostrar, and the forms still know it from the lemma cache.
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.levelsOf('mostraba').join('') === '1' && window.__e2e.levelsOf('mostraban').join('') === '1', {
    message: 'both forms learning after a reload',
  });
  assert.equal(await savedCount(page), 1);
}

export async function phoneFormArrivingLaterTakesTheWordsLevel(ctx) {
  const page = await openChapter(ctx, 'La montaña');
  // mostraba marked before mostraban's form is known (unless fetch-ahead looked it up first: the same end).
  await lookUp(page, 'mostraba');
  const rect = await page.wordRect('mostraba', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('mostraba').join('') === '1', { message: 'mostraba learning' });
  const before = await page.wordRect('mostraban', 0);
  // The lookup answers: mostraban takes mostrar's level, and nothing moves on the page.
  await lookUp(page, 'mostraban');
  await page.waitFor(() => window.__e2e.levelsOf('mostraban').join('') === '1', { message: 'mostraban takes the level of mostrar' });
  const after = await page.wordRect('mostraban', 0);
  assert.deepEqual([after.x, after.y, after.width], [before.x, before.y, before.width], 'no jump in the layout');
}

export async function desktopAFormWithTwoDictionaryFormsFollowsTheReadersChoice(ctx) {
  const page = await openChapter(ctx, null, DESKTOP);
  await lookUp(page, 'era', { close: false });
  // The noun comes first: the status follows "era" until the reader chooses "ser".
  const offered = await page.evaluate(() =>
    [...window.__e2e.popup().querySelectorAll('.hl-popup-owner button')].map((b) => `${b.textContent}:${b.getAttribute('aria-pressed')}`),
  );
  assert.deepEqual(offered, ['era:true', 'ser:false']);
  await shot(page, 'desktop-status-follows-era-ser');
  await page.clickButton('ser', { within: '.hl-popup-owner' });
  // Kept as a correction: the word is saved (and looked up) as ser from now on.
  await page.waitFor(() => window.__e2e.words('era').every((s) => s.dataset.word === 'ser'), { message: 'era saved as ser' });
  await page.evaluate(() => document.querySelector('.hl-popup-close')?.click());
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
  const rect = await page.wordRect('era', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('ser').every((l) => l === '1'), { message: 'era learning, as ser' });
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.words('era').length > 0 && window.__e2e.words('era').every((s) => s.dataset.word === 'ser' && s.dataset.level === '1'), {
    message: 'the choice and the level after a reload',
  });

  // The popup on desktop names the word the status belongs to, too.
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.clickButton('La montaña', { within: '#toc-panel' });
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'La montaña shown' });
  await lookUp(page, 'mostraban');
  await lookUp(page, 'mostraba', { close: false });
  await page.key('2');
  await page.waitFor(() => window.__e2e.levelsOf('mostraban').join('') === '1', { message: 'mostraban learning, marked on mostraba' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-owner')?.textContent === 'Status of mostrar, shared by its forms', {
    message: 'the popup names mostrar',
  });
  await shot(page, 'desktop-status-of-mostrar');
}
