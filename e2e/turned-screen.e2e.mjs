/**
 * The screen changes shape while the reader has something open: a phone or tablet turned, a folding phone opened or
 * closed, an iPad's split moved (24 Dec 2026, "smooth for readers of less tested device and screen types"). The book
 * keeps its place, and what is open takes the new shape's buttons at once.
 */
import assert from 'node:assert/strict';
import { openFullReader, openPlace } from './lib/full-reader.mjs';

export const timeouts = { contentsOpenTheBookKeepsItsPlaceAsTheScreenIsTurned: 120_000, theWordPanelTakesTheNewShapesButtons: 120_000 };

/** The words a turn may move the first word on screen by: a line, where the lines break elsewhere. */
const A_LINE_OF_WORDS = 20;

async function turnTo(page, width, height) {
  await page.session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  await page.waitFor((w) => innerWidth === w, { message: `the window ${width} px wide` }, width);
  await page.settled({ atLeast: 600 });
}

const firstWordAt = (page) => page.evaluate(() => window.__e2e.words().findIndex((word) => window.__e2e.inView(word)));

/** With Contents beside the book, turning moved it by 250 words on an Android tablet and 1,000 on an iPad and a folding phone. */
export async function contentsOpenTheBookKeepsItsPlaceAsTheScreenIsTurned(ctx) {
  for (const [device, first, second] of [
    ['a folding phone', [344, 800], [690, 760]],
    ['an iPad in split view', [795, 790], [375, 790]],
  ]) {
    const page = await openFullReader(ctx, { width: first[0], height: first[1], mobile: true });
    await openPlace(page, 'Contents', '#toc-panel.open');
    const before = await firstWordAt(page);
    for (const [width, height] of [second, first]) {
      await turnTo(page, width, height);
      const now = await firstWordAt(page);
      assert.ok(Math.abs(now - before) <= A_LINE_OF_WORDS, `${device} at ${width} × ${height}: word ${now} is first on screen, before the turn word ${before}`);
    }
    await page.close();
  }
}

/** The word stays selected, and Ignore stands where the new shape has it: beside Next word on a sheet, at the end of the levels on a card. */
export async function theWordPanelTakesTheNewShapesButtons(ctx) {
  const page = await openFullReader(ctx, { width: 360, height: 740, mobile: true });
  const at = await page.evaluate(() => {
    const words = window.__e2e.words().filter((word) => window.__e2e.inView(word) && word.textContent.length > 3 && word.dataset.level === '0');
    return window.__e2e.rect(words[Math.floor(words.length / 2)]);
  });
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel', timeout: 8000 });
  const ignoreIsIn = () => page.evaluate(() => (window.__e2e.button('Ignore', '.hl-popup')?.closest('.level-band') ? 'levels' : 'steps'));
  await page.settled({ atLeast: 300 });
  assert.equal(await ignoreIsIn(), 'steps', 'upright: Ignore beside Next word');
  await turnTo(page, 740, 300);
  assert.equal(await ignoreIsIn(), 'levels', 'on its side: Ignore at the end of the levels');
  await turnTo(page, 690, 760);
  assert.equal(await ignoreIsIn(), 'levels', 'a folding phone opened: Ignore at the end of the levels');
  await turnTo(page, 360, 740);
  assert.equal(await ignoreIsIn(), 'steps', 'upright again: Ignore beside Next word');
  await page.close();
}

/** Beside an open place on a tablet the text is too narrow to be justified: lines of three words had wide gaps in them. */
export async function aNarrowColumnBesideContentsIsNotJustified(ctx) {
  const page = await openFullReader(ctx, { width: 768, height: 1024, mobile: true });
  const align = () => page.evaluate(() => getComputedStyle(window.__e2e.firstVisible().closest('p')).textAlign);
  assert.equal(await align(), 'justify', 'the whole page is justified');
  await openPlace(page, 'Contents', '#toc-panel.open');
  assert.equal(await align(), 'start', 'the narrow column is not');
  await page.close();
}
