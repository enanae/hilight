import { RecordedDictionary } from './lib/recorded-dictionary.mjs';
export const onlyWhenNamed = true;
export const knownDefects = {};
const DICT = new URL('../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;
const GERMAN = new URL('../public/starters/de.epub', import.meta.url).pathname;
const PHONE = { width: 375, height: 812, formTables: 'real', motion: true };
const LAPTOP = { width: 1280, height: 800, mobile: false, formTables: 'real', motion: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  page.answerOutside(new RecordedDictionary(DICT).answerer());
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'));
  await page.openBook(GERMAN, { timeout: 60_000 });
  await page.settled({ atLeast: 1000 });
  await page.openPlace("Contents");
  await page.settled({ atLeast: 500 });
  await page.evaluate(() => [...document.querySelectorAll("#toc-panel li")].filter((r) => r.textContent.includes("Simbegwire")).at(-1).scrollIntoView({ block: "center" }));
  await page.settled({ atLeast: 300 });
  await page.goToChapter("Simbegwire");
  await page.settled({ atLeast: 1000 });
  return page;
}
/** Every frame: time, book scroll, panel top. */
async function record(page, action, ms = 900) {
  await page.evaluate(() => {
    const f = (window.__f = []);
    const t0 = performance.now();
    const tick = (t) => {
      if (window.__f !== f) return;
      const p = document.querySelector('.hl-popup');
      const b = p?.getBoundingClientRect();
      f.push([Math.round(t - t0), +window.__e2e.scroller().scrollTop.toFixed(1), b ? +b.top.toFixed(1) : null]);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return new Promise((ok) => setTimeout(ok, 60));
  });
  await action();
  await sleep(ms);
  return page.evaluate(() => { const f = window.__f; window.__f = null; return f; });
}
/** How a value went from start to end: its distance, frames it moved in, biggest single step, time to half and to the end. */
function describe(f, i) {
  const v = f.filter((r) => r[i] !== null && !Number.isNaN(r[i])).map((r) => [r[0], r[i]]);
  const moves = v.slice(1).map((r, k) => [r[0], r[1] - v[k][1], r[0] - v[k][0]]).filter((m) => Math.abs(m[1]) > 0.4);
  if (!moves.length) return 'still';
  const total = v.at(-1)[1] - v[0][1];
  const big = moves.reduce((a, b) => (Math.abs(b[1]) > Math.abs(a[1]) ? b : a));
  const start = moves[0][0] - moves[0][2];
  let done = 0;
  const path = moves.reduce((s, m) => s + Math.abs(m[1]), 0);
  let half = null;
  for (const m of moves) { done += Math.abs(m[1]); if (half === null && done >= path / 2) half = m[0] - start; }
  return `moved ${Math.round(total)} (path ${Math.round(path)}) in ${moves.length} frames, ${moves.at(-1)[0] - start} ms, half by ${half} ms, biggest frame ${Math.round(Math.abs(big[1]))}px=${Math.round((100 * Math.abs(big[1])) / path)}% | ${moves.slice(0, 14).map((m) => Math.round(m[1])).join(' ')}`;
}
const say = (name, f) => { console.log(`PROBE ${name}\n   book:  ${describe(f, 1)}\n   panel: ${describe(f, 2)}`); };

/** Scroll so that the word at `index` has its top at `top`, and give its middle. */
const put = (page, index, top) => page.evaluate((i, top) => {
  const w = window.__e2e.words()[i];
  w.scrollIntoView({ block: 'start', behavior: 'instant' });
  window.__e2e.scroller().scrollBy({ top: w.getBoundingClientRect().top - top, behavior: 'instant' });
  return window.__e2e.rect(w);
}, index, top);

async function closePanel(page) { await page.key('Escape'); await page.settled({ atLeast: 500 }); }

export async function phoneWord(ctx) {
  const page = await openBook(ctx, PHONE);
  let at = await put(page, 150, 700);
  await page.settled({ atLeast: 400 });
  say('phone: tap a word low on the screen, first time', await record(page, () => page.click(at.x, at.y)));
  await closePanel(page);
  at = await put(page, 150, 700); await page.settled({ atLeast: 400 });
  say('phone: tap a word low on the screen, second time', await record(page, () => page.click(at.x, at.y)));
  const next = await page.buttonCenter('Next word', { within: '.hl-popup' });
  let n = 0;
  for (let k = 0; k < 14 && n < 3; k++) {
    const f = await record(page, () => page.click(next.x, next.y), 700);
    if (describe(f, 1) !== 'still') { n++; say('phone: Next word, line behind the panel', f); }
  }
  say('phone: 10 quick presses of Next word, 130 ms apart', await record(page, async () => { for (let k = 0; k < 10; k++) { await page.touch('touchStart', [next]); await sleep(20); await page.touch('touchEnd', []); await sleep(110); } }));
  await page.evaluate(() => window.__e2e.scroller().scrollBy({ top: 1500, behavior: 'instant' }));
  await page.settled({ atLeast: 400 });
  say('phone: Next word when I had scrolled two screens on', await record(page, () => page.click(next.x, next.y)));
  await page.evaluate(() => window.__e2e.scroller().scrollBy({ top: 1500, behavior: 'instant' }));
  await page.settled({ atLeast: 400 });
  const back = await page.buttonCenter('Previous word', { within: '.hl-popup' });
  if (back) say('phone: Previous word when scrolled away', await record(page, () => page.click(back.x, back.y)));
}

const openWord = (page) => page.evaluate(() => { const w = window.__e2e.openWord(); return w ? `${w.textContent}@${Math.round(w.getBoundingClientRect().top)}` : 'none'; });
export async function laptopKeys(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const at = await put(page, 150, 700);
  await page.settled({ atLeast: 400 });
  say('laptop: open a word low on the screen', await record(page, () => page.rightClick(at.x, at.y)));
  let n = 0;
  for (let k = 0; k < 45 && n < 2; k++) {
    const was = await openWord(page);
    const f = await record(page, () => page.key('n'), 200);
    if (k < 3) console.log(was, '->', await openWord(page));
    if (describe(f, 1) !== 'still') { n++; say(`laptop: N key ${was} -> ${await openWord(page)}`, f); }
  }
  await page.evaluate(() => window.__e2e.scroller().scrollBy({ top: 900, behavior: 'instant' }));
  await page.settled({ atLeast: 400 });
  const was = await openWord(page);
  say(`laptop: N when scrolled away, from ${was}`, await record(page, () => page.key('n')));
  console.log(await openWord(page));
  await page.key('Escape'); await page.settled({ atLeast: 300 });
  await page.evaluate(() => window.__e2e.scroller().scrollTo({ top: 0, behavior: 'instant' }));
  say('laptop: Space, one screen on', await record(page, () => page.key(' ')));
  say('laptop: Page Down', await record(page, () => page.key('PageDown')));
}
export async function laptopCard(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const at = await put(page, 150, 400);
  await page.settled({ atLeast: 400 });
  await page.rightClick(at.x, at.y);
  await page.settled({ atLeast: 600 });
  let n = 0;
  for (let k = 0; k < 30 && n < 3; k++) {
    const next = await page.buttonCenter('Next word', { within: '.hl-popup' });
    if (!next) { console.log('no Next'); break; }
    const f = await record(page, () => page.click(next.x, next.y), 200);
    if (describe(f, 1) !== 'still') { n++; say('laptop: click Next word on the card', f); }
  }
  const t = await page.buttonCenter('Translate the sentence', { within: '.hl-popup', partial: true });
  if (t) say('laptop: Translate the sentence', await record(page, () => page.click(t.x, t.y)));
}
