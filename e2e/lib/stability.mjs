/**
 * The stability probe's watch: what on screen changes when it should not. Every animation frame it notes where each
 * visible control, heading, line of text and a sample of the book's words is, and its text size; only changes are
 * kept. Afterwards `findWobbles` reads that history for four kinds of unsteadiness a reader sees:
 *
 * - nudge:  something came to rest a little way (0.5-8 px) from where it rested before
 * - bounce: something left its place and came back within 600 ms (a glitchy jump)
 * - resize: the text size of something changed
 * - blink:  something showed for under 200 ms and went again, or went for under 200 ms and came back (a flash)
 *
 * `installStabilityWatch` goes in before the app loads. Not a test file.
 */

/** What is watched: controls, headings and text outside the book. */
const SELECTOR = [
  'button',
  '[role="button"]',
  '[role="tab"]',
  'a[href]',
  'svg',
  'img',
  'input',
  'select',
  'h1',
  'h2',
  'h3',
  'h4',
  'p',
  'label',
  'li',
  '#footline',
].join(', ');

const WATCH = `(() => {
  if (window.__stab) return;
  const s = { on: true, hist: new Map(), info: new Map(), ids: new WeakMap(), next: 1, frames: 0, bookWords: [], frameCost: 0 };
  Object.defineProperty(window, '__stab', { value: s, configurable: true });
  const SEL = ${JSON.stringify(SELECTOR)};
  const idOf = (el, inBook) => {
    let id = s.ids.get(el);
    if (id) return id;
    id = s.next++;
    s.ids.set(el, id);
    const cls = typeof el.className === 'string' ? el.className.split(' ').filter(Boolean).slice(0, 3).join('.') : (el.className?.baseVal ?? '').split(' ').filter(Boolean).slice(0, 2).join('.');
    const name = (el.getAttribute('aria-label') || el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40);
    let up = '';
    for (let n = el.parentElement, i = 0; n && i < 3; n = n.parentElement, i++) {
      const c = typeof n.className === 'string' ? n.className.split(' ').filter(Boolean)[0] : '';
      if (c || n.id) { up = (n.id ? '#' + n.id : '.' + c) + (up ? ' > ' + up : ''); }
    }
    s.info.set(id, { what: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls : ''), name, up, inBook });
    return id;
  };
  const textish = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'LABEL', 'BUTTON', 'LI', 'SPAN', 'A']);
  const root = () => window.__e2e?.root?.() ?? null;
  const pickBookWords = () => {
    const r = root();
    if (!r) return [];
    const all = r.querySelectorAll('.hl-word');
    const out = [];
    const step = Math.max(1, Math.floor(all.length / 4000));
    for (let i = 0; i < all.length && out.length < 40; i += step) {
      const b = all[i].getBoundingClientRect();
      if (b.top > 0 && b.bottom < innerHeight && b.width > 0 && i % 3 === 0) out.push(all[i]);
    }
    return out;
  };
  const record = (el, t, inBook) => {
    const id = idOf(el, inBook);
    const b = el.getBoundingClientRect();
    const onScreen = b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth;
    const shown = onScreen && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const fs = shown && textish.has(el.tagName) ? parseFloat(getComputedStyle(el).fontSize) : 0;
    const row = shown ? [t, Math.round(b.left * 10) / 10, Math.round(b.top * 10) / 10, Math.round(b.width * 10) / 10, Math.round(b.height * 10) / 10, fs] : [t, null];
    const h = s.hist.get(id);
    const last = h?.[h.length - 1];
    if (!h) { if (shown) s.hist.set(id, [row]); return; }
    const same = last.length === row.length && last.every((v, i) => i === 0 || v === row[i]);
    if (!same) h.push(row);
  };
  const seen = new Set();
  const tick = (t) => {
    if (s.on) {
      const c0 = performance.now();
      s.frames++;
      if (s.frames % 30 === 1 || s.bookWords.some((w) => !w.isConnected)) s.bookWords = pickBookWords();
      const now = new Set();
      for (const el of document.querySelectorAll(SEL)) { now.add(el); record(el, t, false); }
      const r = root();
      if (r) for (const el of r.querySelectorAll(SEL)) { now.add(el); record(el, t, true); }
      for (const el of s.bookWords) { now.add(el); record(el, t, true); }
      // what left the page since the last frame counts as gone
      for (const el of seen) if (!now.has(el)) { const h = s.hist.get(s.ids.get(el)); if (h && h[h.length - 1].length > 2) h.push([t, null]); }
      seen.clear();
      for (const el of now) seen.add(el);
      s.frameCost += performance.now() - c0;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  s.take = () => {
    const out = { frames: s.frames, frameCost: s.frameCost, hist: [], info: {} };
    for (const [id, h] of s.hist) {
      if (h.length < 2) continue;
      out.hist.push([id, h]);
      out.info[id] = s.info.get(id);
    }
    // keep each element's last state as the start of the next task
    for (const [id, h] of s.hist) s.hist.set(id, [h[h.length - 1]]);
    s.frames = 0;
    s.frameCost = 0;
    return out;
  };
})();`;

export async function installStabilityWatch(page) {
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
}

export const startWatching = (page) => page.evaluate(() => { window.__stab.on = true; });
export const takeWatch = (page) => page.evaluate(() => window.__stab.take());

/** A run of frames in one state: [start, end, state], state null when not shown. */
function holds(h, endT) {
  const out = [];
  for (let i = 0; i < h.length; i++) {
    const row = h[i];
    const until = i + 1 < h.length ? h[i + 1][0] : endT;
    out.push({ from: row[0], to: until, at: row.length > 2 ? row.slice(1) : null });
  }
  return out;
}

/** A rest: a place held this long. Shorter holds are often only frames the page took long to draw, mid-slide. */
const HOLD_MS = 250;
/** Around a blink, a shorter steady state is enough: a thing gone for one frame is seen even between two quick changes. */
const BLINK_REST_MS = 50;
const delta = (a, b) => ({
  dx: Math.abs(a[0] - b[0]),
  dy: Math.abs(a[1] - b[1]),
  dw: Math.abs(a[2] - b[2]),
  dh: Math.abs(a[3] - b[3]),
});

/**
 * Unsteadiness in one task's history. `endT` is the task's end in page time. Moves larger than 8 px that do not come
 * back are taken as meant (a sheet sliding, a page scrolling) and not reported.
 */
export function findWobbles({ hist, info }, endT) {
  const found = [];
  for (const [id, h] of hist) {
    const who = info[id];
    const all = holds(h, endT);
    const rests = all.filter((x) => x.to - x.from >= HOLD_MS);
    // blink: shown briefly between two not-shown rests, or hidden briefly between two shown rests at one place
    for (let i = 1; i < all.length - 1; i++) {
      const [a, b, c] = [all[i - 1], all[i], all[i + 1]];
      const span = b.to - b.from;
      if (span >= 200) continue;
      if (!a.at && b.at && !c.at && a.to - a.from >= BLINK_REST_MS && c.to - c.from >= BLINK_REST_MS) {
        // shown for only a moment, unless every frame between was a slide (it moved all the while)
        const shownRows = h.filter((r) => r[0] >= b.from && r[0] < c.from);
        if (shownRows.length <= 12) found.push({ kind: 'blink', id, who, t: b.from, detail: `shown for ${Math.round(span)} ms` });
      }
      if (a.at && !b.at && c.at && a.to - a.from >= BLINK_REST_MS && c.to - c.from >= BLINK_REST_MS) {
        const d = delta(a.at, c.at);
        if (d.dx < 2 && d.dy < 2) found.push({ kind: 'blink', id, who, t: b.from, detail: `gone for ${Math.round(span)} ms, back in its place` });
      }
    }
    // compare each rest with the rest before it
    for (let i = 1; i < rests.length; i++) {
      const [a, b] = [rests[i - 1], rests[i]];
      if (!a.at || !b.at) continue;
      const d = delta(a.at, b.at);
      const move = Math.max(d.dx, d.dy);
      const grow = Math.max(d.dw, d.dh);
      if (a.at[4] && b.at[4] && a.at[4] !== b.at[4]) found.push({ kind: 'resize', id, who, t: b.from, detail: `text ${a.at[4]} -> ${b.at[4]} px` });
      if ((move >= 0.5 && move <= 8) || (grow >= 0.5 && grow <= 8 && !(a.at[4] && a.at[4] !== b.at[4]))) {
        found.push({ kind: 'nudge', id, who, t: b.from, detail: `moved ${d.dx.toFixed(1)},${d.dy.toFixed(1)} px, size ${(b.at[2] - a.at[2]).toFixed(1)},${(b.at[3] - a.at[3]).toFixed(1)} px` });
      }
      // bounce: away and back again soon
      if (i + 1 < rests.length && rests[i + 1].at) {
        const c = rests[i + 1];
        const back = delta(a.at, c.at);
        if (move > 1 && Math.max(back.dx, back.dy) < 0.5 && c.from - a.to < 600) found.push({ kind: 'bounce', id, who, t: b.from, detail: `away ${move.toFixed(1)} px for ${Math.round(c.from - b.from)} ms` });
      }
    }
  }
  return found;
}
