/**
 * A measuring run, not a test: marking a word with a level on a phone (touch, motion on, processor slowed 4×) while
 * the word panel moves on, in a short chapter and in a 30,000-word one. For each mark it prints the gaps between the
 * frames drawn in the 600 ms after the press, the long frames and what ran in them, and, frame by frame, how far the
 * marked word's knock (its `top`) and its drawn mark had got. Not part of a full run (onlyWhenNamed):
 *   node e2e/run.mjs --files=mark-probe.e2e.mjs
 * Thread "Smooth the word-marking animation", 10 Dec 2026.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const knownDefects = {};
export const onlyWhenNamed = true;
export const timeouts = { phoneMarkInALongChapter: 300_000 };

const SLOWER = Number(process.env.PROBE_SLOWER ?? 4);
const MARKS = 4;

const BUILD = join(dirname(fileURLToPath(import.meta.url)), '.artifacts', 'build');
const maps = new Map();
let traceMapping = null;

/** "file.js:charPosition" or a profiler frame, as a place in the sources: "word-mode.ts:330 knock". */
function placeOf(file, line, column) {
  if (!maps.has(file)) {
    const path = join(BUILD, 'assets', `${file}.map`);
    maps.set(file, existsSync(path) ? { map: new traceMapping.TraceMap(readFileSync(path, 'utf8')), text: readFileSync(join(BUILD, 'assets', file), 'utf8') } : null);
  }
  const got = maps.get(file);
  if (!got) return `${file}:${line}:${column}`;
  const found = traceMapping.originalPositionFor(got.map, { line, column });
  return found?.source ? `${found.source.split('/').pop()}:${found.line} ${found.name ?? ''}`.trim() : `${file}:${line}:${column}`;
}
function placeOfChar(file, char) {
  if (!maps.has(file)) placeOf(file, 1, 0);
  const got = maps.get(file);
  if (!got) return `${file}@${char}`;
  const before = got.text.slice(0, char);
  const line = before.split('\n').length;
  return placeOf(file, line, char - before.lastIndexOf('\n') - 1);
}

async function openAt(ctx, book, chapter) {
  const page = await ctx.newPage({ motion: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.openBook(book);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { timeout: 30_000, message: 'the book' });
  if (chapter) {
    await page.openPlace('Contents');
    await sleep(1000);
    const entry = await page.waitFor((name) => window.__e2e.button(name, '#toc-panel') && window.__e2e.rect(window.__e2e.button(name, '#toc-panel')), { message: 'the contents entry' }, chapter);
    await page.click(entry.x, entry.y);
    await page.waitFor(() => !window.__e2e.busy() && window.__e2e.root()?.querySelector('#larga'), { timeout: 60_000, message: 'the long section' });
    if (await page.evaluate(() => document.querySelector('#toc-panel.open') !== null)) await page.clickButton('Close', { within: '#footline' });
    await sleep(8000);
  }
  await sleep(1500);
  return page;
}

/** Watch every frame for `ms` after the next press: frame times, long frames, and the marked word's motion per frame. */
const watch = (page, ms) =>
  page.evaluate((ms) => {
    const w = { frames: [], loaf: [], pressed: 0 };
    window.__mark = w;
    const root = window.__e2e.popup()?.getRootNode?.() ?? document;
    const book = () => [...(document.querySelector('#hilight-host, .book-host')?.shadowRoot ?? document).querySelectorAll('.hl-word-knock, .hl-word-drawn, .hl-word-trail')];
    window.addEventListener('pointerdown', () => {
      w.pressed = performance.now();
      const tick = (t) => {
        const s = window.__marked;
        const trail = s?.getRootNode().querySelector('.hl-word-trail');
        const cs = s ? getComputedStyle(s) : null;
        w.frames.push({ t: t - w.pressed, top: cs?.top, bg: cs?.backgroundSize?.slice(0, 24), cls: s ? [...s.classList].filter((c) => c.startsWith('hl-word-')).join(' ') : '', knocked: s?.getRootNode().querySelector('.hl-word-knock')?.textContent ?? null, same: s?.getRootNode().querySelector('.hl-word-knock') === s, trail: trail ? getComputedStyle(trail.querySelector('svg') ?? trail).opacity : null });
        if (t - w.pressed < ms) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { capture: true, once: true });
    w.obs = new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        w.loaf.push({
          at: Math.round(e.startTime - w.pressed),
          d: Math.round(e.duration),
          render: e.renderStart ? Math.round(e.startTime + e.duration - e.renderStart) : 0,
          style: e.styleAndLayoutStart ? Math.round(e.startTime + e.duration - e.styleAndLayoutStart) : 0,
          scripts: e.scripts.map((s) => ({ file: (s.sourceURL || '').split('/').pop(), char: s.sourceCharPosition, invoker: s.invoker, d: Math.round(s.duration), forced: Math.round(s.forcedStyleAndLayoutDuration) })),
        });
    });
    w.obs.observe({ type: 'long-animation-frame' });
  }, ms);

async function markOnce(page, label) {
  traceMapping ??= await import('@jridgewell/trace-mapping');
  await watch(page, 600);
  await page.evaluate(() => {
    const name = window.__e2e.labelOf(window.__e2e.popup()).replace('Definition of ', '');
    const fill = window.__e2e.words()[0].getRootNode().querySelector('.hl-word-fill:not(.hl-word-trail)')?.getBoundingClientRect();
    const middle = (r) => [r.left + r.width / 2, r.top + r.height / 2];
    const [fx, fy] = middle(fill);
    window.__marked = window.__e2e.words().filter((s) => s.textContent === name).sort((a, b) => {
      const [ax, ay] = middle(a.getBoundingClientRect());
      const [bx, by] = middle(b.getBoundingClientRect());
      return Math.hypot(ax - fx, ay - fy) - Math.hypot(bx - fx, by - fy);
    })[0];
  });
  if (process.env.PROBE_PROFILE) {
    await page.session.send('Profiler.enable');
    await page.session.send('Profiler.setSamplingInterval', { interval: 200 });
    await page.session.send('Profiler.start');
  }
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  if (process.env.PROBE_READS) await page.evaluate(() => {
    const reads = (window.__reads = []);
    const wrap = (proto, name, isGetter) => {
      const d = Object.getOwnPropertyDescriptor(proto, name);
      const orig = isGetter ? d.get : d.value;
      const timed = function (...a) {
        const t = performance.now();
        const r = orig.apply(this, a);
        const ms = performance.now() - t;
        if (ms > 1 && window.__readsOn) reads.push({ name, ms: Math.round(ms * 10) / 10, stack: new Error().stack.split('\n').slice(2, 7).map((l) => l.trim().replace(/^at /, '')).join(' < ') });
        return r;
      };
      Object.defineProperty(proto, name, isGetter ? { ...d, get: timed } : { ...d, value: timed });
    };
    if (!window.__wrapped) {
      window.__wrapped = true;
      wrap(Element.prototype, 'getBoundingClientRect');
      wrap(Element.prototype, 'getClientRects');
      wrap(Range.prototype, 'getBoundingClientRect');
      wrap(Range.prototype, 'getClientRects');
      wrap(Document.prototype, 'elementFromPoint');
      wrap(ShadowRoot.prototype, 'elementFromPoint');
      wrap(HTMLElement.prototype, 'offsetWidth', true);
      wrap(HTMLElement.prototype, 'offsetHeight', true);
      wrap(HTMLElement.prototype, 'offsetTop', true);
      wrap(Element.prototype, 'scrollTop', true);
      wrap(Element.prototype, 'clientHeight', true);
      wrap(Element.prototype, 'clientWidth', true);
      wrap(window, 'getComputedStyle');
    }
    window.__readsOn = true;
  });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  await page.click(learning.x, learning.y);
  await sleep(600 * Math.max(1, SLOWER / 2) + 400);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (process.env.PROBE_PROFILE) {
    const { profile } = await page.session.send('Profiler.stop');
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const parent = new Map();
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const incl = new Map();
    profile.samples.forEach((id, i) => {
      const seen = new Set();
      for (let at = id; at !== undefined; at = parent.get(at)) {
        const f = byId.get(at).callFrame;
        const file = f.url.split('/').pop();
        const key = f.url.includes('/assets/') ? placeOf(file, f.lineNumber + 1, f.columnNumber) : f.functionName;
        if (!key || seen.has(key) || key.startsWith('(idle)') || key === '(program)') continue;
        seen.add(key);
        incl.set(key, (incl.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
      }
    });
    console.log(`  PROFILE (inclusive, slowed): ${[...incl].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `${Math.round(v)} ${k}`).join(' | ')}`);
  }
  const w = await page.evaluate(() => {
    const w = window.__mark;
    w.obs.disconnect();
    return { frames: w.frames, loaf: w.loaf.filter((l) => l.at > -50 && l.at < 700) };
  });
  if (process.env.PROBE_READS) {
    const reads = await page.evaluate(() => { window.__readsOn = false; return window.__reads.splice(0); });
    for (const r of reads.slice(0, 12)) console.log(`  READ ${r.ms} ms ${r.name} ← ${r.stack}`);
  }
  const gaps = w.frames.slice(1).map((f, i) => Math.round(f.t - w.frames[i].t));
  console.log(`PROBE ${label}: first frame ${Math.round(w.frames[0]?.t ?? -1)} ms after press; gaps ${gaps.join(' ')}`);
  console.log(`  marked ${await page.evaluate(() => window.__marked?.textContent)}; knocked ${[...new Set(w.frames.map((f) => f.knocked && `${f.knocked}${f.same ? '' : ' (another copy)'}`).filter(Boolean))].join(', ')}`);
  console.log(`  motion: ${w.frames.map((f) => `${Math.round(f.t)}:${f.top ?? '-'}${f.cls.includes('drawn') ? '/' + f.bg.split(' ')[0] : ''}${f.trail ? '/t' + (+f.trail).toFixed(2) : ''}`).join(' | ')}`);
  for (const l of w.loaf) console.log(`  long frame at ${l.at} ms: ${l.d} ms (render ${l.render}, style+layout ${l.style}) ${l.scripts.map((x) => `${x.invoker} → ${placeOfChar(x.file, x.char)} ${x.d}ms forced ${x.forced}`).join('; ')}`);
  await sleep(300);
}

async function markSeveral(ctx, page, name, word) {
  const rect = await page.wordRect(word, 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the panel' });
  await sleep(800);
  for (let i = 0; i < MARKS; i++) await markOnce(page, `${name} #${i + 1}`);
}

export async function phoneMarkInAShortChapter(ctx) {
  const page = await openAt(ctx, ctx.books.spanish);
  await markSeveral(ctx, page, 'short chapter', 'vivía');
}

export async function phoneMarkInALongChapter(ctx) {
  const page = await openAt(ctx, ctx.books.large, 'La parte larga');
  const word = await page.evaluate(() => window.__e2e.words().find((s) => window.__e2e.inView(s) && s.dataset.word && s.textContent.length > 3)?.textContent);
  await markSeveral(ctx, page, 'long chapter', word);
}
