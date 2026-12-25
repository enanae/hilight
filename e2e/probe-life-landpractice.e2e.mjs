/** Probe: landscape:practiceAnswersAreOnScreenSideways with the choice scrolled into view first, as a reader would. */
export const onlyWhenNamed = true;
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { chooseDueOrNew } from './lib/practice-start.mjs';
export async function practiceSidewaysWithScroll(ctx) {
  const page = await ctx.newPage({ width: 814, height: 380 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['casa', 'hablaba', 'río']) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', {}, word);
  }
  await page.tapOutsidePopup().catch(() => {});
  await page.openDesk();
  await page.clickButton('Practice', { within: '#desk', partial: true });
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'));
  const hit = await page.evaluate(() => {
    const b = window.__e2e.button('Words due today', document, true);
    const r = b.getBoundingClientRect();
    const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { centre: Math.round(r.top + r.height / 2), hit: h.className || h.tagName, inside: b.contains(h) };
  });
  console.log('PROBE centre of the choice', JSON.stringify(hit));
  const max = await page.evaluate(async () => {
    const b = window.__e2e.button('Words due today', document, true);
    let sc = b.parentElement;
    while (sc && !(/(auto|scroll)/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
    if (!sc) return 'no scroller';
    sc.scrollTop = sc.scrollHeight;
    await new Promise((r) => setTimeout(r, 300));
    const r = b.getBoundingClientRect();
    const bar = document.querySelector('.practice-actions').getBoundingClientRect();
    const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { scroller: sc.className, scrollTop: sc.scrollTop, choice: [Math.round(r.top), Math.round(r.bottom)], barTop: Math.round(bar.top), centreHits: b.contains(h) };
  });
  console.log('PROBE scrolled to the end', JSON.stringify(max));
  mkdirSync('/tmp/probe-shots', { recursive: true });
  await page.screenshot('/tmp/probe-shots/land-practice-scrolled.png');
  await chooseDueOrNew(page);
  // Since PR 516, with a book open the warm-up is chosen first ("Warm up with 3 words"), as in landscape.e2e.mjs.
  await page.clickButton('with 3 words', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a card' });
  console.log('PROBE started with 3 words after scrolling the choice into view');
}
