/**
 * The word page scrolls as one page: no box inside it scrolls on its own, or cuts its content off (Ane, 10 Dec, on
 * pasaría's Family tab: "seems stupid to have a scrollable pane inside a scrollable pane"). Walks every tab of pasar's
 * page on a phone, with a word of the family looked at, and lists any box inside the page
 * whose content is taller or wider than the box. With E2E_SHOTS=<dir>, it leaves pictures in dark mode.
 */
import assert from 'node:assert/strict';
import { pressWordOfFamily, showFamilyGroup, wordsInCircles } from './lib/word-family.mjs';

export const knownDefects = {};

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

/** Boxes inside the page that hide part of their content behind a scroll or a cut, by class, with what they hide. */
const boxesInside = () =>
  [...document.querySelectorAll('#vocab-panel #vt-word-page *')]
    .filter((el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || el.closest('svg')) return false;
      const tall = el.scrollHeight > el.clientHeight + 2 && /auto|scroll|hidden|clip/.test(style.overflowY);
      const wide = el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(style.overflowX);
      return tall || wide;
    })
    .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} ${el.clientHeight}/${el.scrollHeight} ${el.clientWidth}/${el.scrollWidth}`);

export async function phoneWordPageHasNoScrollBoxInsideIt(ctx) {
  const page = await ctx.newPage({ width: 393, height: 852, mobile: true, formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishBajoPasar);
  await page.markWord('pasar');
  await page.waitFor(() => window.__e2e.levelsOf('pasar')[0] === '1', { message: 'pasar marked' });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row[data-key="pasar"] .vb-row-btn') || null, { timeout: 15_000, message: 'pasar in the list' });
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row[data-key="pasar"] .vb-row-btn').click());
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-define .meanings-pick') || null, { message: 'the page of pasar' });
  await page.waitFor(() => [...document.querySelectorAll('#vocab-panel .vt-tabs [role="tab"]')].some((t) => t.textContent === 'Family'), { timeout: 10_000, message: 'the Family tab' });
  const found = {};
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-tabs [role="tab"]')].map((t) => t.textContent));
  assert.ok(tabs.includes('Family'), `pasar has a Family tab (${tabs})`);
  for (const tab of tabs) {
    await page.clickButton(tab, { within: '#vocab-panel .vt-tabs' });
    await page.settled({ atLeast: 800 });
    found[tab] = await page.evaluate(boxesInside);
  }
  // Family, with a word on the card over the parts: the card fits its text.
  await page.clickButton('Family', { within: '#vocab-panel .vt-tabs' });
  await showFamilyGroup(page, 'Not in this book');
  const [word] = await wordsInCircles(page);
  assert.ok(await pressWordOfFamily(page, word), `${word} in the circles`);
  await page.settled({ atLeast: 600 });
  found['Family, a word pressed'] = await page.evaluate(boxesInside);
  await shot(page, 'pasar-family-word');
  const left = Object.entries(found).filter(([, boxes]) => boxes.length > 0);
  assert.deepEqual(left, [], 'no box inside the page hides content behind its own scroll');
}
