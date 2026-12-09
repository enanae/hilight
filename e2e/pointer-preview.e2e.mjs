/**
 * R21 design A, "see it before it happens": on a laptop the word under the pointer wears, faintly, the level a click
 * will give it, so a click (the third one back to Unknown too) is never a surprise (graham-1, daniel-1, inspect-4).
 * The browser tests' Chrome reports `hover: none`, so the look is checked by the attribute that draws it; a picture
 * with hover on is taken when E2E_SHOTS names a folder.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false };
const settle = (page, ms = 300) => page.settled({ atLeast: ms });

async function openBook(ctx, { clickShowsDefinition = false } = {}) {
  const page = await ctx.newPage(LAPTOP);
  if (clickShowsDefinition) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-tap-changes-level', 'off'); } catch {}` });
  const theme = process.env.E2E_THEME;
  if (theme) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await settle(page);
  return page;
}

const nextOf = (page, word) => page.evaluate((w) => window.__e2e.words().find((s) => s.dataset.word === w && window.__e2e.inView(s))?.dataset.next ?? null, word);

export async function theWordUnderThePointerShowsItsNextLevel(ctx) {
  const page = await openBook(ctx);
  const target = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.dataset.name === undefined && s.textContent.length >= 5);
    return { word: span.dataset.word, ...h.rect(span) };
  });
  const away = { x: 20, y: 400 };
  // Unknown: a click makes it Learning.
  await page.mouse('mouseMoved', target.x, target.y);
  await page.waitFor((w) => window.__e2e.words().some((s) => s.dataset.word === w && s.dataset.next === '1'), { message: 'Learning shown faintly' }, target.word);
  if (process.env.E2E_SHOTS) {
    await page.session.send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'hover' }, { name: 'any-hover', value: 'hover' }] });
    await settle(page, 300);
    await page.screenshot(`${process.env.E2E_SHOTS}/pointer-preview.png`);
  }

  // The click: the preview goes, so the level it gave draws itself on, until the pointer leaves the word.
  await page.click(target.x, target.y, { pointer: 'mouse' });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: 'Learning' }, target.word);
  assert.equal(await nextOf(page, target.word), null, 'no preview over the word just clicked');

  // Back on it: Known next; then Unknown, the third click's level, shown before it is made.
  await page.mouse('mouseMoved', away.x, away.y);
  await page.mouse('mouseMoved', target.x, target.y);
  await page.waitFor((w) => window.__e2e.words().some((s) => s.dataset.word === w && s.dataset.next === '2'), { message: 'Known shown next' }, target.word);
  await page.click(target.x, target.y, { pointer: 'mouse' });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '2', { message: 'Known' }, target.word);
  await page.mouse('mouseMoved', away.x, away.y);
  await page.mouse('mouseMoved', target.x, target.y);
  await page.waitFor((w) => window.__e2e.words().some((s) => s.dataset.word === w && s.dataset.next === '0'), { message: 'Unknown shown next' }, target.word);

  // Away from the word, nothing is left on it.
  await page.mouse('mouseMoved', away.x, away.y);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-word[data-next]') === null, { message: 'no preview left behind' });
  await page.close();
}

export async function noPreviewWhenAClickShowsTheDefinition(ctx) {
  // A reader who swapped the mouse's gestures (Settings → Taps): a click changes nothing, so nothing is foretold.
  const page = await openBook(ctx, { clickShowsDefinition: true });
  const target = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.dataset.name === undefined && s.textContent.length >= 5);
    return { word: span.dataset.word, ...h.rect(span) };
  });
  await page.mouse('mouseMoved', target.x, target.y);
  await settle(page, 300);
  assert.equal(await nextOf(page, target.word), null, 'no preview');
  await page.close();
}
