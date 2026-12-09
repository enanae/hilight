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

/**
 * Vocabulary's rows (R21 design A, graham-2, daniel-2): a › at each row's end, and the pointer shows the row's two
 * halves: on the word, the level a click will give it and no row wash; on the rest, the wash behind the rest and a
 * brighter ›. The click on the word still changes its level (the same-tap rule), the rest opens the word's page.
 */
export async function vocabularyRowsShowTheirTwoHalves(ctx) {
  const page = await openBook(ctx);
  // A word with a level, so that the list has a row.
  const target = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.dataset.name === undefined && s.textContent.length >= 5);
    return { word: span.dataset.word, ...h.rect(span) };
  });
  await page.click(target.x, target.y, { pointer: 'mouse' });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: 'Learning' }, target.word);
  await page.openPlace('Vocabulary');
  const row = (w) => `#vocab-panel .vb-row[data-key="${w}"]`;
  await page.waitFor((s) => document.querySelector(`${s} .vb-row-word`), { message: 'the row' }, row(target.word));
  await settle(page, 600);
  // The test browser has no hovering mouse (hover: none): the app's own (hover: hover) rules are applied as they are.
  await page.evaluate(() => {
    for (const sheet of document.styleSheets) {
      let rules;
      try {
        rules = [...sheet.cssRules];
      } catch {
        continue;
      }
      for (const rule of rules) if (rule instanceof CSSMediaRule && rule.media.mediaText === '(hover: hover)') for (const inner of rule.cssRules) sheet.insertRule(inner.cssText, sheet.cssRules.length);
    }
  });
  const rows = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-list .vb-row')].map((r) => r.querySelector('.vb-row-open') !== null));
  assert.ok(rows.length > 0 && rows.every(Boolean), `a › on every row (${rows.length})`);

  const look = (s) =>
    page.evaluate((sel) => {
      const r = document.querySelector(sel);
      const css = (el, p) => getComputedStyle(el)[p];
      return {
        next: r.querySelector('.vb-row-word').dataset.next ?? null,
        rowWash: css(r.querySelector('.vb-row-btn'), 'backgroundColor'),
        restWash: css(r.querySelector('.vb-row-rest'), 'backgroundColor'),
        open: css(r.querySelector('.vb-row-open'), 'color'),
      };
    }, s);
  const rect = (s) => page.evaluate((sel) => window.__e2e.rect(document.querySelector(sel)), s);
  const clear = 'rgba(0, 0, 0, 0)';
  const away = await rect('#vocab-panel .vt-title, #vocab-panel h2');
  await page.mouse('mouseMoved', away.x, away.y);
  await settle(page, 200);
  const idle = await look(row(target.word));

  // On the word: Known foretold, and no wash on the row.
  const word = await rect(`${row(target.word)} .vb-row-word`);
  await page.mouse('mouseMoved', word.x, word.y);
  await settle(page, 200);
  const onWord = await look(row(target.word));
  assert.equal(onWord.next, '2', 'the word foretells Known');
  assert.equal(onWord.rowWash, clear, 'no row wash on the word');
  assert.equal(onWord.restWash, clear, 'no wash on the rest while on the word');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/vocab-row-word.png`);

  // On the rest: the wash behind the rest, and a brighter ›.
  const gloss = await rect(`${row(target.word)} .vb-row-open`);
  await page.mouse('mouseMoved', gloss.x - 40, gloss.y);
  await settle(page, 200);
  const onRest = await look(row(target.word));
  assert.equal(onRest.next, null, 'nothing foretold off the word');
  assert.notEqual(onRest.restWash, clear, 'the rest washed');
  assert.notEqual(onRest.open, idle.open, `the › brighter (${idle.open} → ${onRest.open})`);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/vocab-row-rest.png`);

  // The same-tap rule stays: a click on the word changes it; one on the rest opens its page.
  await page.mouse('mouseMoved', word.x, word.y);
  await page.click(word.x, word.y, { pointer: 'mouse' });
  await page.waitFor((s) => document.querySelector(`${s} .vb-row-word`)?.dataset.level === '2', { message: 'the click set Known' }, row(target.word));
  await page.click(gloss.x - 40, gloss.y, { pointer: 'mouse' });
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: "the word's page" });
  await page.close();
}
