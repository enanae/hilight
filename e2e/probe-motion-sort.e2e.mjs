/**
 * Motion probe: why Sort's arrival is lost (the dialog per frame: same element or a new one, its classes, its
 * animations), and what the word sheet does after a level press at its whole height.
 */
export const onlyWhenNamed = true;
export const timeouts = { sortArrival: 180_000 };

import { setMotion, log, wait } from './probe-motion-lib.mjs';
import { openFullReader, PHONE, settle } from './lib/full-reader.mjs';

export async function sortArrival(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await setMotion(page, false);
  await page.openDesk();
  await settle(page, 400);
  await page.evaluate(() => {
    const out = [];
    window.__sortProbe = out;
    let n = 0;
    const ids = new WeakMap();
    const t0 = performance.now();
    const tick = () => {
      if (window.__sortProbe !== out) return;
      const d = document.querySelector('dialog[open]:not(.leaving)');
      if (d && !ids.has(d)) ids.set(d, ++n);
      const r = d?.getBoundingClientRect();
      out.push(d ? `${Math.round(performance.now() - t0)}:#${ids.get(d)} ${d.className.replace(/modal|frame-page|frame /g, '').trim()} top${Math.round(r.top)} h${Math.round(r.height)} anim[${d.getAnimations().map((a) => `${a.animationName ?? 'js'}@${Math.round(a.currentTime ?? -1)}`).join(',')}]` : `${Math.round(performance.now() - t0)}:-`);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.clickButton('Sort words', { within: '#desk' });
  await wait(900);
  const frames = await page.evaluate(() => {
    const f = window.__sortProbe;
    window.__sortProbe = null;
    return f;
  });
  log('sort arrival', '\n  ' + frames.slice(0, 30).join('\n  '));
}

export async function wordSheetAfterALevel(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812 });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 600 });
  await setMotion(page, false);
  const w = await page.wordRect('casa', 0, { scroll: true });
  await page.click(w.x, w.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  await settle(page, 500);
  await page.wholeSheet();
  const state = () =>
    page.evaluate(() => {
      const p = window.__e2e.popup();
      const r = p?.getBoundingClientRect();
      return { label: window.__e2e.popupLabel(), top: r && Math.round(r.top), focusWord: document.activeElement?.textContent?.slice(0, 20), lowClass: !!p?.querySelector('.word-panel-low'), cls: p?.className };
    });
  log('word sheet before Known', JSON.stringify(await state()));
  const known = await page.buttonCenter('Known', { within: '.hl-popup' });
  await page.click(known.x, known.y);
  for (const ms of [0, 50, 150, 400]) {
    await wait(ms);
    log(`word sheet after Known +${ms}`, JSON.stringify(await state()));
  }
  const buttons = await page.evaluate(() => [...document.querySelectorAll('.message-line button')].map((b) => b.getAttribute('aria-label') || b.textContent.trim()));
  log('message line buttons', JSON.stringify(buttons));
}
