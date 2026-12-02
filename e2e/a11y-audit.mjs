#!/usr/bin/env node
/**
 * A measured accessibility audit (story U3.1). It visits the surfaces of the app and records, per surface:
 * contrast of text, marks, focus rings, control borders and icons; target sizes with their hit areas; the accessibility
 * tree (names, roles, states, headings, landmarks, live regions); the Tab order with the focus ring of each stop;
 * the reading order of the popup and the phrase sheet; layout at narrow widths and large text; motion; forced colours;
 * and the `lang`/`dir` of what is shown. Findings only: it changes nothing in the app.
 *
 *   HILIGHT_BUILD_DIR=dist-a11y node e2e/a11y-audit.mjs --build-only
 *   HILIGHT_BUILD_DIR=dist-a11y node e2e/a11y-audit.mjs --reuse --mode measure --theme light --size phone --out <dir>
 *
 *   --mode   measure  contrast, targets, accessibility tree, DOM checks, a screenshot with failures outlined (default)
 *            keys     the Tab order of each surface, the focus ring of each stop, where focus goes on closing
 *            layout   overflow, clipping and overlap (use with --size narrow|zoom200|zoom400, --textsize 32, --rootfont 200)
 *            motion   transitions and animations that run (use --reduce yes|no)
 *            forced   forced-colors: active, marks and the ring of levels
 *            lang     lang and dir of the book, the popup, lists and the practice card, in three books
 *   --size   phone (375x667), desktop (1280x800), narrow (320x568), zoom200 (640x400 at 2x), zoom400 (320x200 at 4x)
 *   --theme  light | sepia | dark      --only a,b  (surfaces)      --reuse  skip the build
 *
 * Test books and the canned dictionary of e2e/fixtures are used; Google Fonts are answered with nothing, so nothing
 * is sent to the network (the fonts are the system's fallbacks, which the contrast numbers do not depend on).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Connection } from './lib/cdp.mjs';
import { findChrome, launchChrome } from './lib/chrome.mjs';
import { Page } from './lib/page.mjs';
import { turnSettingsTo } from './lib/settings.mjs';
import { writeBooks } from './fixtures/books.mjs';

const E2E = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(E2E, '..');
const BUILD = resolve(ROOT, process.env.HILIGHT_BUILD_DIR || join('e2e', '.artifacts', 'build'));
const BASE = '/hilight/';
const SIZES = {
  phone: { width: 375, height: 667, mobile: true, dpr: 2 },
  desktop: { width: 1280, height: 800, mobile: false, dpr: 1 },
  narrow: { width: 320, height: 568, mobile: true, dpr: 2 },
  zoom200: { width: 640, height: 400, mobile: false, dpr: 2 },
  zoom400: { width: 320, height: 200, mobile: false, dpr: 4 },
};

function parseArgs(argv) {
  const o = { out: join(E2E, '.artifacts', 'a11y'), theme: 'light', size: 'phone', mode: 'measure', reuse: false, buildOnly: false, only: null, textsize: null, rootfont: null, reduce: 'no', maxTabs: 70 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') o.out = resolve(argv[++i]);
    else if (a === '--theme') o.theme = argv[++i];
    else if (a === '--size') o.size = argv[++i];
    else if (a === '--mode') o.mode = argv[++i];
    else if (a === '--only') o.only = argv[++i].split(',');
    else if (a === '--textsize') o.textsize = argv[++i];
    else if (a === '--rootfont') o.rootfont = argv[++i];
    else if (a === '--reduce') o.reduce = argv[++i];
    else if (a === '--max-tabs') o.maxTabs = Number(argv[++i]);
    else if (a === '--reuse') o.reuse = true;
    else if (a === '--build-only') o.buildOnly = true;
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

const viteBin = () => join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
function build() {
  const r = spawnSync(process.execPath, [viteBin(), 'build', '--outDir', BUILD, '--emptyOutDir', '--logLevel', 'warn'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`vite build failed:\n${r.stdout}\n${r.stderr}`);
}
const freePort = () =>
  new Promise((res, rej) => {
    const s = createServer();
    s.unref();
    s.on('error', rej);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });
async function startPreview(port) {
  const url = `http://127.0.0.1:${port}${BASE}`;
  const child = spawn(process.execPath, [viteBin(), 'preview', '--outDir', BUILD, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const deadline = Date.now() + 20_000;
  while (!(await fetch(url).then((r) => r.ok, () => false))) {
    if (Date.now() > deadline) throw new Error('vite preview did not answer');
    await sleep(100);
  }
  return { url, origin: `http://127.0.0.1:${port}`, stop: () => child.kill('SIGTERM') };
}
const pause = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
async function settle(page, ms = 250) {
  await page.evaluate(async (t) => {
    await document.fonts.ready;
    await new Promise((r) => setTimeout(r, t));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, ms);
}

// ───────────────────────────────────────────────────────────────────────────────────────────────
// The library that runs in the page (window.__a11y). It reads computed styles and geometry; it never changes the app.
// ───────────────────────────────────────────────────────────────────────────────────────────────
const LIB = String.raw`(() => {
  const A = {};
  let ctx = null;
  const canvasCtx = () => {
    if (!ctx) { const c = document.createElement('canvas'); c.width = c.height = 1; ctx = c.getContext('2d', { willReadFrequently: true }); }
    return ctx;
  };
  A.rgba = (css) => {
    const c = canvasCtx();
    c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = css; c.fillRect(0, 0, 1, 1);
    const d = c.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (t, b) => {
    const a = t[3] + b[3] * (1 - t[3]);
    return a === 0 ? [0, 0, 0, 0] : [0, 1, 2].map((i) => (t[i] * t[3] + b[i] * b[3] * (1 - t[3])) / a).concat(a);
  };
  A.over = over;
  const lum = ([r, g, b]) => { const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  A.ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const r2 = (n) => Math.round(n * 100) / 100;
  A.r2 = r2;
  A.parent = (e) => e.parentElement || (e.getRootNode() instanceof ShadowRoot ? e.getRootNode().host : null);
  A.hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('') + (c[3] < 1 ? '/' + r2(c[3]) : '');
  A.deepActive = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
  A.deepFromPoint = (x, y) => { let e = document.elementFromPoint(x, y); while (e && e.shadowRoot) { const n = e.shadowRoot.elementFromPoint(x, y); if (!n || n === e) break; e = n; } return e; };
  A.cls = (e) => [...e.classList].slice(0, 3).map((c) => '.' + c).join('');
  A.part = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + A.cls(e) + (e.getAttribute('role') ? '[role=' + e.getAttribute('role') + ']' : '');
  A.selector = (e) => { const parts = []; for (let n = e, i = 0; n && i < 3; n = A.parent(n), i++) parts.unshift(A.part(n)); return parts.join(' > '); };
  A.text = (e) => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || e.getAttribute('value') || '').replace(/\s+/g, ' ').trim().slice(0, 50);
  A.describe = (e) => (e ? { sel: A.selector(e), text: A.text(e), role: e.getAttribute('role') || '', tag: e.tagName.toLowerCase() } : null);
  A.scopes = (sel, index) => { const all = sel ? [...document.querySelectorAll(sel)] : [document.body]; return index != null ? [all[index]].filter(Boolean) : all; };

  // Does the element paint, where; and what is behind it.
  A.rendered = (el) => {
    for (let e = el; e; e = A.parent(e)) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || e.hasAttribute('inert') || e.hidden) return false;
      if (Number(s.opacity) === 0) return false;
    }
    return true;
  };
  A.onScreen = (r) => r.width >= 1 && r.height >= 1 && r.right > 0 && r.left < innerWidth;
  A.clippedAway = (el, r) => {
    for (let e = A.parent(el); e; e = A.parent(e)) {
      const s = getComputedStyle(e);
      if (s.overflowX === 'hidden' || s.overflowX === 'clip' || s.overflowY === 'hidden' || s.overflowY === 'clip') {
        const b = e.getBoundingClientRect();
        if (b.width === 0 || b.height === 0) return true;
        if (r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom) return true;
      }
    }
    return false;
  };
  /** The part of an element's box that its clipping ancestors (any overflow but visible: a scroller too) leave in view. */
  A.visibleRect = (el, r) => {
    let { left, top, right, bottom } = r;
    for (let e = A.parent(el); e; e = A.parent(e)) {
      const s = getComputedStyle(e);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const b = e.getBoundingClientRect();
      left = Math.max(left, b.left); top = Math.max(top, b.top); right = Math.min(right, b.right); bottom = Math.min(bottom, b.bottom);
    }
    return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  };
  A.hiddenClass = (el) => !!el.closest('.visually-hidden, .sr-only');
  A.background = (el) => {
    const layers = []; let complex = false; let base = null;
    for (let e = el; e; e = A.parent(e)) {
      const s = getComputedStyle(e);
      if ((s.backgroundImage && !/^none(, none)*$/.test(s.backgroundImage)) || (s.backdropFilter && s.backdropFilter !== 'none')) complex = true;
      const c = A.rgba(s.backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) { base = c; break; }
    }
    if (!base) { base = A.rgba(getComputedStyle(document.documentElement).backgroundColor); if (base[3] === 0) base = [255, 255, 255, 1]; }
    return { color: layers.reverse().reduce((under, l) => over(l, under), base), complex };
  };
  A.opacityOf = (el) => { let o = 1; for (let e = el; e; e = A.parent(e)) o *= Number(getComputedStyle(e).opacity); return o; };
  A.disabled = (el) => !!el.closest(':disabled, [aria-disabled="true"], fieldset:disabled');

  // Contrast of every text node of the scopes (aggregated per element). Complex backgrounds are listed for the pixel check.
  A.texts = (scopes) => {
    const out = []; const seen = new Set();
    for (const scope of scopes) {
      const roots = [scope];
      const hosts = scope.querySelectorAll ? [...scope.querySelectorAll('*')].filter((e) => e.shadowRoot) : [];
      for (const h of hosts) roots.push(h.shadowRoot);
      if (scope.shadowRoot) roots.push(scope.shadowRoot);
      for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!n.textContent.trim()) continue;
          const el = n.parentElement;
          if (!el || seen.has(el) || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(el.tagName) || el.closest('svg')) continue;
          seen.add(el);
          if (!A.rendered(el) || A.hiddenClass(el)) continue;
          const range = document.createRange(); range.selectNodeContents(n);
          const r = range.getBoundingClientRect();
          if (!A.onScreen(r) || A.clippedAway(el, r)) continue;
          const s = getComputedStyle(el);
          const fs = parseFloat(s.fontSize); if (!fs) continue;
          const fw = Number(s.fontWeight) || 400;
          const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
          let fgCss = s.color;
          if (s.webkitTextFillColor && A.rgba(s.webkitTextFillColor)[3] > 0) fgCss = s.webkitTextFillColor;
          const fg = A.rgba(fgCss); fg[3] *= A.opacityOf(el);
          const bg = A.background(el);
          const eff = over(fg, bg.color);
          out.push({ sel: A.selector(el), text: n.textContent.replace(/\s+/g, ' ').trim().slice(0, 40), fs: r2(fs), fw, large, fg: A.hex(fg), bg: A.hex(bg.color), ratio: r2(A.ratio(eff, bg.color)), need: large ? 3 : 4.5, complex: bg.complex, disabled: A.disabled(el), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], lang: el.closest('[lang]')?.getAttribute('lang') ?? null });
        }
      }
    }
    return out;
  };

  const CLICK = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=switch], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=tab], [role=checkbox], [role=radio], [role=option], [role=link], [tabindex]:not([tabindex="-1"]), label';
  A.clickables = (scopes) => {
    const list = []; const seen = new Set();
    for (const scope of scopes) for (const el of scope.querySelectorAll ? scope.querySelectorAll(CLICK) : []) {
      if (seen.has(el)) continue; seen.add(el);
      if (el.tagName === 'LABEL' && !(el.control || el.querySelector('input, select, textarea'))) continue;
      if (el.closest('.hl-word')) continue;
      list.push(el);
    }
    return list;
  };

  // The hit area of an element: how far along its centre row and column a pointer still reaches it (or its label), also
  // outside its box (a ::before or ::after that extends it), inside the viewport.
  A.hitArea = (el, r) => {
    const owns = (hit) => !!hit && (el.contains(hit) || (el.tagName === 'LABEL' && el.control && (hit === el.control || el.control.contains(hit))) || (el.tagName === 'INPUT' && el.labels && [...el.labels].some((l) => l.contains(hit))) || hit.closest?.('label') === el.closest?.('label') && el.closest?.('label') != null);
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let px = cx, py = cy;
    if (!owns(A.deepFromPoint(px, py))) {
      let found = false;
      for (let dx = -0.4; dx <= 0.4 && !found; dx += 0.2) for (let dy = -0.4; dy <= 0.4 && !found; dy += 0.2) {
        const x = r.left + r.width * (0.5 + dx), y = r.top + r.height * (0.5 + dy);
        if (owns(A.deepFromPoint(x, y))) { px = x; py = y; found = true; }
      }
      if (!found) return null;
    }
    const run = (axis) => {
      const pos = axis === 'x' ? px : py; const lo = axis === 'x' ? 0 : 0; const hi = axis === 'x' ? innerWidth - 1 : innerHeight - 1;
      const ok = (v) => owns(axis === 'x' ? A.deepFromPoint(v, py) : A.deepFromPoint(px, v));
      let a = Math.round(pos), b = Math.round(pos);
      const lim = (axis === 'x' ? r.width : r.height) / 2 + 40;
      while (a - 1 >= lo && pos - (a - 1) <= lim && ok(a - 1)) a--;
      while (b + 1 <= hi && (b + 1) - pos <= lim && ok(b + 1)) b++;
      return b - a + 1;
    };
    return { w: run('x'), h: run('y') };
  };

  A.targets = (scopes) => {
    const out = []; A.seenSel = new Map();
    for (const el of A.clickables(scopes)) {
      if (!A.rendered(el) || A.hiddenClass(el)) continue;
      let r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      // a visually hidden radio or checkbox: its label is the target
      if (el.tagName === 'INPUT' && (r.width < 2 || r.height < 2 || Number(s.opacity) < 0.05)) continue;
      if (r.width < 1 || r.height < 1) continue;
      if (A.clippedAway(el, r)) continue;
      if (r.right <= 0 || r.left >= innerWidth) continue;
      const perSel = A.selector(el); A.seenSel = A.seenSel || new Map(); A.seenSel.set(perSel, (A.seenSel.get(perSel) || 0) + 1); if (A.seenSel.get(perSel) > 3) continue;
      let needScroll = r.bottom <= 0 || r.top >= innerHeight || r.top < 0 || r.bottom > innerHeight;
      for (let e = A.parent(el); e && !needScroll; e = A.parent(e)) { const o = getComputedStyle(e); if (/auto|scroll/.test(o.overflowY) && e.scrollHeight > e.clientHeight + 1) { const b = e.getBoundingClientRect(); if (r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5) needScroll = true; } }
      if (needScroll) { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); r = el.getBoundingClientRect(); }
      if (r.bottom <= 0 || r.top >= innerHeight) continue;
      const hit = A.hitArea(el, r);
      const rec = { sel: A.selector(el), text: A.text(el), role: el.getAttribute('role') || el.tagName.toLowerCase(), disabled: A.disabled(el), w: r2(r.width), h: r2(r.height), hitW: hit ? hit.w : null, hitH: hit ? hit.h : null, covered: !hit, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
      out.push(rec);
    }
    return out;
  };

  // The non-text contrast of controls: the border or fill against what is behind, and the icon against its fill.
  A.marksOfControls = (scopes) => {
    const out = [];
    for (const el of A.clickables(scopes)) {
      if (!A.rendered(el) || A.hiddenClass(el)) continue;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || A.clippedAway(el, r) || r.right <= 0 || r.left >= innerWidth) continue;
      const s = getComputedStyle(el);
      const parentBg = A.background(A.parent(el) || el);
      const own = A.rgba(s.backgroundColor);
      const fill = own[3] > 0 ? over(own, parentBg.color) : null;
      const bw = parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' ? A.rgba(s.borderTopColor) : null;
      const rec = { sel: A.selector(el), text: A.text(el), disabled: A.disabled(el), role: el.getAttribute('role') || el.tagName.toLowerCase() };
      if (bw && bw[3] > 0) { const b = over(bw, fill ?? parentBg.color); rec.border = { color: A.hex(b), against: A.hex(parentBg.color), ratio: r2(A.ratio(b, parentBg.color)), width: s.borderTopWidth }; }
      if (fill) rec.fill = { color: A.hex(fill), against: A.hex(parentBg.color), ratio: r2(A.ratio(fill, parentBg.color)) };
      const svg = el.querySelector('svg');
      if (svg && A.rendered(svg)) {
        const ss = getComputedStyle(svg); const path = svg.querySelector('path, circle, rect, line, polyline, polygon') ?? svg;
        const ps = getComputedStyle(path);
        const paint = ps.stroke !== 'none' && ps.stroke !== '' ? ps.stroke : ps.fill !== 'none' ? ps.fill : ss.color;
        const ic = A.rgba(paint); ic[3] *= A.opacityOf(svg);
        const under = A.background(svg).color;
        rec.icon = { color: A.hex(ic), against: A.hex(under), ratio: r2(A.ratio(over(ic, under), under)), iconOnly: !(el.textContent || '').trim() };
      }
      if (rec.border || rec.fill || rec.icon) out.push(rec);
    }
    return out;
  };

  // DOM-level checks: states shown only visually, pointer-styled things that are not controls, svg and img names, live regions.
  A.dom = (scopes) => {
    const res = { toggles: [], pointerOnly: [], svgs: [], imgs: [], live: [], tabindexPositive: [], dialogs: [], inputsNoLabel: [], titleOnly: [] };
    const inside = (el) => scopes.some((s) => s.contains?.(el) || s === el);
    for (const scope of scopes) {
      for (const el of scope.querySelectorAll('*')) {
        if (!A.rendered(el)) continue;
        const tag = el.tagName.toLowerCase();
        if (tag === 'button' || el.getAttribute('role') === 'button' || el.getAttribute('role') === 'menuitem') {
          const cls = [...el.classList].filter((c) => /(^|-)(active|selected|current|on|checked|pressed|chosen)$/.test(c));
          const hasState = ['aria-pressed', 'aria-checked', 'aria-selected', 'aria-current', 'aria-expanded'].some((a) => el.hasAttribute(a));
          if (cls.length && !hasState) res.toggles.push({ sel: A.selector(el), text: A.text(el), classes: cls });
        }
        if (getComputedStyle(el).cursor === 'pointer' && !el.matches(CLICK) && !el.closest('button, a[href], label, summary, select, [role=button], [role=menuitem], [role=switch], .hl-word') && !el.querySelector('button, a[href], input')) {
          const r = el.getBoundingClientRect(); if (r.width > 1 && r.height > 1 && !el.closest('.visually-hidden')) res.pointerOnly.push({ sel: A.selector(el), text: A.text(el), tabindex: el.getAttribute('tabindex'), role: el.getAttribute('role') });
        }
        if (tag === 'svg' && !el.closest('svg:not(:scope)') ) {
          const hidden = el.closest('[aria-hidden="true"]') !== null || el.getAttribute('aria-hidden') === 'true';
          const named = el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby') || el.querySelector(':scope > title') || el.getAttribute('role') === 'img';
          const r = el.getBoundingClientRect();
          if (r.width > 0 && !hidden) res.svgs.push({ sel: A.selector(el), named: !!named, label: el.getAttribute('aria-label') || '', parent: A.part(A.parent(el)), inNamedControl: !!el.closest('button[aria-label], a[aria-label]') });
        }
        if (tag === 'img') { if (!el.hasAttribute('alt') && el.getAttribute('aria-hidden') !== 'true' && el.getAttribute('role') !== 'presentation') res.imgs.push({ sel: A.selector(el), src: (el.currentSrc || el.src || '').slice(0, 60) }); }
        if (el.matches('[aria-live], [role=status], [role=alert], [role=log]')) res.live.push({ sel: A.selector(el), role: el.getAttribute('role'), live: el.getAttribute('aria-live'), text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100), hiddenFromAT: el.closest('[aria-hidden="true"]') !== null });
        if (el.hasAttribute('tabindex') && Number(el.getAttribute('tabindex')) > 0) res.tabindexPositive.push(A.selector(el));
        if (el.matches('dialog, [role=dialog], [role=alertdialog]')) res.dialogs.push({ sel: A.selector(el), modal: el.tagName === 'DIALOG' ? el.matches(':modal') : el.getAttribute('aria-modal'), label: el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') ? document.getElementById(el.getAttribute('aria-labelledby'))?.textContent : null) });
        if (el.matches('input:not([type=hidden]):not([type=radio]):not([type=checkbox]), textarea, select')) {
          const labelled = el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby') || (el.labels && el.labels.length);
          if (!labelled) res.inputsNoLabel.push({ sel: A.selector(el), title: el.getAttribute('title'), placeholder: el.getAttribute('placeholder') });
        }
      }
    }
    return res;
  };

  // Headings, landmarks and lang/dir of the whole page.
  A.page = () => {
    const heads = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')].filter(A.rendered).map((h) => ({ level: Number(h.getAttribute('aria-level')) || Number(h.tagName[1]) || 2, text: A.text(h), sel: A.selector(h) }));
    const lm = [...document.querySelectorAll('main, nav, header, footer, aside, form, section[aria-label], section[aria-labelledby], [role=main], [role=navigation], [role=banner], [role=contentinfo], [role=complementary], [role=region], [role=search], [role=toolbar]')].filter(A.rendered).map((e) => ({ sel: A.selector(e), role: e.getAttribute('role'), label: e.getAttribute('aria-label') || null }));
    const html = document.documentElement;
    return { title: document.title, htmlLang: html.getAttribute('lang'), htmlDir: html.getAttribute('dir'), headings: heads, landmarks: lm };
  };

  // Which of the page's panels and menus are closed yet reachable (focusable and not hidden from the accessibility tree).
  A.closedPanels = () => {
    const out = [];
    for (const sel of ['#toc-panel', '#vocab-panel', '#overflow-menu', '#text-sheet', '#vocab-menu', '#ref-pane', '#focus-bar']) {
      const el = document.querySelector(sel); if (!el) continue;
      const open = el.classList.contains('open') || el.matches('[open]');
      const focusables = [...el.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')].filter((f) => !f.disabled && f.getAttribute('tabindex') !== '-1');
      const reachable = focusables.filter((f) => { for (let e = f; e; e = A.parent(e)) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || e.hasAttribute('inert')) return false; } return true; });
      const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
      out.push({ sel, open, offScreen: r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight, ariaHidden: el.getAttribute('aria-hidden'), inert: el.hasAttribute('inert'), visibility: s.visibility, display: s.display, focusables: focusables.length, reachableByTab: reachable.length, example: reachable[0] ? A.selector(reachable[0]) : null });
    }
    return out;
  };

  // The style of an element for the focus check, and the ring's contrast.
  A.focusSnap = (el) => {
    if (!el) return null;
    const s = getComputedStyle(el);
    const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? { width: parseFloat(s.outlineWidth), style: s.outlineStyle, color: s.outlineColor, offset: parseFloat(s.outlineOffset) || 0 } : null;
    return { outline, shadow: s.boxShadow === 'none' ? null : s.boxShadow, bg: s.backgroundColor, color: s.color, border: s.borderTopColor + ' ' + s.borderTopWidth, text: s.textDecorationLine, transform: s.transform };
  };
  A.ring = (el) => {
    // A radio drawn invisible over its option (opacity 0) shows its focus on the option, its label (:has(:focus-visible)).
    if (el && getComputedStyle(el).opacity === '0' && el.closest('label')) el = el.closest('label');
    const f = A.focusSnap(el); if (!f) return null;
    let paint = null; let width = 0; let offset = 0; let kind = '';
    if (f.outline) { paint = A.rgba(f.outline.color); width = f.outline.width; offset = f.outline.offset; kind = 'outline ' + f.outline.style; }
    else if (f.shadow) { const m = f.shadow.match(/(rgba?\([^)]*\)|color\([^)]*\))\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px\s*([\d.]+)?px?/); if (m) { paint = A.rgba(m[1]); width = parseFloat(m[5] ?? m[4]) || 0; kind = 'box-shadow'; } }
    if (!paint || paint[3] === 0) return { kind: kind || 'none', width: 0, outside: null, inside: null };
    const outsideBg = A.background(A.parent(el) || el).color;
    const own = A.rgba(getComputedStyle(el).backgroundColor);
    const insideBg = own[3] > 0 ? over(own, outsideBg) : outsideBg;
    return { kind, width, offset, color: A.hex(paint), outside: r2(A.ratio(over(paint, outsideBg), outsideBg)), inside: r2(A.ratio(over(paint, insideBg), insideBg)) };
  };

  // Word marks of the book, one sample per level.
  A.marks = () => {
    const host = document.querySelector('.epub-scroller > div'); const root = host?.shadowRoot; if (!root) return [];
    const words = [...root.querySelectorAll('.hl-word:not([data-cont])')];
    const levels = new Map();
    for (const w of words) { const k = w.dataset.level + (w.hasAttribute('data-name') ? 'n' : '') + (w.hasAttribute('data-grammar') ? 'g' : ''); if (!levels.has(k)) levels.set(k, w); }
    const out = [];
    for (const [k, w] of levels) {
      const s = getComputedStyle(w);
      const page = A.background(w).color;
      const prop = (n) => s.getPropertyValue(n).trim();
      const text = A.rgba(prop('--mark-text') || s.color);
      const line = prop('--mark-line');
      const tintImg = prop('--mark-tint-image');
      const tintMatch = tintImg && tintImg.match(/(rgba?\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8})/i);
      const tint = tintMatch ? A.rgba(tintMatch[1]) : null;
      const under = tint ? over(tint, page) : page;
      const rec = { key: k, word: w.textContent, level: w.dataset.level, name: w.hasAttribute('data-name'), grammar: w.hasAttribute('data-grammar'), lang: w.closest('[lang]')?.getAttribute('lang') ?? null, decoration: s.textDecorationLine, decStyle: s.textDecorationStyle, decThickness: s.textDecorationThickness, bgImage: s.backgroundImage.slice(0, 80), pageBg: A.hex(page), text: { color: A.hex(text), ratioOnPage: r2(A.ratio(text, page)), ratioOnMark: r2(A.ratio(over(text, under), under)) } };
      if (line && line !== 'transparent' && /\S/.test(line)) { const l = A.rgba(line); rec.line = { color: A.hex(l), ratio: l[3] > 0 ? r2(A.ratio(over(l, page), page)) : null, drawn: s.textDecorationLine !== 'none' || /gradient/.test(s.backgroundImage) }; }
      if (tint) rec.tint = { color: A.hex(tint), ratioVsPage: r2(A.ratio(under, page)) };
      if (s.textDecorationLine !== 'none') { const dc = A.rgba(s.textDecorationColor); rec.decoration2 = { color: A.hex(dc), ratio: dc[3] > 0 ? r2(A.ratio(over(dc, page), page)) : null }; }
      rec.signature = [s.textDecorationLine, s.textDecorationColor, s.textDecorationStyle, tint ? A.hex(tint) : '', A.hex(text), s.backgroundImage.replace(/\s+/g, '')].join('|');
      out.push(rec);
    }
    return out;
  };

  // Layout: sideways scroll, things outside the viewport, clipped text, overlaps between controls.
  A.layout = (scopes) => {
    const res = { docScrollW: document.documentElement.scrollWidth, innerW: innerWidth, innerH: innerHeight, sideways: document.documentElement.scrollWidth > innerWidth + 1, outside: [], clipped: [], scrollsSideways: [], overlaps: [], tooTall: [] };
    const seen = new Set();
    for (const scope of scopes) for (const el of scope.querySelectorAll('*')) {
      if (!A.rendered(el) || A.hiddenClass(el)) continue;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      const s = getComputedStyle(el);
      const isText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const interactive = el.matches(CLICK);
      if ((interactive || isText) && !A.clippedAway(el, r)) {
        // outside the viewport sideways, unless it sits in a horizontal scroller on purpose
        let scroller = false; for (let e = A.parent(el); e; e = A.parent(e)) { const o = getComputedStyle(e).overflowX; if ((o === 'auto' || o === 'scroll') && e.scrollWidth > e.clientWidth + 1) { scroller = true; break; } }
        if ((r.right > innerWidth + 1 || r.left < -1) && !(r.left >= innerWidth || r.right <= 0)) { const key = A.selector(el); if (!seen.has(key)) { seen.add(key); res.outside.push({ sel: key, text: A.text(el), rect: [Math.round(r.left), Math.round(r.right)], inScroller: scroller }); } }
      }
      if (isText && (s.overflowX === 'hidden' || s.overflowX === 'clip') && el.scrollWidth > el.clientWidth + 1) res.clipped.push({ sel: A.selector(el), text: A.text(el), scrollW: el.scrollWidth, clientW: el.clientWidth, ellipsis: s.textOverflow === 'ellipsis' });
      if (isText && (s.overflowY === 'hidden' || s.overflowY === 'clip') && el.scrollHeight > el.clientHeight + 2 && !/^(html|body)$/i.test(el.tagName)) res.clipped.push({ sel: A.selector(el), text: A.text(el), scrollH: el.scrollHeight, clientH: el.clientHeight, vertical: true });
      if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1 && r.width > 100) res.scrollsSideways.push({ sel: A.selector(el), scrollW: el.scrollWidth, clientW: el.clientWidth });
    }
    // Each control's box as far as it is in view: a row scrolled under a pinned footer is clipped by its scroller, not under the footer.
    const ctl = A.clickables(scopes).filter((e) => A.rendered(e) && !e.closest('.visually-hidden')).map((e) => ({ e, r: A.visibleRect(e, e.getBoundingClientRect()) })).filter((x) => x.r.width > 1 && x.r.height > 1 && x.r.right > 0 && x.r.left < innerWidth && x.r.bottom > 0 && x.r.top < innerHeight && !A.clippedAway(x.e, x.r));
    for (let i = 0; i < ctl.length; i++) for (let j = i + 1; j < ctl.length; j++) {
      const a = ctl[i], b = ctl[j]; if (a.e.contains(b.e) || b.e.contains(a.e) || (a.e.tagName === 'LABEL' && a.e.control === b.e) || (b.e.tagName === 'LABEL' && b.e.control === a.e)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left); const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 3 && h > 3) res.overlaps.push({ a: A.selector(a.e), b: A.selector(b.e), at: [Math.round(w), Math.round(h)], aText: A.text(a.e), bText: A.text(b.e) });
    }
    for (const sel of ['dialog[open]', '#toc-panel.open', '#vocab-panel.open', '.hl-popup[role=dialog]', '#text-sheet.open', '#overflow-menu.open']) { const e = document.querySelector(sel); if (!e) continue; const r = e.getBoundingClientRect(); if (r.height > innerHeight + 1 || r.width > innerWidth + 1 || r.bottom > innerHeight + 1) res.tooTall.push({ sel, h: Math.round(r.height), w: Math.round(r.width), bottom: Math.round(r.bottom), innerH: innerHeight }); }
    res.fontProbe = Object.fromEntries(['.toolbar-btn', '.modal h2', '.modal p', '#bottom-bar', '.hl-popup', '.vb-list li', '.book-section-title'].map((q) => { const e = document.querySelector(q); return [q, e ? getComputedStyle(e).fontSize : null]; }));
    return res;
  };

  // Language of what is shown.
  A.langOf = (el) => { const l = el.closest('[lang]'); const d = el.closest('[dir]'); return { lang: l ? l.getAttribute('lang') : null, langAt: l ? A.part(l) : null, dir: d ? d.getAttribute('dir') : null, dirAt: d ? A.part(d) : null, resolvedDir: getComputedStyle(el).direction, writing: getComputedStyle(el).writingMode }; };

  // Live-region log: text added to or changed inside a live region, and live regions that appear with content.
  A.log = [];
  const inLive = (n) => { for (let e = n.nodeType === 1 ? n : n.parentElement; e; e = A.parent(e)) { if (e.matches?.('[aria-live]:not([aria-live=off]), [role=status], [role=alert], [role=log]')) return e; } return null; };
  A.startLog = () => {
    new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'childList') {
          for (const n of m.addedNodes) {
            const region = inLive(n);
            const own = n.nodeType === 1 && n.matches?.('[aria-live], [role=status], [role=alert], [role=log]') ? n : (n.nodeType === 1 ? n.querySelector?.('[aria-live], [role=status], [role=alert], [role=log]') : null);
            const text = (n.textContent || '').replace(/\s+/g, ' ').trim();
            if (region && region !== n && text) A.log.push({ t: Math.round(performance.now()), kind: 'text added to existing live region', region: A.selector(region), role: region.getAttribute('role'), text: text.slice(0, 120) });
            else if (own) {
              // Each region that came in with the added node, with its own text (a popup inserted with an empty region is not one).
              const regions = n.matches?.('[aria-live], [role=status], [role=alert], [role=log]') ? [n] : [...n.querySelectorAll('[aria-live], [role=status], [role=alert], [role=log]')];
              for (const r of regions) { const t = (r.textContent || '').replace(/\s+/g, ' ').trim(); if (t) A.log.push({ t: Math.round(performance.now()), kind: 'live region inserted with its content', region: A.selector(r), role: r.getAttribute('role'), text: t.slice(0, 120) }); }
            }
          }
        } else if (m.type === 'characterData') {
          const region = inLive(m.target); const text = (m.target.textContent || '').trim();
          if (region && text) A.log.push({ t: Math.round(performance.now()), kind: 'text changed in live region', region: A.selector(region), role: region.getAttribute('role'), text: text.slice(0, 120) });
        }
      }
    }).observe(document, { childList: true, subtree: true, characterData: true });
    // shadow roots of the book are not live regions here.
  };
  A.drainLog = () => A.log.splice(0, A.log.length);

  // Transitions and animations that start (for the motion check).
  A.motion = [];
  A.startMotion = () => {
    const rec = (kind) => (e) => { const t = e.target; if (!(t instanceof Element)) return; const s = getComputedStyle(t); A.motion.push({ kind, name: e.animationName || e.propertyName, el: A.selector(t), dur: kind === 'transition' ? s.transitionDuration : s.animationDuration, iter: s.animationIterationCount }); };
    document.addEventListener('transitionrun', rec('transition'), true);
    document.addEventListener('animationstart', rec('animation'), true);
  };
  A.drainMotion = () => A.motion.splice(0, A.motion.length);
  A.running = () => document.getAnimations().filter((a) => a.playState === 'running').map((a) => { const t = a.effect?.target; return { type: a.constructor.name, name: a.animationName || a.transitionProperty || '', el: t ? A.selector(t) : null, dur: a.effect?.getTiming().duration, iter: a.effect?.getTiming().iterations }; });
  A.smooth = () => [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).scrollBehavior === 'smooth').map(A.selector).slice(0, 10);

  // Overlays that outline failing elements for the screenshot.
  A.outline = (items) => {
    A.clearOutline();
    const host = document.querySelector('dialog[open]') ?? document.body;
    const box = document.createElement('div'); box.id = '__a11y-overlay'; box.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
    for (const { rect, color } of items) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;box-sizing:border-box;border:2px solid ' + color + ';left:' + (rect[0] - 2) + 'px;top:' + (rect[1] - 2) + 'px;width:' + (rect[2] + 4) + 'px;height:' + (rect[3] + 4) + 'px;pointer-events:none'; box.appendChild(d); }
    host.appendChild(box);
  };
  A.clearOutline = () => document.getElementById('__a11y-overlay')?.remove();
  A.outlineElements = (picks) => { // picks: [{sel-index}] resolved by text/selectors is awkward; rects are used instead
    return null;
  };

  // Pixel check for text on complex backgrounds: the most common colour of each rect is the background; the pixel farthest from it the text.
  A.pixelRatios = async (dataUrl, rects, scale) => {
    const img = new Image(); img.src = dataUrl; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    return rects.map(([l, t, w, h]) => {
      const sx = Math.max(0, Math.round(l * scale)), sy = Math.max(0, Math.round(t * scale)), sw = Math.min(img.width - sx, Math.max(1, Math.round(w * scale))), sh = Math.min(img.height - sy, Math.max(1, Math.round(h * scale)));
      if (sw < 1 || sh < 1) return null;
      const d = x.getImageData(sx, sy, sw, sh).data; const counts = new Map();
      for (let i = 0; i < d.length; i += 4) { const k = (d[i] >> 2) + ',' + (d[i + 1] >> 2) + ',' + (d[i + 2] >> 2); counts.set(k, (counts.get(k) || 0) + 1); }
      let bestK = null, best = 0; for (const [k, n] of counts) if (n > best) { best = n; bestK = k; }
      const bg = bestK.split(',').map((v) => v * 4 + 2);
      let far = bg, farR = 1;
      for (let i = 0; i < d.length; i += 4) { const px = [d[i], d[i + 1], d[i + 2]]; const q = A.ratio(px, bg); if (q > farR) { farR = q; far = px; } }
      return { bg: A.hex(bg), fg: A.hex(far), ratio: r2(farR) };
    });
  };

  Object.defineProperty(window, '__a11y', { value: A, configurable: true });
  const boot = () => { A.startLog(); A.startMotion(); };
  if (document.documentElement) boot(); else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();`;

// ───────────────────────────────────────────────────────────────────────────────────────────────
// The accessibility tree
// ───────────────────────────────────────────────────────────────────────────────────────────────
const INTERACTIVE_ROLES = new Set(['button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'textbox', 'combobox', 'searchbox', 'slider', 'spinbutton', 'option', 'listbox', 'treeitem']);
const SKIP_ROLES = new Set(['none', 'generic', 'InlineTextBox', 'LineBreak', 'presentation', 'ignored']);

async function axTree(page) {
  await page.session.send('Accessibility.enable').catch(() => {});
  const { nodes } = await page.session.send('Accessibility.getFullAXTree');
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  return { nodes, byId };
}
const prop = (node, name) => node.properties?.find((p) => p.name === name)?.value?.value;

async function backendIdOf(page, selector, index = null) {
  const r = await page.session.send('Runtime.evaluate', { expression: `(() => { const l = window.__a11y.scopes(${JSON.stringify(selector)}, ${JSON.stringify(index)}); return l[0] ?? null; })()` });
  if (!r.result.objectId) return null;
  const d = await page.session.send('DOM.describeNode', { objectId: r.result.objectId });
  return d.node.backendNodeId;
}

async function describeBackend(page, ids) {
  const out = new Map();
  for (const id of ids) {
    try {
      const { object } = await page.session.send('DOM.resolveNode', { backendNodeId: id });
      const r = await page.session.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function(){ return window.__a11y.describe(this); }', returnByValue: true });
      out.set(id, r.result.value);
    } catch {
      out.set(id, null);
    }
  }
  return out;
}

/** The accessibility tree below one DOM node (or the whole page) in reading order, and the problems found in it. */
async function axReport(page, scopeSelector, index = null) {
  const { nodes, byId } = await axTree(page);
  let rootIds = nodes.filter((n) => n.parentId === undefined).map((n) => n.nodeId);
  if (scopeSelector) {
    const backend = await backendIdOf(page, scopeSelector, index).catch(() => null);
    const hit = backend != null ? nodes.find((n) => n.backendDOMNodeId === backend && !n.ignored) ?? nodes.find((n) => n.backendDOMNodeId === backend) : null;
    if (hit) rootIds = [hit.nodeId];
  }
  const lines = [];
  const problems = { unnamed: [], symbolOnly: [], noState: [], headings: [], landmarks: [], live: [], images: [], dupes: [] };
  const interactive = [];
  const walk = (id, depth) => {
    const n = byId.get(id);
    if (!n) return;
    const role = n.role?.value ?? '';
    const name = (n.name?.value ?? '').toString();
    if (!n.ignored && !SKIP_ROLES.has(role)) {
      const props = [];
      for (const k of ['checked', 'pressed', 'expanded', 'selected', 'disabled', 'level', 'live', 'atomic', 'relevant', 'modal', 'current', 'invalid', 'required', 'hasPopup', 'orientation']) {
        const v = prop(n, k);
        if (v !== undefined && v !== false && v !== 'false') props.push(`${k}=${v}`);
      }
      if (lines.length < 600) lines.push({ depth, role, name: name.slice(0, 120), props, backend: n.backendDOMNodeId });
      if (INTERACTIVE_ROLES.has(role)) interactive.push({ role, name, node: n });
      if (role === 'heading') problems.headings.push({ level: prop(n, 'level'), name, backend: n.backendDOMNodeId });
      if (['banner', 'main', 'navigation', 'contentinfo', 'complementary', 'region', 'search', 'form', 'toolbar', 'dialog', 'alertdialog'].includes(role)) problems.landmarks.push({ role, name, backend: n.backendDOMNodeId });
      const live = prop(n, 'live');
      if (live || ['status', 'alert', 'log'].includes(role)) problems.live.push({ role, name: name.slice(0, 120), live, atomic: prop(n, 'atomic'), backend: n.backendDOMNodeId });
      if ((role === 'img' || role === 'image' || role === 'graphics-document' || role === 'graphics-symbol') && !name.trim()) problems.images.push({ role, backend: n.backendDOMNodeId });
    }
    for (const c of n.childIds ?? []) walk(c, n.ignored || SKIP_ROLES.has(role) ? depth : depth + 1);
  };
  for (const id of rootIds) walk(id, 0);
  for (const it of interactive) {
    if (!it.name.trim()) problems.unnamed.push({ role: it.role, backend: it.node.backendDOMNodeId });
    else if (!/[\p{L}\p{N}]/u.test(it.name)) problems.symbolOnly.push({ role: it.role, name: it.name, backend: it.node.backendDOMNodeId });
    const stateless = (it.role === 'switch' || it.role === 'checkbox' || it.role === 'menuitemcheckbox' || it.role === 'menuitemradio' || it.role === 'radio') && prop(it.node, 'checked') === undefined;
    const tabNoSel = it.role === 'tab' && prop(it.node, 'selected') === undefined;
    if (stateless || tabNoSel) problems.noState.push({ role: it.role, name: it.name, backend: it.node.backendDOMNodeId });
  }
  const groups = new Map();
  for (const it of interactive) { const k = `${it.role}|${it.name.trim().toLowerCase()}`; if (it.name.trim()) groups.set(k, [...(groups.get(k) ?? []), it.node.backendDOMNodeId]); }
  for (const [k, ids] of groups) if (ids.length > 1) problems.dupes.push({ key: k, count: ids.length, backends: ids.slice(0, 6) });
  // resolve DOM descriptions for the problems
  const wanted = new Set();
  for (const key of ['unnamed', 'symbolOnly', 'noState', 'images']) for (const p of problems[key].slice(0, 25)) wanted.add(p.backend);
  for (const d of problems.dupes) for (const b of d.backends) wanted.add(b);
  for (const p of problems.live) wanted.add(p.backend);
  const desc = await describeBackend(page, [...wanted].filter((x) => x != null));
  for (const key of ['unnamed', 'symbolOnly', 'noState', 'images', 'live']) for (const p of problems[key]) p.dom = desc.get(p.backend) ?? null;
  for (const d of problems.dupes) d.dom = d.backends.map((b) => desc.get(b) ?? null);
  // headings in order: a level that jumps by more than one
  const levels = problems.headings.map((h) => Number(h.level) || 0);
  const jumps = [];
  for (let i = 0; i < levels.length; i++) { const prevLevel = i === 0 ? null : levels[i - 1]; if (prevLevel !== null && levels[i] > prevLevel + 1) jumps.push({ from: prevLevel, to: levels[i], at: problems.headings[i].name }); }
  problems.headingJumps = jumps;
  problems.firstHeadingLevel = levels[0] ?? null;
  return { lines: lines.map(({ backend, ...rest }) => rest), problems, interactiveCount: interactive.length };
}

// ───────────────────────────────────────────────────────────────────────────────────────────────
// Keyboard
// ───────────────────────────────────────────────────────────────────────────────────────────────
async function activeInfo(page, scopeSel) {
  return page.evaluate((sel) => {
    const A = window.__a11y;
    const el = A.deepActive();
    if (!el || el === document.body || el === document.documentElement) return { body: true };
    const r = el.getBoundingClientRect();
    const scopes = A.scopes(sel, null);
    const inScope = scopes.some((s) => s === document.body || s.contains(el) || (el.getRootNode() instanceof ShadowRoot && s.contains(el.getRootNode().host)));
    const closedPanel = el.closest('#toc-panel:not(.open), #vocab-panel:not(.open), #overflow-menu:not(.open), #text-sheet:not(.open), #vocab-menu:not(.open)');
    const snap = A.focusSnap(el);
    window.__a11y.prevFocus = el;
    return { ...A.describe(el), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth, inScope, closedPanel: closedPanel ? A.selector(closedPanel) : null, ring: A.ring(el), snap, name: el.getAttribute('aria-label') || A.text(el), shadow: el.getRootNode() instanceof ShadowRoot };
  }, scopeSel);
}

/** Press Tab until focus comes back to where it started (or `max` stops); each stop with its ring. */
async function tabWalk(page, scopeSel, max, { fresh = false, shift = false } = {}) {
  if (fresh) await page.evaluate(() => { const a = window.__a11y.deepActive(); a?.blur?.(); document.body.setAttribute('tabindex', '-1'); document.body.focus(); document.body.removeAttribute('tabindex'); getSelection()?.removeAllRanges(); });
  const stops = [];
  const first = await activeInfo(page, scopeSel);
  const startedAt = first.body ? null : first;
  if (startedAt) stops.push({ ...first, start: true });
  let prev = startedAt;
  for (let i = 0; i < max; i++) {
    await page.key('Tab', { shift });
    await sleepShort();
    // the style of the previous stop now that it has lost focus
    const unfocused = await page.evaluate(() => (window.__a11y.prevFocus && window.__a11y.prevFocus.isConnected ? window.__a11y.focusSnap(window.__a11y.prevFocus) : null));
    if (prev && unfocused) prev.changesOnFocus = JSON.stringify({ ...prev.snap, transform: 0 }) !== JSON.stringify({ ...unfocused, transform: 0 });
    const cur = await activeInfo(page, scopeSel);
    if (cur.body) { stops.push({ left: 'focus left the document (browser chrome or body)' }); break; }
    if (startedAt && cur.sel === startedAt.sel && cur.text === startedAt.text && cur.rect.join() === startedAt.rect.join()) { stops.push({ ...cur, wrapped: true }); break; }
    if (stops.some((s) => s.sel === cur.sel && s.text === cur.text && s.rect?.join() === cur.rect.join())) { stops.push({ ...cur, repeated: true }); break; }
    stops.push(cur);
    prev = cur;
  }
  // order: does each stop come after the previous in reading order (top to bottom, then left to right)
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1].rect, b = stops[i].rect;
    if (!a || !b) continue;
    stops[i].movesUp = b[1] + b[3] / 2 < a[1] + a[3] / 2 - 12;
  }
  return stops;
}
const sleepShort = () => sleep(30);

/** All controls of the scope that are on screen and could take focus by Tab but were not visited. */
async function notReached(page, scopeSel, stops) {
  const visited = stops.filter((s) => s.sel).map((s) => `${s.sel}|${s.text}`);
  return page.evaluate((sel, seen) => {
    const A = window.__a11y; const out = [];
    for (const el of A.clickables(A.scopes(sel, null))) {
      if (!A.rendered(el) || A.hiddenClass(el)) continue;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.right <= 0 || r.left >= innerWidth) continue;
      if (el.tagName === 'LABEL' || A.disabled(el)) continue;
      if (el.tagName === 'INPUT' && (r.width < 2)) continue;
      const key = `${A.selector(el)}|${A.text(el)}`;
      if (seen.includes(key)) continue;
      out.push({ sel: A.selector(el), text: A.text(el), tabindex: el.getAttribute('tabindex'), role: el.getAttribute('role'), disabled: el.disabled === true });
    }
    return out;
  }, scopeSel, visited);
}

// ───────────────────────────────────────────────────────────────────────────────────────────────
// Main
// ───────────────────────────────────────────────────────────────────────────────────────────────
async function main() {
  const o = parseArgs(process.argv.slice(2));
  const chromePath = findChrome();
  if (!chromePath) { console.log('No Chrome found.'); return 77; }
  if (!o.reuse || !existsSync(join(BUILD, 'index.html'))) { build(); console.log(`built ${BUILD}`); }
  if (o.buildOnly) return 0;
  const size = SIZES[o.size];
  if (!size) throw new Error(`unknown size ${o.size}`);
  const server = await startPreview(await freePort());
  const work = mkdtempSync(join(tmpdir(), 'hilight-a11y-'));
  const books = writeBooks(join(work, 'books'));
  const notAnEpub = join(work, 'notes.txt');
  writeFileSync(notAnEpub, 'Not a book.\n');
  const fixtures = JSON.parse(readFileSync(join(E2E, 'fixtures', 'wiktionary.json'), 'utf8'));
  const chrome = await launchChrome(chromePath);
  const connection = await Connection.open(chrome.url);
  const tag = `${o.mode}-${o.theme}-${o.size}${o.textsize ? `-t${o.textsize}` : ''}${o.rootfont ? `-f${o.rootfont}` : ''}${o.mode === 'motion' ? `-reduce-${o.reduce}` : ''}`;
  const dir = join(o.out, 'raw');
  const shots = join(o.out, 'shots', tag);
  mkdirSync(dir, { recursive: true });
  mkdirSync(shots, { recursive: true });
  const result = { tag, options: { ...o, out: undefined }, surfaces: {}, notes: [] };
  try {
    const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(connection, { targetId, sessionId, mobile: size.mobile, width: size.width, height: size.height, origin: server.origin, fixtures, live: { fonts: false, wiktionary: false } });
    await page.init();
    await page.session.send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: size.dpr, mobile: size.mobile });
    await page.session.send('DOM.enable').catch(() => {});
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: LIB });
    await page.clearStorage();
    const storage = [`localStorage.setItem('hilight-theme', ${JSON.stringify(o.theme)});`];
    if (o.textsize) storage.push(`localStorage.setItem('hilight-text-size', ${JSON.stringify(o.textsize)});`);
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { ${storage.join(' ')} } catch (e) {}` });
    if (o.rootfont) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html { font-size: ${Number(o.rootfont)}% !important; }'; document.head.appendChild(s); });` });
    // motion: the harness reduces motion by default (so its own waits are short); this audit decides.
    const media = [{ name: 'prefers-reduced-motion', value: o.mode === 'motion' && o.reduce === 'no' ? 'no-preference' : o.mode === 'motion' ? 'reduce' : 'reduce' }];
    if (o.mode === 'forced') media.push({ name: 'forced-colors', value: 'active' });
    await page.session.send('Emulation.setEmulatedMedia', { features: media });
    await page.goto(server.url);

    const surfaceNames = [];
    const cur = { name: null };

    /** Everything measured on the open surface, according to the mode. */
    async function survey(name, { scope = null, index = null, opener = null, keys = true, fresh = false, closeBy = null, expectModal = false } = {}) {
      if (o.only && !o.only.some((x) => name.startsWith(x))) return;
      surfaceNames.push(name);
      const rec = { name, scope, index };
      result.surfaces[name] = rec;
      cur.name = name;
      await settle(page, o.mode === 'motion' ? 40 : 250);
      try {
        if (o.mode === 'measure') await measureSurface(rec, scope, index);
        else if (o.mode === 'keys' && keys) await keySurface(rec, scope, { fresh, closeBy, opener, expectModal });
        else if (o.mode === 'layout') rec.layout = await page.evaluate((s, i) => window.__a11y.layout(window.__a11y.scopes(s, i)), scope, index);
        else if (o.mode === 'motion') await motionSurface(rec);
        else if (o.mode === 'forced') await forcedSurface(rec, scope);
      } catch (error) {
        rec.error = String(error.stack ?? error).split('\n').slice(0, 3).join(' | ');
        console.log(`  ${name}: ${rec.error}`);
      }
      console.log(`  ${tag}: ${name}`);
    }

    async function measureSurface(rec, scope, index) {
      const A = (fn, ...args) => page.evaluate(fn, ...args);
      rec.texts = await A((s, i) => window.__a11y.texts(window.__a11y.scopes(s, i)), scope, index);
      // complex backgrounds: sample the pixels
      const complex = rec.texts.filter((t) => t.complex && !t.disabled);
      if (complex.length) {
        const { data } = await page.session.send('Page.captureScreenshot', { format: 'png' });
        const px = await A((url, rects, scale) => window.__a11y.pixelRatios(url, rects, scale), `data:image/png;base64,${data}`, complex.map((t) => t.rect), size.dpr);
        complex.forEach((t, i) => (t.pixel = px[i]));
      }
      rec.targets = await A((s, i) => window.__a11y.targets(window.__a11y.scopes(s, i)), scope, index);
      rec.controlMarks = await A((s, i) => window.__a11y.marksOfControls(window.__a11y.scopes(s, i)), scope, index);
      rec.dom = await A((s, i) => window.__a11y.dom(window.__a11y.scopes(s, i)), scope, index);
      rec.page = await A(() => window.__a11y.page());
      rec.ax = await axReport(page, scope, index);
      rec.announcements = await A(() => window.__a11y.drainLog());
      if (rec.name === 'focus-mode') rec.marks = await A(() => window.__a11y.marks());
      if (rec.name === 'reading') { rec.marks = await A(() => window.__a11y.marks()); rec.closedPanels = await A(() => window.__a11y.closedPanels()); }
      // screenshot with failures outlined
      const boxes = [];
      for (const t of rec.texts) if (!t.disabled && (t.pixel ? t.pixel.ratio < t.need - 0.01 && t.ratio < t.need : t.ratio < t.need)) boxes.push({ rect: t.rect, color: '#ff00ff' });
      for (const t of rec.targets) if (!t.disabled && ((t.hitW ?? t.w) < 24 || (t.hitH ?? t.h) < 24)) boxes.push({ rect: t.rect, color: '#ff8800' });
      else if (!t.disabled && size.mobile && ((t.hitW ?? t.w) < 44 || (t.hitH ?? t.h) < 44)) boxes.push({ rect: t.rect, color: '#ffd400' });
      if (boxes.length) {
        await page.evaluate((items) => window.__a11y.outline(items), boxes);
        await page.screenshot(join(shots, `${rec.name}.png`));
        await page.evaluate(() => window.__a11y.clearOutline());
        rec.screenshot = `${rec.name}.png`;
      } else await page.screenshot(join(shots, `${rec.name}.png`));
    }

    async function keySurface(rec, scope, { fresh, closeBy, opener, expectModal }) {
      rec.opener = opener;
      rec.focusOnOpen = await activeInfo(page, scope);
      rec.stops = await tabWalk(page, scope, o.maxTabs, { fresh });
      rec.notInTabOrder = await notReached(page, scope, rec.stops);
      rec.expectModal = expectModal;
      rec.leftScope = rec.stops.filter((s) => s.sel && !s.inScope).map((s) => `${s.sel} "${s.text}"`);
      rec.stopCount = rec.stops.filter((s) => s.sel).length;
      rec.noRing = rec.stops.filter((s) => s.sel && s.ring && s.ring.kind === 'none' && s.changesOnFocus === false).map((s) => `${s.sel} "${s.text}"`);
      // A ring drawn wholly inside the element (outline-offset at or below minus its width) is seen against the element's own
      // fill only; one drawn outside it (offset 0 or more) against what is around it; one across its edge against both.
      rec.weakRing = rec.stops.filter((s) => s.sel && s.ring && s.ring.outside != null && Math.min(s.ring.offset <= -s.ring.width ? 99 : s.ring.outside, s.ring.offset >= 0 ? 99 : s.ring.inside) < 3).map((s) => ({ el: `${s.sel} "${s.text}"`, ring: s.ring }));
      rec.notVisibleFocus = rec.stops.filter((s) => s.sel && s.changesOnFocus === false && !(s.ring && s.ring.width > 0)).map((s) => `${s.sel} "${s.text}"`);
      rec.offscreenFocus = rec.stops.filter((s) => s.sel && !s.inView).map((s) => `${s.sel} "${s.text}"`);
      rec.intoClosedPanel = rec.stops.filter((s) => s.closedPanel).map((s) => `${s.sel} in ${s.closedPanel}`);
      rec.upMoves = rec.stops.filter((s) => s.movesUp).map((s) => `${s.sel} "${s.text}" (y ${s.rect[1]})`);
      // A definition that Tab opened (the word-by-word mode) stays open: close it so that later surfaces start clean.
      if (!rec.name.startsWith('popup') && !rec.name.startsWith('phrase') && (await page.evaluate(() => window.__e2e.popup() !== null))) {
        rec.leftPopupOpen = true;
        await page.key('Escape');
        await pause(page, 300);
        rec.focusAfterPopupEscape = await page.evaluate(() => window.__a11y.describe(window.__a11y.deepActive()));
      }
    }

    async function motionSurface(rec) {
      rec.running = await page.evaluate(() => window.__a11y.running());
      rec.started = await page.evaluate(() => window.__a11y.drainMotion());
      rec.smoothScroll = await page.evaluate(() => window.__a11y.smooth());
    }

    async function forcedSurface(rec, scope) {
      rec.forced = await page.evaluate(() => matchMedia('(forced-colors: active)').matches);
      rec.marks = rec.name === 'reading' ? await page.evaluate(() => window.__a11y.marks()) : undefined;
      rec.controls = await page.evaluate((s) => window.__a11y.marksOfControls(window.__a11y.scopes(s, null)).slice(0, 40), scope);
      rec.texts = (await page.evaluate((s) => window.__a11y.texts(window.__a11y.scopes(s, null)), scope)).filter((t) => t.ratio < t.need && !t.disabled).slice(0, 20);
      await page.screenshot(join(shots, `${rec.name}.png`));
    }

    /** Close what is open with Escape, and record where focus went. */
    async function closeAll(rec) {
      for (let i = 0; i < 4; i++) {
        const open = await page.evaluate(() => document.querySelector('.modal[open], #toc-panel.open, #vocab-panel.open, #overflow-menu.open, #text-sheet.open') !== null || window.__e2e.popup() !== null);
        if (!open) break;
        await page.key('Escape');
        await pause(page, 220);
      }
      if (rec && o.mode === 'keys') {
        await pause(page, 200);
        rec.focusAfterEscape = await page.evaluate(() => window.__a11y.describe(window.__a11y.deepActive()));
      }
    }
    /** Open a surface through a button in the toolbar and wait for it. */
    async function openVia(name, within, ready, partial = false) {
      await page.clickButton(name, { within, partial });
      await page.waitFor(ready, { message: `${name} open` });
    }
    const step = async (name, fn) => {
      try { await fn(); } catch (error) {
        result.notes.push(`${name} failed: ${String(error.message).split('\n')[0]}`);
        console.log(`  ${o.size}: ${name} failed: ${String(error.message).split('\n')[0]}`);
        await page.screenshot(join(shots, `failed-${name}.png`)).catch(() => {});
        for (let i = 0; i < 4; i++) await page.key('Escape').catch(() => {});
      }
    };
    const openerOf = (label, within) => ({ label, within });
    const afterClose = async (name, label) => { const r = result.surfaces[name]; if (r && o.mode === 'keys') r.openerLabel = label; };

    // ── The start screen ──
    await step('upload', async () => {
      await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen' });
      await survey('upload', { scope: '#upload-area', fresh: true, keys: true });
    });
    await step('error-toast', async () => {
      await page.setInputFiles('input[type="file"][accept*=".epub"]', [notAnEpub]);
      await page.waitFor(() => document.querySelector('.error-toast'), { message: 'an error toast' });
      await survey('toast-error', { scope: '.toast-area', keys: false });
      await page.waitFor(() => !document.querySelector('.error-toast'), { timeout: 15_000, message: 'the error gone' });
    });

    if (o.mode === 'probe') {
      await probeMode(page, books, result, shots);
    } else if (o.mode === 'lang') {
      await langMode(page, books, server, result, shots, size);
    } else {
      await page.setInputFiles('input[type="file"][accept*=".epub"]', [books.spanish]);
      await page.waitFor(() => document.querySelector('#upload-area')?.classList.contains('hidden') && !window.__e2e.busy() && document.querySelector('#book-title')?.textContent, { timeout: 30_000, message: 'the book' });
      await pause(page, 400);
      await step('reading', () => survey('reading', { scope: null, fresh: true }));

      await step('popup', async () => {
        const rect = await page.wordRect('casa', 0, { scroll: true });
        await pause(page, 250);
        const fresh = await page.wordRect('casa', 0);
        if (!fresh) throw new Error('no word casa');
        await page.longPress(fresh.x, fresh.y);
        await page.waitFor(() => window.__e2e.popup() && !window.__e2e.popup().querySelector('.hl-popup-loading, .hl-ph-line'), { timeout: 30_000, message: 'the popup' });
        await pause(page, 300);
        await survey('popup', { scope: '.hl-popup[role=dialog]', fresh: false, closeBy: 'Escape' });
        if (o.mode === 'measure' || o.mode === 'keys') await popupReading(page, result, o);
        await page.key('Escape').catch(() => {});
        await closeAll(result.surfaces.popup);
      });

      // Two saved phrases, so that the Phrases list has entries (as e2e/elements-audit.mjs does).
      const savePhrase = async (skip) => {
        const run = await page.evaluate((skipLines) => {
          const h = window.__e2e; const words = h.words(); let found = 0;
          for (let i = 0; i + 2 < words.length; i++) {
            const three = words.slice(i, i + 3); const rects = three.map((s) => s.getBoundingClientRect());
            if (!three.every((s) => h.inView(s)) || three[0].closest('h1, h2, h3') || rects.some((r) => Math.abs(r.top - rects[0].top) > 2) || rects[0].top < 120) continue;
            if (found++ < skipLines) continue;
            return three.map((s) => h.rect(s));
          }
          return null;
        }, skip);
        if (!run) throw new Error('no three words on a line');
        const [a, , c] = run;
        const points = Array.from({ length: 13 }, (_, i) => ({ x: a.x + ((c.x - a.x) * i) / 12, y: a.y }));
        if (size.mobile) {
          await page.touch('touchStart', [points[0]]);
          for (const p of points.slice(1)) { await pause(page, 16); await page.touch('touchMove', [p]); }
          await page.touch('touchEnd', []);
        } else {
          await page.mouse('mouseMoved', a.x, a.y);
          await page.mouse('mousePressed', a.x, a.y, { button: 'left', buttons: 1, clickCount: 1 });
          for (const p of points.slice(1)) { await pause(page, 16); await page.mouse('mouseMoved', p.x, p.y, { button: 'left', buttons: 1 }); }
          await page.mouse('mouseReleased', c.x, c.y, { button: 'left', buttons: 0, clickCount: 1 });
        }
        await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
        await page.waitFor(() => !/Translating/.test(window.__e2e.popup()?.textContent ?? ''), { timeout: 30_000, message: 'translation settled' }).catch(() => {});
      };
      await step('phrase-sheet', async () => {
        await savePhrase(0);
        await pause(page, 300);
        await survey('phrase-sheet', { scope: '.hl-popup[role=dialog]', closeBy: 'Escape' });
        if (o.mode === 'measure' || o.mode === 'keys') await popupReading(page, result, o, 'phrase-sheet');
        const rect = await page.evaluate(() => { const b = [...window.__e2e.popup().querySelectorAll('.status-choice button')].find((x) => x.textContent.trim().startsWith('Learning')); return b ? window.__e2e.rect(b) : null; });
        if (rect) await page.click(rect.x, rect.y);
        await pause(page, 400);
        await page.waitFor(() => document.querySelector('.toast-area > *') === null, { timeout: 12_000, interval: 200, message: 'toasts gone' }).catch(() => {});
        await closeAll(result.surfaces['phrase-sheet']);
        await savePhrase(1);
        const k = await page.evaluate(() => { const b = [...window.__e2e.popup().querySelectorAll('.status-choice button')].find((x) => x.textContent.trim().startsWith('Known')); return b ? window.__e2e.rect(b) : null; });
        if (k) await page.click(k.x, k.y);
        await pause(page, 400);
        await page.waitFor(() => document.querySelector('.toast-area > *') === null, { timeout: 12_000, interval: 200, message: 'toasts gone' }).catch(() => {});
        await closeAll(null);
      });

      await step('more-menu', async () => {
        await openVia('More', '.reader-toolbar', () => document.querySelector('#overflow-menu.open'));
        await survey('more-menu', { scope: '#overflow-menu', opener: 'More' });
        await closeAll(result.surfaces['more-menu']);
      });
      await step('text-sheet', async () => {
        await openVia('Text', '.reader-toolbar', () => document.querySelector('#text-sheet.open'));
        await survey('text-sheet', { scope: '#text-sheet', opener: 'Text' });
        await closeAll(result.surfaces['text-sheet']);
      });
      await step('contents', async () => {
        await openVia('Contents', '.reader-toolbar', () => document.querySelector('#toc-panel.open .toc-link'));
        await pause(page, 300);
        await survey('contents', { scope: '#toc-panel', opener: 'Contents' });
        await closeAll(result.surfaces.contents);
      });
      await step('vocab', async () => {
        await openVia('Vocab', '.reader-toolbar', () => document.querySelector('#vocab-panel.open .vb-list, #vocab-panel.open .vb-empty'));
        await pause(page, 300);
        await survey('vocab-words', { scope: '#vocab-panel', opener: 'Vocab' });
        await page.choose('Show', 'phrases', { within: '#vocab-panel' });
        await pause(page, 300);
        await survey('vocab-phrases', { scope: '#vocab-panel', keys: false });
        await page.choose('Show', 'book', { within: '#vocab-panel' });
        await pause(page, 200);
        const fresh = await page.evaluate(() => { const b = document.querySelector('#vocab-panel .vb-row-btn'); if (!b) return null; b.scrollIntoView({ block: 'center' }); return window.__e2e.rect(b); });
        if (fresh) {
          await pause(page, 150);
          const f2 = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row-btn')));
          await page.click(f2.x, f2.y);
          await page.waitFor(() => document.querySelector('#vocab-panel .vb-peek'), { timeout: 30_000, message: 'peek' });
          await survey('vocab-peek', { scope: '#vocab-panel', keys: false });
          await page.clickButton('Open entry', { within: '#vocab-panel' });
          await page.waitFor(() => document.querySelector('#vocab-panel .vb-entry'), { timeout: 30_000, message: 'entry' });
          await survey('vocab-entry', { scope: '#vocab-panel', keys: false });
          await page.clickButton('Vocabulary', { within: '#vocab-panel', partial: true });
        }
        await page.clickButton('More', { within: '#vocab-panel' });
        await page.waitFor(() => document.querySelector('#vocab-menu.open'), { message: 'vocab menu' });
        await survey('vocab-menu', { scope: '#vocab-menu', opener: 'More (vocabulary)' });
        await page.key('Escape');
        await pause(page, 200);
      });

      // Practice: two learning words, then the start screen, a card, the answer, the end.
      await step('practice', async () => {
        await page.evaluate(() => document.querySelectorAll('.toast-area .toast-close').forEach((b) => b.click()));
        await closeAll(null);
        for (const word of ['casa', 'hablaba']) {
          for (let i = 0; i < 6; i++) {
            const rect = await page.wordRect(word, 0, { scroll: true });
            if (!rect || rect.level === '1') break;
            await page.click(rect.x, rect.y);
            await page.waitFor((w, l) => window.__e2e.levelsOf(w)[0] !== l, { message: `"${word}" changed` }, word, rect.level);
          }
        }
        await page.evaluate(() => {
          const others = [...new Set(window.__e2e.words().filter((s) => s.dataset.level === '1').map((s) => s.dataset.word))].filter((w) => w !== 'casa' && w !== 'hablaba');
          const later = Date.now() + 30 * 86_400_000;
          localStorage.setItem('hilight-practice', JSON.stringify({ es: Object.fromEntries(others.map((w) => [w, { box: 3, due: later }])) }));
        });
        await page.evaluate(() => document.querySelectorAll('.toast-area .toast-close').forEach((b) => b.click()));
        await openVia('Vocab', '.reader-toolbar', () => document.querySelector('#vocab-panel.open'));
        await page.evaluate(() => document.querySelector('#vocab-panel .vocab-practice-btn').click());
        await page.waitFor(() => document.querySelector('.practice-start'), { message: 'practice start' });
        await survey('practice-start', { scope: '.practice', opener: 'Practice (in the vocabulary panel)' });
        await page.evaluate(() => { document.querySelector('.practice-source:last-of-type')?.click(); }); await page.evaluate(() => document.querySelector('.practice-start').click());
        await page.waitFor(() => document.querySelector('.practice-card'), { message: 'a card' });
        await pause(page, 200);
        await survey('practice-card-front', { scope: '.practice' });
        await page.evaluate(() => (document.querySelector('.practice-choice') ?? document.querySelector('.practice-show'))?.click());
        await page.waitFor(() => document.querySelector('.practice-answer, .practice-choice.right'), { timeout: 30_000, message: 'the answer' });
        await pause(page, 200);
        await survey('practice-card-back', { scope: '.practice' });
        for (let i = 0; i < 3 && !(await page.evaluate(() => document.querySelector('.practice-end') !== null)); i++) {
          await page.evaluate(() => document.querySelector('.practice-knew, .practice-next')?.click());
          await pause(page, 400);
          if (await page.evaluate(() => document.querySelector('.practice-show, .practice-choice:not(:disabled)') !== null)) { await page.evaluate(() => (document.querySelector('.practice-choice') ?? document.querySelector('.practice-show'))?.click()); await pause(page, 400); }
        }
        await page.waitFor(() => document.querySelector('.practice-end'), { timeout: 10_000, message: 'practice end' });
        await survey('practice-end', { scope: '.practice' });
        await closeAll(result.surfaces['practice-end']);
        await closeAll(null);
      });

      await step('settings', async () => {
        await page.evaluate(() => document.querySelectorAll('.toast-area .toast-close').forEach((b) => b.click()));
        await openVia('More', '.reader-toolbar', () => document.querySelector('#overflow-menu.open'));
        await page.clickButton('Settings', { within: '#overflow-menu', partial: true });
        await page.waitFor(() => document.querySelector('.modal .book-tabs'), { message: 'Settings' });
        // Six levels: the most.
        await turnSettingsTo(page, 'try', 'marks');
        for (let i = 0; i < 4; i++) {
          const added = await page.evaluate(() => { const b = [...document.querySelectorAll('.modal .level-add')][0]; if (!b || b.disabled) return false; b.click(); return true; });
          if (!added) break;
          await pause(page, 250);
        }
        // Each page of the book (and each tab of Try on your book), surveyed from its top.
        for (const [at, tab] of [['contents'], ['try', 'page'], ['try', 'marks'], ['try', 'taps'], ['try', 'sound'], ['study'], ['fix'], ['data']]) {
          await turnSettingsTo(page, at, tab ?? null);
          await page.evaluate(() => document.querySelector('.modal-body')?.scrollTo(0, 0));
          await pause(page, 150);
          await survey(`settings-${tab ?? at}`, { scope: '.modal .book-page', index: 0, keys: false });
        }
        await turnSettingsTo(page, 'contents');
        // keyboard walk of the whole dialog once
        await page.evaluate(() => document.querySelector('.modal-body')?.scrollTo(0, 0));
        await survey('settings-dialog', { scope: 'dialog.modal[open]', opener: 'More > Settings', expectModal: true, keys: true });
        await closeAll(result.surfaces['settings-dialog']);
      });
      await step('help', async () => {
        await openVia('More', '.reader-toolbar', () => document.querySelector('#overflow-menu.open'));
        await page.clickButton('Help', { within: '#overflow-menu', partial: true });
        await page.waitFor(() => document.querySelector('.help-content'), { message: 'Help' });
        await survey('help', { scope: 'dialog.modal[open]', opener: 'More > Help', expectModal: true });
        await closeAll(result.surfaces.help);
      });
      await step('undo-toast', async () => {
        await page.key('k');
        await page.waitFor(() => document.querySelector('.undo-toast'), { message: 'undo toast' });
        await survey('toast-undo', { scope: '.toast-area', keys: true, fresh: false });
        await page.waitFor(() => document.querySelector('.toast-area > *') === null, { timeout: 15_000, interval: 200, message: 'toast gone' }).catch(() => {});
      });
      await step('focus', async () => {
        await openVia('More', '.reader-toolbar', () => document.querySelector('#overflow-menu.open'));
        await page.clickButton('Focus', { within: '#overflow-menu', partial: true });
        await page.waitFor(() => document.querySelector('.app.focus-mode'), { message: 'focus mode' });
        await survey('focus-mode', { scope: null, fresh: true });
        await page.clickButton('Exit focus mode', { within: '#focus-bar' });
      });
      if (!size.mobile) {
        await step('reference', async () => {
          await openVia('More', '.reader-toolbar', () => document.querySelector('#overflow-menu.open'));
          await page.clickButton('Reference', { within: '#overflow-menu', partial: true });
          await page.waitFor(() => document.querySelector('#ref-pane'), { message: 'reference pane' });
          await pause(page, 300);
          await survey('reference', { scope: '#ref-pane', opener: 'More > Reference' });
          await page.clickButton('Close reference', { within: '#ref-pane' });
        });
      }
      if (o.mode === 'forced') await forcedExtras(page, result, shots, size);
    }
    result.errors = page.errors.slice(0, 10);
    result.unexpectedRequests = page.unexpectedRequests.slice(0, 10);
    await page.close();
  } finally {
    writeFileSync(join(dir, `${tag}.json`), JSON.stringify(result));
    try { connection.close(); } catch {}
    await chrome.stop();
    server.stop();
    rmSync(work, { recursive: true, force: true });
  }
  console.log(`wrote ${join(dir, `${tag}.json`)}`);
  return 0;
}

/** Keyboard scenarios started from the keyboard, as a person without a pointer would: Tab into the book, menus by Enter and arrows. */
async function probeMode(page, books, result, shots) {
  const probe = (result.probe = {});
  const active = () => page.evaluate(() => window.__a11y.describe(window.__a11y.deepActive()));
  const open = () => page.evaluate(() => ({ popup: window.__e2e.popup() !== null, menu: document.querySelector('#overflow-menu.open, #vocab-menu.open') !== null, text: document.querySelector('#text-sheet.open') !== null, toc: document.querySelector('#toc-panel.open') !== null, vocab: document.querySelector('#vocab-panel.open') !== null, dialog: document.querySelector('dialog[open]') !== null }));
  const seq = async (keys) => {
    const out = [];
    for (const k of keys) {
      await page.key(k.replace('Shift+', ''), { shift: k.startsWith('Shift+') });
      await pause(page, 120);
      out.push({ key: k, active: await active(), open: await open() });
    }
    return out;
  };
  /** Reach a control the way a keyboard user does: from the page, Shift+Tab until it has focus (the count is recorded). */
  const focusButton = async (selector) => {
    await page.evaluate(() => { window.__a11y.deepActive()?.blur?.(); getSelection()?.removeAllRanges(); });
    for (let n = 1; n <= 60; n++) {
      await page.key('Tab', { shift: true });
      await pause(page, 40);
      const hit = await page.evaluate((s) => { const a = window.__a11y.deepActive(); return a && a.matches?.(s) ? window.__a11y.describe(a) : null; }, selector);
      if (hit) return { ...hit, shiftTabsNeeded: n };
    }
    return { text: null, shiftTabsNeeded: null };
  };
  const esc = async () => { for (let i = 0; i < 3; i++) { await page.key('Escape'); await pause(page, 150); } };
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [books.spanish]);
  await page.waitFor(() => document.querySelector('#upload-area')?.classList.contains('hidden') && !window.__e2e.busy() && document.querySelector('#book-title')?.textContent, { timeout: 30_000, message: 'the book' });
  await pause(page, 500);
  // 1. From the top of the page, ten Tabs, then Escape, then more.
  await page.evaluate(() => { window.__a11y.deepActive()?.blur?.(); getSelection()?.removeAllRanges(); });
  probe.shiftTabFromBody = await seq(Array(18).fill('Shift+Tab'));
  await page.evaluate(() => { window.__a11y.deepActive()?.blur?.(); getSelection()?.removeAllRanges(); });
  probe.tabFromTop = await seq(Array(10).fill('Tab'));
  probe.escapeThenTab = await seq(['Escape', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab']);
  probe.shiftTabBack = await seq(Array(6).fill('Shift+Tab'));
  await esc();
  // 2. Menus, sheets and panels by keyboard.
  for (const [name, id] of [['more', 'btn-overflow'], ['text', 'btn-text'], ['contents', 'btn-toc'], ['vocab', 'btn-vocab']]) {
    await esc();
    const start = await focusButton(`#${id}`);
    const keys = name === 'more' ? ['Enter', 'ArrowDown', 'ArrowDown', 'End', 'Home', 'Tab', 'Tab', 'Escape'] : ['Enter', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Escape'];
    probe[name] = { start, steps: await seq(keys) };
    await esc();
  }
  // 3. The vocabulary panel's More menu.
  probe.vocabOpenerReach = await focusButton('#btn-vocab');
  await page.key('Enter');
  await pause(page, 500);
  probe.vocabPanelStart = await active();
  probe.vocabMoreReach = [];
  for (let n = 1; n <= 8; n++) { await page.key('Tab'); await pause(page, 60); const a = await active(); probe.vocabMoreReach.push(a?.text); if (a?.sel?.includes('vocab-more-btn')) break; }
  probe.vocabMenu = await seq(['Enter','ArrowDown', 'ArrowDown', 'ArrowUp', 'End', 'Tab', 'Escape']);
  await esc();
  // 4. Practice from the keyboard with a book open.
  probe.practiceKey = await seq(['p', 'r']);
  await esc();
  // 5. Words by keyboard.
  await page.evaluate(() => { window.__a11y.deepActive()?.blur?.(); });
  probe.wordKeys = await seq(['Tab', 'Tab', 'Tab', 'n', 'p', '2', 'Escape']);
  await esc();
  // 6. A toast: after marking a word with k, can Undo be reached with the keyboard?
  await page.evaluate(() => { window.__a11y.deepActive()?.blur?.(); });
  probe.toast = await seq(['Tab', 'k', 'Escape', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']);
  probe.toastPresent = await page.evaluate(() => [...document.querySelectorAll('.toast-area > *')].map((e) => ({ cls: e.className, text: e.textContent.trim().slice(0, 60) })));
  probe.toastText = await page.evaluate(() => document.querySelector('.toast-area')?.textContent ?? null);
  await page.screenshot(join(shots, 'probe-end.png'));
}

/** Reading order of the open popup or sheet (the accessibility tree in order), and what a click on a level announces. */
async function popupReading(page, result, o, key = 'popup') {
  const rec = result.surfaces[key];
  if (!rec) return;
  try {
    const ax = await axReport(page, '.hl-popup[role=dialog]');
    rec.readingOrder = ax.lines.map((l) => `${'  '.repeat(Math.min(l.depth, 8))}${l.role} "${l.name}"${l.props.length ? ' [' + l.props.join(', ') + ']' : ''}`);
    rec.domOrder = await page.evaluate(() => {
      const A = window.__a11y; const p = window.__e2e.popup(); if (!p) return null;
      const items = [];
      for (const e of p.querySelectorAll('button, [role=button], h1, h2, h3, p, li, .hl-popup-word, .hl-popup-state, [aria-live], [role=group], [role=radiogroup], input, textarea, select')) {
        if (!A.rendered(e)) continue;
        const r = e.getBoundingClientRect();
        items.push({ sel: A.selector(e), text: A.text(e).slice(0, 40), y: Math.round(r.top), x: Math.round(r.left), hiddenFromAT: e.closest('[aria-hidden="true"]') !== null });
      }
      return items;
    });
    rec.groups = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('[role=group], [role=radiogroup], fieldset')].map((g) => ({ sel: window.__a11y.selector(g), label: g.getAttribute('aria-label') || g.getAttribute('aria-labelledby') || g.querySelector('legend')?.textContent || null, children: [...g.querySelectorAll('button')].map((b) => ({ text: window.__a11y.text(b), pressed: b.getAttribute('aria-pressed'), checked: b.getAttribute('aria-checked'), current: b.getAttribute('aria-current'), cls: [...b.classList].join(' ') })) })));
    // The state line: click a level button and see what is announced.
    await page.evaluate(() => window.__a11y.drainLog());
    const before = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.status-choice button, .hl-popup-status button')].map((b) => ({ text: b.textContent.trim().slice(0, 20), aria: b.getAttribute('aria-pressed') ?? b.getAttribute('aria-checked') ?? b.getAttribute('aria-current'), cls: b.className })));
    rec.levelButtonsBefore = before;
    if (key === 'popup') {
      const rect = await page.evaluate(() => { const bs = [...window.__e2e.popup().querySelectorAll('.status-choice button, .hl-popup-status button')]; const b = bs.find((x) => /Learning|Familiar/.test(x.textContent)) ?? bs[1]; return b ? window.__e2e.rect(b) : null; });
      if (rect) {
        await page.click(rect.x, rect.y);
        await pause(page, 600);
        rec.announcementsAfterLevelClick = await page.evaluate(() => window.__a11y.drainLog());
        rec.levelButtonsAfter = await page.evaluate(() => [...(window.__e2e.popup()?.querySelectorAll('.status-choice button, .hl-popup-status button') ?? [])].map((b) => ({ text: b.textContent.trim().slice(0, 20), aria: b.getAttribute('aria-pressed') ?? b.getAttribute('aria-checked') ?? b.getAttribute('aria-current'), cls: b.className })));
      }
    }
  } catch (error) {
    rec.readingError = String(error.message).split('\n')[0];
  }
}

/** Forced colours: the ring of levels while a finger holds a word, and the marks of the six levels in Settings. */
async function forcedExtras(page, result, shots, size) {
  if (!size.mobile) return;
  try {
    const rect = await page.wordRect('casa', 0, { scroll: true });
    await pause(page, 250);
    const w = await page.wordRect('casa', 0);
    await page.touch('touchStart', [{ x: w.x, y: w.y }]);
    await pause(page, 750);
    await page.touch('touchMove', [{ x: w.x, y: w.y - 18 }]);
    await pause(page, 150);
    await page.touch('touchMove', [{ x: w.x, y: w.y - 40 }]);
    await pause(page, 300);
    const ring = await page.evaluate(() => {
      const r = document.querySelector('.level-ring'); if (!r) return null;
      const cs = (e) => { const s = getComputedStyle(e); return { fill: s.fill, stroke: s.stroke, strokeWidth: s.strokeWidth, color: s.color, bg: s.backgroundColor, fontWeight: s.fontWeight, deco: s.textDecorationLine, outline: s.outlineStyle }; };
      return { sectors: [...r.querySelectorAll('.level-ring-sector')].map((e) => ({ cls: e.getAttribute('class'), ...cs(e) })), labels: [...r.querySelectorAll('.level-ring-label')].map((e) => ({ cls: e.getAttribute('class'), text: e.textContent, ...cs(e) })), solid: r.querySelector('.level-ring-solid') ? cs(r.querySelector('.level-ring-solid')) : null, edge: r.querySelector('.level-ring-forced-hover') ? cs(r.querySelector('.level-ring-forced-hover')) : null };
    });
    result.ringForced = ring;
    await page.screenshot(join(shots, 'ring.png'));
    await page.touch('touchEnd', []);
    await pause(page, 400);
    await page.key('Escape').catch(() => {});
  } catch (error) {
    result.notes.push(`ring: ${String(error.message).split('\n')[0]}`);
  }
}

/** lang and dir of the book, the popup, lists and the practice card, in three books. */
async function langMode(page, books, server, result, shots, size) {
  const langs = [];
  for (const [name, path, words] of [['spanish', books.spanish, ['casa']], ['arabic', books.arabic, null], ['japanese', books.japanese, null]]) {
    if (!path) continue;
    try {
      await page.goto(server.url);
      await page.evaluate(() => { localStorage.setItem('hilight-theme', 'light'); });
      await page.setInputFiles('input[type="file"][accept*=".epub"]', [path]);
      await page.waitFor(() => document.querySelector('#upload-area')?.classList.contains('hidden') && !window.__e2e.busy() && document.querySelector('#book-title')?.textContent, { timeout: 30_000, message: `the ${name} book` });
      await pause(page, 500);
      const rec = { book: name };
      rec.page = await page.evaluate(() => window.__a11y.page());
      rec.book = await page.evaluate(() => {
        const A = window.__a11y; const host = document.querySelector('.epub-scroller > div'); const root = host?.shadowRoot;
        const w = root?.querySelector('.hl-word:not([data-cont])'); const bc = root?.querySelector('.book-content');
        return { host: host ? { lang: host.getAttribute('lang'), dir: host.getAttribute('dir'), writing: host.getAttribute('data-writing') } : null, content: bc ? A.langOf(bc) : null, word: w ? { text: w.textContent, ...A.langOf(w) } : null, title: document.querySelector('#book-title') ? { text: document.querySelector('#book-title').textContent, ...A.langOf(document.querySelector('#book-title')) } : null, bottomBar: document.querySelector('#bottom-bar') ? A.langOf(document.querySelector('#bottom-bar')) : null };
      });
      const target = await page.evaluate(() => { const w = window.__e2e.words().find((s) => window.__e2e.inView(s)); return w ? w.textContent : null; });
      if (target) {
        const r = await page.wordRect(target, 0, { scroll: true });
        await pause(page, 250);
        const f = await page.wordRect(target, 0);
        await page.longPress(f.x, f.y);
        await page.waitFor(() => window.__e2e.popup() !== null, { message: 'popup' });
        await page.waitFor(() => !window.__e2e.popup()?.querySelector('.hl-popup-loading, .hl-ph-line'), { timeout: 20_000, message: 'lookup' }).catch(() => {});
        await pause(page, 300);
        rec.popup = await page.evaluate(() => {
          const A = window.__a11y; const p = window.__e2e.popup(); const q = (s) => p.querySelector(s);
          const pick = (label, el) => (el ? { label, text: A.text(el).slice(0, 30), ...A.langOf(el) } : { label, missing: true });
          return [pick('popup', p), pick('headword', q('.hl-popup-word, .hl-popup-entry-word')), pick('definition list', q('.hl-popup-defs')), pick('first definition', q('.hl-popup-defs li')), pick('lemma', q('.hl-popup-lemma')), pick('state line', q('.hl-popup-state')), pick('note', q('.hl-note-input, .hl-note-text'))];
        });
        await page.key('Escape');
        await pause(page, 300);
      }
      for (const [label, btn, ready] of [['contents', 'Contents', () => document.querySelector('#toc-panel.open .toc-link')]]) {
        try {
          await page.clickButton(btn, { within: '.reader-toolbar' });
          await page.waitFor(ready, { message: label });
          rec[label] = await page.evaluate(() => { const A = window.__a11y; const l = document.querySelector('#toc-panel .toc-link'); return l ? { text: l.textContent.trim().slice(0, 30), ...A.langOf(l), panel: A.langOf(document.querySelector('#toc-panel')) } : null; });
          await page.key('Escape'); await pause(page, 250);
        } catch (e) { rec[label] = { error: e.message.split('\n')[0] }; }
      }
      // vocabulary and practice: make the first visible word Learning (click), then read the lists
      try {
        const w = await page.evaluate(() => { const s = window.__e2e.words().find((x) => window.__e2e.inView(x)); return s ? s.textContent : null; });
        const rr = await page.wordRect(w, 0, { scroll: true }); await pause(page, 200);
        const ff = await page.wordRect(w, 0); await page.click(ff.x, ff.y); await pause(page, 500);
        await page.clickButton('Vocab', { within: '.reader-toolbar' });
        await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-list'), { message: 'vocab list' });
        await pause(page, 600);
        rec.vocab = await page.evaluate(() => { const A = window.__a11y; const rows = [...document.querySelectorAll('#vocab-panel .vb-list li, #vocab-panel .vb-row')].slice(0, 2); return rows.map((r) => ({ sel: A.selector(r), text: A.text(r).slice(0, 30), words: [...r.querySelectorAll('[lang]')].map((e) => ({ text: A.text(e).slice(0, 20), lang: e.getAttribute('lang') })), resolved: A.langOf(r) })); });
        await page.evaluate(() => document.querySelector('#vocab-panel .vocab-practice-btn')?.click());
        await pause(page, 500);
        if (await page.evaluate(() => document.querySelector('.practice-start') !== null)) {
          await page.clickButton('Start', { within: '.practice' }).catch(() => {});
          await pause(page, 600);
          rec.practice = await page.evaluate(() => { const A = window.__a11y; const w = document.querySelector('.practice-word'); return w ? { text: A.text(w).slice(0, 30), ...A.langOf(w) } : null; });
        }
        await page.screenshot(join(shots, `${name}-practice.png`));
      } catch (e) { rec.vocabError = e.message.split('\n')[0]; }
      langs.push(rec);
    } catch (error) {
      langs.push({ book: name, error: String(error.message).split('\n')[0] });
    }
  }
  result.lang = langs;
}

let code;
try {
  code = await main();
} catch (error) {
  console.error(`\nFailed: ${error.stack ?? error}`);
  code = 2;
}
process.exit(code);
