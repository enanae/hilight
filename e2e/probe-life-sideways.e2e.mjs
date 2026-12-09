/** Probe (situation 1): Vocabulary on a phone held sideways, with the well-used reader. Prints PROBE lines. */
export const onlyWhenNamed = true;
import { setTimeout as sleep } from 'node:timers/promises';
import { openFullReader, openPlace, settle } from './lib/full-reader.mjs';

async function vocabSideways(ctx, size) {
  const page = await openFullReader(ctx, size);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  const info = () => page.evaluate(() => {
    const at = (x, y) => { const h = document.elementFromPoint(x, y); return h ? (h.getAttribute('aria-label') || h.textContent || h.className).toString().trim().slice(0, 30) : null; };
    const chain = [];
    for (let el = document.querySelector('.vocab-search'); el; el = el.parentElement) {
      const s = getComputedStyle(el);
      if (el.scrollTop || /(auto|scroll|hidden)/.test(s.overflowY)) chain.push(`${el.id || el.className.toString().split(' ')[0]} top=${el.scrollTop} ${s.overflowY} ${el.scrollHeight}/${el.clientHeight}`);
    }
    const tabs = document.querySelector('#vocab-panel [role="tab"]')?.getBoundingClientRect();
    const all = [...document.querySelectorAll('#vocab-panel button')].find((b) => b.getAttribute('aria-label')?.startsWith('All') || b.textContent.trim() === 'All');
    const closes = [...document.querySelectorAll('button')].filter((b) => /^Close$/.test((b.getAttribute('aria-label') || b.textContent).trim()) && b.getClientRects().length).map((b) => { const r = b.getBoundingClientRect(); return `${b.closest('[id]')?.id} ${Math.round(r.left)},${Math.round(r.top)} hit=${at(r.left + r.width / 2, r.top + r.height / 2)}`; });
    return { winScrollY: scrollY, tabsTop: tabs && Math.round(tabs.top), allTop: all && Math.round(all.getBoundingClientRect().top), chain, closes, bottomLeft: at(100, innerHeight - 10), bottomRight: at(innerWidth - 100, innerHeight - 10) };
  });
  const before = await info();
  // A finger drawn up the left column, then down.
  await page.touch('touchStart', [{ x: 200, y: 300 }]);
  for (let i = 1; i <= 8; i++) { await page.touch('touchMove', [{ x: 200, y: 300 - i * 25 }]); await sleep(16); }
  await page.touch('touchEnd', []);
  await settle(page, 500);
  const afterUp = await info();
  console.log('PROBE', JSON.stringify({ size, before, afterUp }, null, 1));
  await page.screenshot(`/tmp/probe-shots/vocab-sideways-${size.width}-after.png`);
  await page.key('Escape');
  await settle(page, 400);
  console.log('PROBE after Escape: vocab open?', await page.evaluate(() => !!document.querySelector('#vocab-panel.open')));
}
export async function vocab812(ctx) { await vocabSideways(ctx, { width: 812, height: 375, mobile: true }); }
export async function vocab667(ctx) { await vocabSideways(ctx, { width: 667, height: 375, mobile: true }); }
