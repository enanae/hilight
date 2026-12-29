/** Records where things stand in every frame while something moves, and says how they moved. For measuring runs (motion-probe-*.e2e.mjs). */
import { RecordedDictionary } from './recorded-dictionary.mjs';
const DICT = new URL('../../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;
const GERMAN = new URL('../../public/starters/de.epub', import.meta.url).pathname;
export const PHONE = { width: 375, height: 812, formTables: 'real', motion: true };
export const LAPTOP = { width: 1280, height: 800, mobile: false, formTables: 'real', motion: true };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function openStory(ctx, size) {
  const page = await ctx.newPage(size);
  page.answerOutside(new RecordedDictionary(DICT).answerer());
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'));
  await page.openBook(GERMAN, { timeout: 60_000 });
  await page.settled({ atLeast: 800 });
  await page.openPlace('Contents');
  await page.settled({ atLeast: 400 });
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel li')].filter((r) => r.textContent.includes('Simbegwire')).at(-1).scrollIntoView({ block: 'center' }));
  await page.settled({ atLeast: 200 });
  await page.goToChapter('Simbegwire');
  await page.settled({ atLeast: 800 });
  return page;
}
/** what: { name: [selector, 'top'|'left'|'height'|'opacity'] }; 'book' is always how far the book is scrolled. */
export async function record(page, what, action, ms = 800) {
  await page.evaluate((what) => {
    const f = (window.__f = []);
    const t0 = performance.now();
    const read = () => {
      const row = [performance.now() - t0, window.__e2e.scroller()?.scrollTop ?? 0];
      for (const [sel, prop] of Object.values(what)) {
        const el = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden');
        row.push(!el ? null : prop === 'opacity' ? Number(getComputedStyle(el).opacity) * 100 : el.getBoundingClientRect()[prop]);
      }
      f.push(row);
    };
    const tick = () => { if (window.__f !== f) return; read(); requestAnimationFrame(tick); };
    read();
    requestAnimationFrame(tick);
    return new Promise((ok) => setTimeout(ok, 60));
  }, what);
  await action();
  await sleep(ms);
  const rows = await page.evaluate(() => { const f = window.__f; window.__f = null; return f; });
  return Object.fromEntries(['book', ...Object.keys(what)].map((n, i) => [n, rows.map((r) => [r[0], r[i + 1]])]));
}
/** The distinct values passed through, with the frame's time: "0:812 17:640 …"; long runs are thinned. */
export function trace(series) {
  const out = [];
  let was;
  for (const [t, v] of series) { const r = v === null ? 'gone' : Math.round(v); if (r !== was) out.push(`${Math.round(t)}:${r}`); was = r; }
  return out.length < 2 ? `still ${out[0] ?? ''}` : out.length > 26 ? [...out.slice(0, 18), '…', ...out.slice(-6)].join(' ') : out.join(' ');
}
export const say = (name, r) => console.log(`PROBE ${name}\n` + Object.entries(r).map(([n, s]) => `   ${n}: ${trace(s)}`).join('\n'));
export const rectOf = (page, sel) => page.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length); return e ? window.__e2e.rect(e) : null; }, sel);
/** A finger from a point by (dx, dy) in even steps of a frame; `lift` false keeps it down. */
export async function finger(page, x, y, dx, dy, { steps = 10, lift = true, rest = 0 } = {}) {
  await page.touch('touchStart', [{ x, y }]);
  for (let i = 1; i <= steps; i++) { await sleep(16); await page.touch('touchMove', [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps }]); }
  if (rest) await sleep(rest);
  if (lift) await page.touch('touchEnd', []);
}
/** Runs each step by itself, so that one that cannot be reached does not hide the others. */
export async function step(name, run) { try { await run(); } catch (e) { console.log(`PROBE ${name}: NOT REACHED ${e.message.split('\n')[0]}`); } }
