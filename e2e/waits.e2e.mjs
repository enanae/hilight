/**
 * Waits (story 23.1): how long the reader waits for an answer, and how far
 * the layout shifts while it waits. Measures only; the assertions are loose
 * sanity bounds so that a slow machine does not fail the run.
 *
 * Run alone with `npm run e2e -- waits`. Set WAITS_OUT to a file path to also
 * get one JSON line per wait (all raw numbers, what was shown).
 *
 * "Phone" tests: 375x812, CPU slowed 4x (Emulation.setCPUThrottlingRate) and
 * slow 4G (400 ms latency, 1.6 Mbit/s down, 750 kbit/s up). "Desktop" tests:
 * 1280x800, no throttling, the baseline for items 2, 4 and 6.
 *
 * For every wait, times are in ms from the user action, measured in the page:
 *   feedback  the first frame showing any change after the action: a pressed
 *             style on what was touched, a DOM change anywhere (also in the
 *             book's shadow root), the named frame (popup, dialog) or, for a
 *             page load, the first contentful paint.
 *   frame     the first frame of the thing that answers (popup, dialog, panel);
 *             for the 30,000-word section, its first screenful with words marked.
 *   done      the first frame with the final content.
 *   shift     the largest movement in px of stable elements (bars, scroller,
 *             popup) between the feedback frame and 600 ms after done: the
 *             range of their top, left and height. Elements that appear
 *             later cannot shift and are not counted.
 *   ls        the largest move of any node reported by the browser's
 *             layout-shift entries over the same time, in px.
 * A tap's times start at the finger landing (the driver holds it 30 ms before
 * lifting); a long press is measured from the finger landing too, less the
 * 500 ms hold where marked. "shown" is the sequence of screen states seen.
 */
import assert from 'node:assert/strict';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { LARGE_WORDS, SPANISH_CHAPTER_ONE } from './fixtures/books.mjs';
import { zipStored } from './fixtures/zip.mjs';
import { openCopies, openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, label: 'phone' };
const DESKTOP = { width: 1280, height: 800, label: 'desktop' };
const HOLD_MS = 500;

// ─── The probe, run in the page ────────────────────────────────────────

const PROBE = String.raw`(() => {
  const vis = (el) => !!el && window.__e2e.visible(el);
  /** A short signature of what the screen shows now. */
  window.__wstate = () => {
    const h = window.__e2e;
    const out = [];
    if (vis(document.querySelector('.app-header'))) out.push('hdr');
    if (vis(document.querySelector('#footline .footline-row'))) out.push('bar');
    if (vis(document.querySelector('#upload-area'))) out.push('start');
    const root = h.root();
    if (root?.querySelector('.hl-word')) out.push('text[' + (root.querySelector('h2')?.textContent ?? '').trim().slice(0, 14) + ']');
    if (h.busy()) out.push('spinner');
    for (const id of ['toc-panel', 'vocab-panel', 'text-sheet']) if (document.querySelector('#' + id + '.open')) out.push(id);
    const dialog = document.querySelector('dialog[open]');
    if (dialog) out.push('dialog[' + (dialog.querySelector('h1, h2')?.textContent ?? '').trim().slice(0, 14) + ']');
    const popup = h.popup();
    if (popup) out.push('popup[' + (popup.querySelector('.hl-popup-loading') ? 'looking-up' : popup.textContent.replace(/\s+/g, ' ').trim().slice(0, 24)) + ']');
    const toast = document.querySelector('.toast-area')?.textContent?.replace(/\s+/g, ' ').trim();
    if (toast) out.push('toast[' + toast.slice(0, 30) + ']');
    return out.join('+') || 'blank';
  };

  window.__wprobe = (cfg) => {
    const mk = (src) => (src ? new Function('return (' + src + ')()') : null);
    const frameFn = mk(cfg.frame);
    const doneFn = mk(cfg.done);
    const stateFn = cfg.state ? mk(cfg.state) : window.__wstate;
    const tracked = (cfg.tracked ?? []).map((t) => ({ name: t.name, get: mk(t.get), count: t.count !== false }));
    const settle = cfg.settle ?? 600;
    const limit = cfg.limit ?? 40000;
    const safe = (fn) => { try { return fn(); } catch { return false; } };

    const P = { nav: !!cfg.nav, t0: cfg.nav ? 0 : null, anyChange: null, pressed: null, frame: null, done: null, fp: null, fcp: null, lcp: null, load: null,
      maxGap: 0, timeline: [], changes: [], keys: [], tracked: {}, shiftPx: null, lsPx: null, lsTop: [], finished: false, timedOut: false };
    window.__wp = P;
    const pending = {};
    const latch = (name, cond, t) => {
      if (P[name] !== null) return;
      if (pending[name]) P[name] = t;
      else if (cond) pending[name] = true;
    };
    let prevFrame = null, mutAt = null, doneAt = null, pressTarget = null, pressBase = null, lastSig = null;
    const samples = [];
    const ls = [];

    const STYLE = ['backgroundColor', 'color', 'transform', 'opacity', 'boxShadow', 'outlineStyle', 'borderColor', 'filter'];
    const styleOf = (el) => { const s = getComputedStyle(el); return STYLE.map((k) => s[k]).join('|'); };
    const describe = (n) => n.nodeType === 1 ? n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className ? '.' + n.className.split(' ')[0] : '') : '#' + n.nodeName;

    const onEvent = (e) => {
      if (P.t0 !== null || !cfg.event || cfg.event === 'now') return;
      P.t0 = e.timeStamp;
      if (e.type === 'pointerdown') {
        const el = e.composedPath()[0];
        pressTarget = el?.closest?.('button, [role="button"], [role="switch"], a, label, li, input, .hl-word') ?? null;
        if (pressTarget) pressBase = styleOf(pressTarget);
      }
    };
    if (cfg.event && cfg.event !== 'now') addEventListener(cfg.event, onEvent, { capture: true });
    else if (!cfg.nav) P.t0 = performance.now();
    addEventListener('keydown', (e) => { if (P.t0 !== null) P.keys.push(Math.round(e.timeStamp - P.t0)); }, { capture: true });
    if (cfg.nav) addEventListener('load', () => { P.load = performance.now(); }, { once: true });

    const mo = new MutationObserver((records) => {
      if (P.t0 === null || performance.now() < P.t0) return;
      if (mutAt === null) mutAt = performance.now();
      for (const r of records) {
        if (P.changes.length >= 3) break;
        P.changes.push(r.type + ':' + describe(r.target) + (r.attributeName ? '@' + r.attributeName : ''));
      }
    });
    const opts = { childList: true, subtree: true, attributes: true, characterData: true };
    mo.observe(document, opts);
    let observedRoot = null;

    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.name === 'first-paint') P.fp = e.startTime;
          if (e.name === 'first-contentful-paint') P.fcp = e.startTime;
        }
      }).observe({ type: 'paint', buffered: true });
      new PerformanceObserver((list) => { for (const e of list.getEntries()) P.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          for (const s of e.sources ?? []) {
            const a = s.previousRect, b = s.currentRect;
            ls.push({ at: e.startTime, px: Math.max(Math.abs(a.top - b.top), Math.abs(a.left - b.left), Math.abs(a.height - b.height)), node: s.node ? describe(s.node) : '?' });
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {}

    const rectOf = (el) => {
      if (!el) return null;
      if (typeof el.getBoundingClientRect === 'function') { const r = el.getBoundingClientRect(); if (r.width === 0 && r.height === 0) return null; return { top: r.top, left: r.left, height: r.height, width: r.width }; }
      return el;
    };

    const finish = () => {
      P.finished = true;
      const times = [P.anyChange, P.pressed, P.frame, cfg.nav ? P.fcp : null].filter((v) => v !== null);
      const start = times.length ? Math.min(...times) : 0;
      let worst = 0;
      for (const t of tracked) {
        const rows = samples.filter((s) => s.t >= start && s.m[t.name]).map((s) => s.m[t.name]);
        if (!rows.length) { P.tracked[t.name] = null; continue; }
        const range = (k) => Math.max(...rows.map((r) => r[k])) - Math.min(...rows.map((r) => r[k]));
        const out = { top: range('top'), left: range('left'), height: range('height'), first: rows[0], last: rows[rows.length - 1] };
        P.tracked[t.name] = out;
        if (t.count) worst = Math.max(worst, out.top, out.left, out.height);
      }
      P.shiftPx = worst;
      const late = ls.filter((e) => P.t0 === null || e.at >= P.t0 + start - 20).sort((a, b) => b.px - a.px);
      P.lsPx = late.length ? late[0].px : 0;
      P.lsTop = late.slice(0, 3);
    };

    const step = () => {
      if (P.finished) return;
      const now = performance.now();
      const root = window.__e2e?.root?.();
      if (root && root !== observedRoot) { mo.observe(root, opts); observedRoot = root; }
      if (P.t0 !== null && now >= P.t0) {
        const t = now - P.t0;
        if (prevFrame !== null) P.maxGap = Math.max(P.maxGap, now - Math.max(prevFrame, P.t0));
        latch('anyChange', mutAt !== null, t);
        if (frameFn) latch('frame', safe(frameFn), t);
        if (pressTarget) latch('pressed', safe(() => styleOf(pressTarget) !== pressBase), t);
        if (P.done === null) { latch('done', safe(doneFn), t); if (P.done !== null) doneAt = now; }
        const sig = safe(stateFn) || 'blank';
        if (sig !== lastSig) { P.timeline.push([Math.round(t), sig]); lastSig = sig; if (P.timeline.length > 40) P.timeline.shift(); }
        const m = {};
        for (const tr of tracked) m[tr.name] = safe(() => rectOf(tr.get()));
        samples.push({ t, m });
        if (doneAt !== null && now - doneAt > settle) return finish();
        if (t > limit) { P.timedOut = true; return finish(); }
      }
      prevFrame = now;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
})();`;

/** Stand-in for Wiktionary requests made by the page: a delay, or a failure as when offline. */
const FETCH_SCRIPT = (delayMs) => `(() => {
  const orig = window.fetch.bind(window);
  window.__fetchDelayMs = ${delayMs};
  window.__failFetch = false;
  window.fetch = (input, init) => {
    const url = String(input && input.url ? input.url : input);
    if (!url.includes('wiktionary.org')) return orig(input, init);
    if (window.__failFetch) return Promise.reject(new TypeError('Failed to fetch'));
    return new Promise((r) => setTimeout(r, window.__fetchDelayMs)).then(() => orig(input, init));
  };
})();`;

// ─── Driver side ──────────────────────────────────────────────────────

const SLOW_4G = { offline: false, latency: 400, downloadThroughput: (1.6 * 1e6) / 8, uploadThroughput: (750 * 1e3) / 8 };
const NO_THROTTLE = { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 };

async function throttle(page, on, { network = true } = {}) {
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: on ? 4 : 1 });
  if (network) await page.session.send('Network.emulateNetworkConditions', on ? SLOW_4G : NO_THROTTLE);
}

/** A page of a size with the probe installed; not yet navigated. */
async function open(ctx, size, { fetchDelay = 0, cacheDisabled = false } = {}) {
  const page = await ctx.newPage({ width: size.width, height: size.height });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: FETCH_SCRIPT(fetchDelay) });
  if (cacheDisabled) await page.session.send('Network.setCacheDisabled', { cacheDisabled: true });
  return page;
}

/** Wait until the service worker controls the page (its files are cached). */
async function untilServiceWorker(page) {
  await page.waitFor(() => !!navigator.serviceWorker?.controller, { timeout: 30_000, message: 'the service worker controls the page' });
}

/** Arm the probe, run the action, wait for the probe to finish; returns its record. */
async function measureAction(page, cfg, action) {
  await page.evaluate((c) => window.__wprobe(c), cfg);
  await action();
  await page.waitFor(() => window.__wp.finished, { timeout: (cfg.limit ?? 40_000) + 30_000, interval: 200, message: 'the probe to finish' });
  return page.evaluate(() => window.__wp);
}

/** Same, but the probe is installed in the next document and measures from the start of the navigation. */
async function measureNavigation(page, cfg, navigate) {
  const { identifier } = await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__wprobe(${JSON.stringify({ ...cfg, nav: true })});`,
  });
  try {
    await navigate();
    await page.waitFor(() => window.__wp?.finished === true, { timeout: (cfg.limit ?? 40_000) + 30_000, interval: 200, message: 'the probe to finish' });
    return await page.evaluate(() => window.__wp);
  } finally {
    await page.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
  }
}

const fn = (f) => f.toString();

/** Press the button (found first, so that finding it is not measured), with the probe armed. */
async function pressButton(page, cfg, name, buttonOptions = {}) {
  const rect = await page.waitFor(
    (n, w, p) => {
      const b = window.__e2e.button(n, w ?? document, p);
      return b ? window.__e2e.rect(b) : null;
    },
    { timeout: 20_000, message: `a visible button named "${name}"` },
    name,
    buttonOptions.within ?? null,
    buttonOptions.partial ?? false,
  );
  return measureAction(page, { event: 'pointerdown', ...cfg }, () => page.click(rect.x, rect.y));
}

// What the table needs from a record.
const ms = (v) => (v === null || v === undefined ? -1 : v);

function record(ctx, size, id, r, { holdMs = 0, extra = {} } = {}) {
  const label = `${size.label} ${id}`;
  const less = (v) => (v === null ? null : Math.max(0, v - holdMs));
  const frame = less(r.frame);
  const done = less(r.done);
  const firsts = (r.nav ? [r.fcp ?? frame] : [r.anyChange, r.pressed, frame]).filter((v) => v !== null && v !== undefined);
  const feedback = firsts.length ? Math.min(...firsts) : null;
  ctx.measure(`${label} | feedback`, ms(feedback));
  if (r.frame !== null || frame !== null) ctx.measure(`${label} | frame`, ms(frame));
  ctx.measure(`${label} | done`, ms(done));
  ctx.measure(`${label} | shift`, r.shiftPx ?? -1, 'px');
  ctx.measure(`${label} | layout-shift entries`, r.lsPx ?? -1, 'px');
  const shown = r.timeline.map(([t, s]) => `${t}ms ${s}`).join(' > ');
  ctx.measure(`${label} | longest gap between frames`, r.maxGap);
  ctx.measure(`${label} | shown`, shown, '');
  const line = {
    wait: id,
    profile: size.label,
    feedback,
    frame,
    done,
    pressed: r.pressed,
    anyChange: r.anyChange,
    firstChanges: r.changes,
    shiftPx: r.shiftPx,
    lsPx: r.lsPx,
    lsTop: r.lsTop,
    tracked: Object.fromEntries(Object.entries(r.tracked).map(([k, v]) => [k, v && { top: v.top, left: v.left, height: v.height, first: v.first?.height, last: v.last?.height }])),
    fp: r.fp,
    fcp: r.fcp,
    lcp: r.lcp,
    load: r.load,
    timeline: r.timeline,
    timedOut: r.timedOut,
    maxGap: r.maxGap,
    keys: r.keys,
    ...extra,
  };
  if (process.env.WAITS_OUT) appendFileSync(process.env.WAITS_OUT, `${JSON.stringify(line)}\n`);
  return { feedback, frame, done };
}

/** A loose sanity bound only: the wait ended, and not absurdly late. */
function sane(what, got, limitMs = 60_000) {
  assert.ok(got.done !== null && !Number.isNaN(got.done), `${what}: never reached the final state`);
  assert.ok(got.done < limitMs, `${what}: took ${Math.round(got.done)} ms`);
}

// ─── Selectors the waits use ─────────────────────────────────────────

const BARS = [
  { name: 'header', get: fn(() => document.querySelector('.app-header')) },
  { name: 'mainArea', get: fn(() => document.querySelector('.main-area')) },
  { name: 'runningHead', get: fn(() => document.querySelector('.running-head-title')) },
  { name: 'footline', get: fn(() => document.querySelector('#footline .footline-row')) },
  { name: 'scroller', get: fn(() => document.querySelector('.epub-scroller')) },
];
const TEXT_SHOWN = fn(() => window.__e2e.words().length > 0 && !window.__e2e.busy());
const TEXT_SHOWN_FAST = fn(() => !!window.__e2e.root()?.querySelector('.hl-word') && !window.__e2e.busy());
const LARGE_SHOWN = fn(() => !!window.__e2e.root()?.querySelector('#larga') && !window.__e2e.busy() && window.__e2e.root().querySelectorAll('.hl-word').length > 25_000);
/** The first screenful of the 30,000-word section is shown with its words marked (the rest may still be being marked). */
const LARGE_FIRST_SCREEN = fn(() => {
  const root = window.__e2e.root();
  if (!root?.querySelector('#larga')) return false;
  const word = root.querySelector('.hl-word');
  return !!word && window.__e2e.inView(word, true);
});
const SCROLL_TOP = { name: 'scrollTop', count: false, get: fn(() => ({ top: window.__e2e.scroller().scrollTop, left: 0, height: 0, width: 0 })) };

async function openFrom(page, path) {
  await page.openBook(path, { timeout: 60_000 });
}

async function showLargeSection(page) {
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.clickButton('La parte larga', { within: '#toc-panel' });
  await page.waitFor(() => window.__e2e.root()?.querySelector('#larga') && !window.__e2e.busy() && window.__e2e.words().length > 25_000, { timeout: 60_000, message: 'the large section' });
}

/** A book whose only section is about 30,000 words. */
function bigFirstBook(ctx) {
  const paragraphs = [];
  let count = 0;
  for (let i = 0; count < LARGE_WORDS; i++) {
    const p = SPANISH_CHAPTER_ONE[i % SPANISH_CHAPTER_ONE.length];
    paragraphs.push(`<p>${p}</p>`);
    count += p.split(/\s+/).length;
  }
  const xhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="es" lang="es"><head><meta charset="UTF-8"/><title>Todo</title></head>
<body><h2 id="larga">Todo en uno</h2>
${paragraphs.join('\n')}
</body></html>`;
  const nav = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="es"><head><meta charset="UTF-8"/><title>Contents</title></head>
<body><nav epub:type="toc" id="toc"><h1>Contents</h1><ol><li><a href="big.xhtml">Todo en uno</a></li></ol></nav></body></html>`;
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="es">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:e2e-es-bigfirst</dc:identifier><dc:title>Un solo capítulo largo</dc:title><dc:creator>Prueba E2E</dc:creator><dc:language>es</dc:language>
    <meta property="dcterms:modified">2026-11-25T00:00:00Z</meta>
  </metadata>
  <manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="s0" href="big.xhtml" media-type="application/xhtml+xml"/></manifest>
  <spine><itemref idref="s0"/></spine>
</package>`;
  const container = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`;
  const path = join(ctx.tempDir('bigfirst'), 'bigfirst.epub');
  writeFileSync(
    path,
    zipStored([
      ['mimetype', 'application/epub+zip'],
      ['META-INF/container.xml', container],
      ['OEBPS/content.opf', opf],
      ['OEBPS/nav.xhtml', nav],
      ['OEBPS/big.xhtml', xhtml],
    ]),
  );
  return path;
}

// ─── 1. Cold start with no stored book ───────────────────────────────

export async function phone1ColdStart(ctx) {
  const page = await open(ctx, PHONE, { cacheDisabled: true });
  await throttle(page, true);
  const r = await measureNavigation(
    page,
    {
      done: fn(() => {
        const b = document.querySelector('#upload-area .upload-browse');
        return !!b && window.__e2e.visible(b) && !!document.querySelector('input[type="file"]');
      }),
      frame: fn(() => window.__e2e.visible(document.querySelector('#upload-area'))),
      tracked: [
        ...BARS.slice(0, 2),
        { name: 'headline', get: fn(() => document.querySelector('.upload-headline')) },
        { name: 'openButton', get: fn(() => document.querySelector('#upload-area .upload-browse')) },
      ],
      limit: 60_000,
    },
    () => page.goto(ctx.appUrl, { timeout: 90_000 }),
  );
  const got = record(ctx, PHONE, '1 cold start, no book (first visit, no cache)', r);
  sane('cold start', got);
}

// ─── 2. Start with a stored book ─────────────────────────────────────

async function restoreWait(ctx, size, throttled) {
  const page = await open(ctx, size, { cacheDisabled: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await untilServiceWorker(page);
  // The place and level writes go to IndexedDB in the background.
  await sleep(600);
  await throttle(page, throttled);
  const r = await measureNavigation(page, { done: TEXT_SHOWN_FAST, frame: fn(() => window.__e2e.visible(document.querySelector('#upload-area')) || !!window.__e2e.root()?.querySelector('.hl-word')), tracked: [...BARS, SCROLL_TOP], limit: 60_000 }, () => page.reload({ timeout: 90_000 }));
  const got = record(ctx, size, '2 start with a stored book (service worker cache warm)', r);
  sane('restore', got);
  return r;
}
export async function phone2Restore(ctx) {
  await restoreWait(ctx, PHONE, true);
}
export async function desktop2Restore(ctx) {
  await restoreWait(ctx, DESKTOP, false);
}

// ─── 3. Opening a book from the file input ───────────────────────────

async function openFileWait(ctx, size, id, path, { warm, done, frame, limit = 60_000 }) {
  const page = await open(ctx, size, { cacheDisabled: !warm });
  if (warm) {
    await page.goto(ctx.appUrl);
    await untilServiceWorker(page);
    await page.reload();
  }
  await page.waitFor(() => !!document.querySelector('#upload-area .upload-browse'), { message: 'the start screen' });
  await throttle(page, true);
  const r = await measureAction(page, { event: 'change', done, frame, tracked: [...BARS, { name: 'startScreen', get: fn(() => document.querySelector('#upload-area')), count: false }], limit }, () =>
    page.setInputFiles('input[type="file"][accept*=".epub"]', [path]),
  );
  const got = record(ctx, size, id, r);
  sane(id, got, limit);
}

export async function phone3OpenSmall(ctx) {
  await openFileWait(ctx, PHONE, '3a open small book (spanish.epub) from the file input, warm', ctx.books.spanish, { warm: true, done: TEXT_SHOWN });
}
export async function phone3OpenLargeFile(ctx) {
  // large.epub: a short first section is shown; the 30,000-word section is item 4.
  await openFileWait(ctx, PHONE, '3b open large.epub (short first section) from the file input, warm', ctx.books.large, { warm: true, done: TEXT_SHOWN });
}
export async function phone3OpenBigSection(ctx) {
  await openFileWait(ctx, PHONE, '3c open a book whose first section has ~30,000 words, warm', bigFirstBook(ctx), {
    warm: true,
    done: fn(() => !!window.__e2e.root()?.querySelector('#larga') && !window.__e2e.busy() && window.__e2e.root().querySelectorAll('.hl-word').length > 25_000),
    frame: LARGE_FIRST_SCREEN,
    limit: 80_000,
  });
}

// ─── 4. Chapter change ───────────────────────────────────────────────

async function chapterWaits(ctx, size, throttled, { large }) {
  const page = await open(ctx, size);
  await page.goto(ctx.appUrl);
  await openFrom(page, large ? ctx.books.large : ctx.books.spanish);
  await throttle(page, throttled);

  if (!large) {
    // Via Contents to the second file.
    await page.openPlace('Contents');
    await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
    const viaContents = await pressButton(
      page,
      { done: fn(() => !!window.__e2e.root()?.querySelector('#cap2') && !window.__e2e.busy()), tracked: [...BARS, SCROLL_TOP] },
      'El puente',
      { within: '#toc-panel' },
    );
    sane('contents', record(ctx, size, '4a chapter change via Contents (small chapter)', viaContents));

    // Back to the start, then the Next chapter button above the text.
    // On a computer Contents is still open beside the page from the jump above (W4).
    await page.goToChapter('La casa del río', { message: 'chapter 1' });
    await page.waitFor(() => !!window.__e2e.root()?.querySelector('#cap1') && !window.__e2e.busy(), { timeout: 30_000, message: 'back in chapter 1' });
    await sleep(500);
    const next = await page.waitFor(
      () => {
        const b = window.__e2e.root()?.querySelector('.hl-start-next');
        if (!b || b.hidden) return null;
        const r = window.__e2e.rect(b);
        return r.width > 0 && r.top >= 0 ? r : null;
      },
      { timeout: 10_000, message: 'the Next chapter button above the text' },
    );
    const viaNext = await measureAction(
      page,
      { event: 'pointerdown', done: fn(() => !!window.__e2e.root()?.querySelector('#cap2') && !window.__e2e.busy()), tracked: [...BARS, SCROLL_TOP] },
      () => page.click(next.x, next.y),
    );
    sane('next', record(ctx, size, '4b chapter change via the Next chapter button (small chapter)', viaNext));
  } else {
    await page.openPlace('Contents');
    await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
    const viaContents = await pressButton(page, { done: LARGE_SHOWN, frame: LARGE_FIRST_SCREEN, tracked: [...BARS, SCROLL_TOP], limit: 80_000 }, 'La parte larga', { within: '#toc-panel' });
    sane('large via contents', record(ctx, size, '4c chapter change via Contents into the 30,000-word section', viaContents), 80_000);
  }
}
export async function phone4Chapters(ctx) {
  await chapterWaits(ctx, PHONE, true, { large: false });
}
export async function phone4LargeChapter(ctx) {
  await chapterWaits(ctx, PHONE, true, { large: true });
}
export async function phone4LargeNext(ctx) {
  // The Next chapter button from the short first section of large.epub into the 30,000-word one.
  const page = await open(ctx, PHONE);
  await page.goto(ctx.appUrl);
  await openFrom(page, ctx.books.large);
  await throttle(page, true);
  await sleep(500);
  const next = await page.waitFor(
    () => {
      const b = window.__e2e.root()?.querySelector('.hl-start-next');
      if (!b || b.hidden) return null;
      const r = window.__e2e.rect(b);
      return r.width > 0 && r.top >= 0 ? r : null;
    },
    { timeout: 10_000, message: 'the Next chapter button above the text' },
  );
  const r = await measureAction(page, { event: 'pointerdown', done: LARGE_SHOWN, frame: LARGE_FIRST_SCREEN, tracked: [...BARS, SCROLL_TOP], limit: 80_000 }, () => page.click(next.x, next.y));
  sane('large via next', record(ctx, PHONE, '4d chapter change via Next chapter into the 30,000-word section', r), 80_000);
}
export async function desktop4Chapters(ctx) {
  await chapterWaits(ctx, DESKTOP, false, { large: false });
}
export async function desktop4LargeChapter(ctx) {
  await chapterWaits(ctx, DESKTOP, false, { large: true });
}

// ─── 5. Definition popup on long press ───────────────────────────────

export async function phone5Popup(ctx) {
  const page = await open(ctx, PHONE, { fetchDelay: 800 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await throttle(page, true);
  const casa = await page.wordRect('casa', 0, { scroll: true });
  const r = await measureAction(
    page,
    {
      event: 'pointerdown',
      frame: fn(() => window.__e2e.popup() !== null),
      done: fn(() => {
        const p = window.__e2e.popup();
        return p !== null && !p.querySelector('.hl-popup-loading') && p.textContent.trim().length > 20;
      }),
      tracked: [
        { name: 'popup', get: fn(() => window.__e2e.popup()) },
        { name: 'word', get: fn(() => window.__e2e.words('casa')[0]) },
        ...BARS.slice(2, 4),
      ],
      settle: 800,
    },
    () => page.longPress(casa.x, casa.y, { ms: 1500 }),
  );
  const heights = r.tracked.popup ? { first: r.tracked.popup.first?.height, last: r.tracked.popup.last?.height, range: r.tracked.popup.height } : null;
  const got = record(ctx, PHONE, '5 definition popup on long press (dictionary delayed 800 ms)', r, { holdMs: HOLD_MS, extra: { popupHeights: heights } });
  ctx.measure('phone 5 definition popup | height Looking up -> final', heights ? `${Math.round(heights.first)} -> ${Math.round(heights.last)} (range ${Math.round(heights.range)})` : 'n/a', 'px');
  sane('popup', got);
}

// ─── 6. First open of dialogs and panels ─────────────────────────────

const OPEN_FIRST = {
  settings: {
    title: '6a first open of Settings',
    start: async (page) => {
      await page.openDesk();
      await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk' });
      return { name: 'Settings', within: '#desk' };
    },
    frame: fn(() => document.querySelector('dialog[open]') !== null),
    // Its tabs and the first tab's rows shown (no length of text: the Reading tab's text shrank under 150 characters
    // with the plainer wording of PR 662, and the open never "finished").
    done: fn(() => {
      const d = document.querySelector('dialog[open]');
      return d !== null && d.querySelectorAll('[role="tab"]').length > 1 && d.textContent.trim().length > 100;
    }),
    tracked: [{ name: 'dialog', get: fn(() => document.querySelector('dialog[open]')) }],
    book: true,
  },
  help: {
    title: '6b first open of Help',
    start: async (page) => {
      await page.openDesk();
      await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk' });
      return { name: 'Help', within: '#desk' };
    },
    frame: fn(() => document.querySelector('dialog[open]') !== null),
    done: fn(() => {
      const d = document.querySelector('dialog[open]');
      return d !== null && d.textContent.length > 300;
    }),
    tracked: [{ name: 'dialog', get: fn(() => document.querySelector('dialog[open]')) }],
    book: true,
  },
  vocab: {
    title: '6c first open of the vocabulary panel',
    start: async (page) => {
      await page.openDesk();
      return { name: 'Vocabulary', within: '#desk' };
    },
    frame: fn(() => document.querySelector('#vocab-panel.open') !== null),
    done: fn(() => {
      const p = document.querySelector('#vocab-panel.open');
      return p !== null && p.querySelector('.vocab-list')?.children.length > 0 && p.querySelector('.vt-share') !== null;
    }),
    tracked: [{ name: 'panel', get: fn(() => document.querySelector('#vocab-panel')) }, { name: 'list', get: fn(() => document.querySelector('#vocab-panel .vocab-list')) }],
    book: true,
  },
  text: {
    title: '6d first open of the Aa (Text) sheet',
    start: async (page) => {
      await page.openDesk();
      return { name: 'Text', within: '#desk' };
    },
    frame: fn(() => document.querySelector('#text-sheet.open') !== null),
    done: fn(() => {
      const s = document.querySelector('#text-sheet.open');
      return s !== null && s.textContent.trim().length > 20;
    }),
    tracked: [{ name: 'sheet', get: fn(() => document.querySelector('#text-sheet')) }],
    book: true,
  },
  toc: {
    title: '6f first open of Contents',
    start: async (page) => {
      await page.openDesk();
      return { name: 'Contents', within: '#desk' };
    },
    frame: fn(() => document.querySelector('#toc-panel.open') !== null),
    done: fn(() => document.querySelector('#toc-panel.open .toc-entry') !== null),
    tracked: [{ name: 'panel', get: fn(() => document.querySelector('#toc-panel')) }],
    book: true,
  },
  sort: {
    title: '6g first open of Sort words',
    start: async (page) => {
      await page.openDesk();
      return { name: 'Sort words', within: '#desk' };
    },
    frame: fn(() => document.querySelector('dialog[open], .sort-column[open]') !== null),
    done: fn(() => (document.querySelector('dialog[open], .sort-column[open]')?.textContent.trim().length ?? 0) > 60 && !document.querySelector('.modal-frame')),
    tracked: [{ name: 'dialog', get: fn(() => document.querySelector('dialog[open], .sort-column[open]')) }],
    book: true,
  },
  practice: {
    title: '6e first open of Practice (from the start screen)',
    // The link is at the foot of the start screen, below the first screen.
    start: async (page) => {
      await page.evaluate(() => document.querySelector('.start-links').scrollIntoView({ block: 'center' }));
      return { name: 'Practice', within: '.start-links' };
    },
    frame: fn(() => document.querySelector('dialog[open]') !== null),
    done: fn(() => (document.querySelector('dialog[open]')?.textContent.trim().length ?? 0) > 30),
    tracked: [{ name: 'dialog', get: fn(() => document.querySelector('dialog[open]')) }],
    book: false,
  },
};

async function firstOpen(ctx, size, throttled, key) {
  const spec = OPEN_FIRST[key];
  const page = await open(ctx, size, { cacheDisabled: true });
  await throttle(page, throttled);
  await page.goto(ctx.appUrl, { timeout: 90_000 });
  await page.waitFor(() => !!document.querySelector('#upload-area .upload-browse'), { timeout: 60_000, message: 'the start screen' });
  if (spec.book) await page.openBook(ctx.books.spanish, { timeout: 90_000 });
  const target = await spec.start(page);
  const fetchedBefore = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.name.endsWith('.js')).length);
  const r = await pressButton(page, { frame: spec.frame, done: spec.done, tracked: spec.tracked, limit: 60_000 }, target.name, target);
  const fetchedAfter = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.name.endsWith('.js')).length);
  const got = record(ctx, size, spec.title, r, { extra: { jsFilesFetchedByThisOpen: fetchedAfter - fetchedBefore, jsFilesBefore: fetchedBefore } });
  ctx.measure(`${size.label} ${spec.title} | script files fetched by this open`, fetchedAfter - fetchedBefore, 'files');
  sane(spec.title, got);
}
export async function phone6Settings(ctx) {
  await firstOpen(ctx, PHONE, true, 'settings');
}
export async function phone6Help(ctx) {
  await firstOpen(ctx, PHONE, true, 'help');
}
export async function phone6Vocab(ctx) {
  await firstOpen(ctx, PHONE, true, 'vocab');
}
export async function phone6Text(ctx) {
  await firstOpen(ctx, PHONE, true, 'text');
}
export async function phone6Practice(ctx) {
  await firstOpen(ctx, PHONE, true, 'practice');
}
export async function phone6Contents(ctx) {
  await firstOpen(ctx, PHONE, true, 'toc');
}
export async function phone6Sort(ctx) {
  await firstOpen(ctx, PHONE, true, 'sort');
}
export async function desktop6Settings(ctx) {
  await firstOpen(ctx, DESKTOP, false, 'settings');
}
export async function desktop6Help(ctx) {
  await firstOpen(ctx, DESKTOP, false, 'help');
}
export async function desktop6Vocab(ctx) {
  await firstOpen(ctx, DESKTOP, false, 'vocab');
}
export async function desktop6Text(ctx) {
  await firstOpen(ctx, DESKTOP, false, 'text');
}
export async function desktop6Practice(ctx) {
  await firstOpen(ctx, DESKTOP, false, 'practice');
}

// ─── 7. Vocabulary panel, the book's words, large book ─────────────────

export async function phone7VocabInBook(ctx) {
  // The panel lists the book's words by itself when it opens with a book, so opening it is the wait: done when the rows and the band of the book are there.
  const page = await open(ctx, PHONE);
  await page.goto(ctx.appUrl);
  await openFrom(page, ctx.books.large);
  await showLargeSection(page);
  await throttle(page, true);
  await sleep(500);
  await page.openDesk();
  const r = await pressButton(
    page,
    {
      done: fn(() => {
        const p = document.querySelector('#vocab-panel');
        // A new reader's words are not marked yet: the list's empty line is there in the rows' place (R19 Q2, GV1).
        return !!p?.querySelector('.vb-list li, .vt-none-marked') && !!p.querySelector('.vt-share-line');
      }),
      frame: fn(() => document.querySelector('#vocab-panel.open') !== null),
      tracked: [
        { name: 'panel', get: fn(() => document.querySelector('#vocab-panel')) },
        { name: 'share', get: fn(() => document.querySelector('#vocab-panel .vt-share')) },
        { name: 'list', get: fn(() => document.querySelector('#vocab-panel .vocab-list')) },
        { name: 'levels', get: fn(() => document.querySelector('#vocab-panel .vt-level-row')) },
      ],
      limit: 80_000,
    },
    'Vocabulary',
    { within: '#desk' },
  );
  const status = await page.evaluate(() => document.querySelector('#vocab-panel .vt-share-line')?.textContent ?? null);
  const got = record(ctx, PHONE, '7 open the vocabulary panel (the book\'s words listed by themselves), 30,000-word section', r, { extra: { status } });
  sane('vocab in book', got, 80_000);
}

// ─── 8. Mark known (K) on the large chapter ──────────────────────────

export async function phone8MarkKnown(ctx) {
  const page = await open(ctx, PHONE);
  await page.goto(ctx.appUrl);
  await openFrom(page, ctx.books.large);
  await showLargeSection(page);
  await throttle(page, true);
  await sleep(800);
  const allKnown = fn(() => {
    const spans = window.__e2e.root().querySelectorAll('.hl-word[data-word="casa"]');
    return spans.length > 0 && [...spans].every((s) => s.dataset.level === '2');
  });
  const r = await measureAction(
    page,
    {
      event: 'keydown',
      done: allKnown,
      frame: fn(() => /Marked/.test(document.querySelector('.toast-area')?.textContent ?? '')),
      tracked: [...BARS.slice(2, 4), SCROLL_TOP],
      limit: 80_000,
      settle: 1500,
    },
    async () => {
      await page.key('k');
      // A second press straight away, while the first may still be working.
      await page.key('k');
    },
  );
  const toasts = await page.evaluate(() => [...document.querySelectorAll('.toast-area > *')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()));
  const known = await page.counts();
  const got = record(ctx, PHONE, '8 Mark known (K) on the 30,000-word section, second K pressed at once', r, { extra: { toastsAfter: toasts, countsAfter: known, keysAtMs: r.keys } });
  ctx.measure('phone 8 Mark known | key presses seen by the page, ms after the first', r.keys.join(', '), '');
  ctx.measure('phone 8 Mark known | toasts after both presses', toasts.join(' // ') || 'none', '');
  sane('mark known', got, 80_000);
}

// ─── 9. Restore from a backup with about 2,000 words ─────────────────

export async function phone9Restore(ctx) {
  const rows = [];
  for (let i = 0; i < 2000; i++) rows.push({ language: 'es', word: `palabra${i.toString(36)}x`, level: i % 2 === 0 ? 1 : 2 });
  const file = join(ctx.tempDir('backup'), 'words.json');
  writeFileSync(file, JSON.stringify(rows));
  const page = await open(ctx, PHONE);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  // Opened in Copies of your words (story KW5), which shows what the copy would do first (KW3): timed until it does.
  await openCopies(page);
  await throttle(page, true);
  const r = await measureAction(
    page,
    {
      event: 'change',
      // A word list is called a word list, not a backup (edge paths, rare 6).
      done: fn(() => [...document.querySelectorAll('.copies-place button')].some((b) => b.textContent.trim() === 'Add from this word list') || document.querySelector('.data-row-message') !== null),
      frame: fn(() => document.querySelector('.copies-rows, .data-row-message') !== null),
      tracked: [
        { name: 'dialog', get: fn(() => document.querySelector('dialog[open]')) },
        { name: 'preview', get: fn(() => document.querySelector('.copies-rows')) },
      ],
      limit: 60_000,
    },
    () => page.setInputFiles('.copies-place .backup-open-input', [file]),
  );
  await page.clickButton('Add from this word list', { within: '.copies-place', reveal: true });
  const notice = await page.waitFor(() => document.querySelector('.copies-place .data-row-message')?.textContent ?? null, { message: 'what opening the copy did', timeout: 60_000 });
  const got = record(ctx, PHONE, '9 show what a ~2,000-word word list (JSON array of rows) would do, in Copies of your words', r, { extra: { notice } });
  ctx.measure('phone 9 restore | notice shown', notice ?? 'none', '');
  sane('restore', got);
}

// ─── 10. Offline, with the service worker's cache warm ───────────────

export async function phone10Offline(ctx) {
  const page = await open(ctx, PHONE, { fetchDelay: 800 });
  await page.goto(ctx.appUrl);
  await untilServiceWorker(page);
  await sleep(1500);

  // Item 1 again: no stored book.
  await throttle(page, true, { network: false });
  await page.setOffline(true);
  await ctx.server.stop();
  const cold = await measureNavigation(
    page,
    {
      done: fn(() => {
        const b = document.querySelector('#upload-area .upload-browse');
        return !!b && window.__e2e.visible(b) && !!document.querySelector('input[type="file"]');
      }),
      frame: fn(() => window.__e2e.visible(document.querySelector('#upload-area'))),
      tracked: [...BARS.slice(0, 2), { name: 'headline', get: fn(() => document.querySelector('.upload-headline')) }, { name: 'openButton', get: fn(() => document.querySelector('#upload-area .upload-browse')) }],
    },
    () => page.reload({ timeout: 60_000 }),
  );
  sane('offline cold start', record(ctx, PHONE, '10a offline, cold start with no book (warm service worker)', cold));

  // Item 2 again: a stored book. Back online to open it, then offline.
  await page.setOffline(false);
  await ctx.server.start();
  await throttle(page, false);
  await page.reload();
  await page.openBook(ctx.books.spanish);
  await untilServiceWorker(page);
  await sleep(800);
  await throttle(page, true, { network: false });
  await page.setOffline(true);
  await ctx.server.stop();
  const restored = await measureNavigation(
    page,
    { done: TEXT_SHOWN_FAST, frame: fn(() => window.__e2e.visible(document.querySelector('#upload-area')) || !!window.__e2e.root()?.querySelector('.hl-word')), tracked: [...BARS, SCROLL_TOP] },
    () => page.reload({ timeout: 60_000 }),
  );
  sane('offline restore', record(ctx, PHONE, '10b offline, start with a stored book (warm service worker)', restored));

  // A lookup while offline: the dictionary request fails at once, as it does without a network.
  await page.evaluate(() => {
    window.__failFetch = true;
  });
  const casa = await page.wordRect('casa', 0, { scroll: true });
  const lookup = await measureAction(
    page,
    {
      event: 'pointerdown',
      frame: fn(() => window.__e2e.popup() !== null),
      done: fn(() => {
        const p = window.__e2e.popup();
        return p !== null && !p.querySelector('.hl-popup-loading');
      }),
      tracked: [{ name: 'popup', get: fn(() => window.__e2e.popup()) }],
      settle: 1500,
      limit: 20_000,
    },
    () => page.longPress(casa.x, casa.y, { ms: 1200 }),
  );
  const popupText = await page.evaluate(() => window.__e2e.popup()?.textContent.replace(/\s+/g, ' ').trim().slice(0, 160) ?? null);
  const got = record(ctx, PHONE, '10c lookup while offline (long press)', lookup, { holdMs: HOLD_MS, extra: { popupText } });
  ctx.measure('phone 10c lookup offline | popup text at the end', popupText ?? 'no popup', '');
  await page.setOffline(false);
  await ctx.server.start();
  assert.ok(got.frame !== null, 'the popup opened while offline');
}
