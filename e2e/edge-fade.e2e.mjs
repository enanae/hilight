/**
 * Soft edges inside cards (Ane, 10 Dec: "why is the bottom and top rounding edges but the content cuts off like a
 * line?", "goes for all the edges inside cards really"). What scrolls inside a card fades out over 24 px before an
 * edge it goes on past (edge-fade.css), and only then: a list at rest at its top has no fade at the top, and at its end
 * none at the bottom, so a page at rest looks as it did.
 */
import assert from 'node:assert/strict';
import { openFullReader, openPlace, closeAll, mainScroller, PHONE, settle } from './lib/full-reader.mjs';

export const timeouts = { phoneScrollersFadeOnlyWhereThereIsMore: 240_000 };

/** The marked scroller's two fades now, in px. */
const fades = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[data-e2e-scroller]');
    const cs = getComputedStyle(el);
    return { top: Math.round(parseFloat(cs.getPropertyValue('--edge-top'))), bottom: Math.round(parseFloat(cs.getPropertyValue('--edge-bottom'))), mask: cs.maskImage !== 'none' };
  });

const scrollTo = (page, where) =>
  page.evaluate((w) => {
    const el = document.querySelector('[data-e2e-scroller]');
    el.scrollTop = w === 'top' ? 0 : w === 'end' ? el.scrollHeight : (el.scrollHeight - el.clientHeight) / 2;
  }, where);

export async function phoneScrollersFadeOnlyWhereThereIsMore(ctx) {
  const page = await openFullReader(ctx, PHONE);
  const places = [
    ['Reading log', '.diary-content[open]'],
    ['Contents', '#toc-panel.open'],
    ['Vocabulary', '#vocab-panel.open'],
  ];
  for (const [name, selector] of places) {
    await openPlace(page, name, selector);
    const scroller = await mainScroller(page, selector);
    assert.ok(scroller, `${name} scrolls`);
    await scrollTo(page, 'top');
    await settle(page, 200);
    const atTop = await fades(page);
    assert.ok(atTop.mask, `${name}: its scroller wears the edge mask`);
    assert.equal(atTop.top, 0, `${name}: nothing fades at the top while the list is at its top`);
    // Vocabulary's title row and its days' heads are pinned at the top: no fade there (edge-fade.css).
    assert.equal(atTop.bottom, 24, `${name}: the bottom fades where the list goes on`);
    await scrollTo(page, 'middle');
    await settle(page, 200);
    const between = await fades(page);
    assert.deepEqual(between, { top: name === 'Vocabulary' ? 0 : 24, bottom: 24, mask: true }, `${name}: both edges fade partway down`);
    // Vocabulary draws more days as its end comes near, so it has no end to reach here.
    if (name !== 'Vocabulary') {
      await scrollTo(page, 'end');
      await settle(page, 300);
      assert.equal((await fades(page)).bottom, 0, `${name}: nothing fades at the bottom at the list's end`);
    }
    await closeAll(page);
  }
}
