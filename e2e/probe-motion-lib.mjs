/**
 * Helpers for the motion probes (probe-motion-*.e2e.mjs): turn motion on or off, sample what moves every frame, and
 * read every animation and transition that ran. Not a test file.
 */
import { setTimeout as sleep } from 'node:timers/promises';

/** Normal motion (the harness starts every page with reduced motion), or reduced, and a colour scheme. */
export async function setMotion(page, reduced, scheme = 'light') {
  await page.session.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' },
      { name: 'prefers-color-scheme', value: scheme },
    ],
  });
}

/** Store a theme and reload (the app reads it at start). */
export async function setTheme(page, theme) {
  await page.evaluate((t) => localStorage.setItem('hilight-theme', t), theme);
}

/**
 * Start sampling, every animation frame, the boxes and opacity of `selectors` (first match of each, in the document;
 * plus `.leaving` copies), the topmost painted background at `points`, and every running animation.
 */
export async function startSampling(page, { selectors = [], points = [], track = null } = {}) {
  await page.evaluate(
    (sels, pts, trackSel) => {
      const out = { frames: [], anims: new Map() };
      window.__probe = out;
      const t0 = performance.now();
      const describe = (el) => {
        if (!el) return null;
        const cls = typeof el.className === 'string' ? el.className.split(' ').filter(Boolean).slice(0, 3).join('.') : '';
        return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls ? '.' + cls : ''}`;
      };
      const opaqueBg = (x, y) => {
        const stack = document.elementsFromPoint(x, y);
        for (const el of stack) {
          const cs = getComputedStyle(el);
          const bg = cs.backgroundColor;
          const m = bg.match(/rgba?\(([^)]+)\)/);
          if (!m) continue;
          const parts = m[1].split(',').map((s) => parseFloat(s));
          const a = parts.length > 3 ? parts[3] : 1;
          if (a < 0.5) continue;
          // the effective opacity of the element and its ancestors
          let op = 1;
          for (let n = el; n && n.nodeType === 1; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity);
          return { el: describe(el), bg, op: Math.round(op * 100) / 100, lum: Math.round(0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]) };
        }
        return null;
      };
      const box = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), op: Math.round(parseFloat(cs.opacity) * 100) / 100, vis: cs.visibility, disp: cs.display };
      };
      const tick = () => {
        if (window.__probe !== out) return;
        const now = performance.now() - t0;
        const f = { t: Math.round(now) };
        for (const s of sels) f[s] = box(document.querySelector(s));
        f.leaving = document.querySelectorAll('.leaving').length;
        if (trackSel) {
          const el = document.querySelector('[data-probe-track]');
          f.track = box(el);
        }
        if (pts.length) f.bg = pts.map(([x, y]) => opaqueBg(x, y));
        f.scroll = document.querySelector('.epub-scroller')?.scrollTop ?? null;
        for (const a of document.getAnimations({ subtree: true })) {
          const target = a.effect?.target;
          const name = a.animationName ?? (a.transitionProperty ? 'transition:' + a.transitionProperty : 'script');
          const key = `${describe(target)}|${name}|${a.startTime ?? 'p'}`;
          if (!out.anims.has(key)) {
            const timing = a.effect?.getTiming?.() ?? {};
            let frames = null;
            try {
              frames = a.effect?.getKeyframes?.().map((k) => {
                const o = {};
                for (const p of ['translate', 'transform', 'opacity']) if (k[p] !== undefined) o[p] = k[p];
                return o;
              });
            } catch {}
            out.anims.set(key, { at: Math.round(now), target: describe(target), name, duration: timing.duration, easing: timing.easing, delay: timing.delay, frames: frames ? [frames[0], frames[frames.length - 1]] : null });
          }
        }
        out.frames.push(f);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    selectors,
    points,
    track,
  );
}

/** Stop sampling and return { frames, anims, gaps } (gaps: frame intervals over 34 ms). */
export async function stopSampling(page) {
  return page.evaluate(() => {
    const out = window.__probe;
    window.__probe = null;
    if (!out) return null;
    const gaps = [];
    for (let i = 1; i < out.frames.length; i++) {
      const d = out.frames[i].t - out.frames[i - 1].t;
      if (d > 34) gaps.push({ at: out.frames[i - 1].t, ms: d });
    }
    return { frames: out.frames, anims: [...out.anims.values()], gaps };
  });
}

/** Mark an element (by a function run in the page) to be tracked as `track` in each frame. */
export async function markTrack(page, fnSource) {
  return page.evaluate(`(() => { document.querySelectorAll('[data-probe-track]').forEach(e => e.removeAttribute('data-probe-track')); const el = (${fnSource})(); if (el) el.setAttribute('data-probe-track', ''); return el ? window.__e2e.rect(el) : null; })()`);
}

export const wait = (ms) => sleep(ms);

/** A short summary of the animations that ran, one line each. */
export const animLines = (anims) => anims.map((a) => `${a.at}ms ${a.target} ${a.name} ${a.duration}ms ${a.easing}${a.delay ? ' delay ' + a.delay : ''} ${a.frames ? JSON.stringify(a.frames) : ''}`);

/** A compact trace of one selector's box over the frames. */
export const trace = (frames, sel) => frames.map((f) => (f[sel] ? `${f.t}:${f[sel].l},${f[sel].t}${f[sel].op !== 1 ? ' o' + f[sel].op : ''}${f[sel].vis === 'hidden' ? ' H' : ''}` : `${f.t}:-`)).join(' | ');

export function log(...args) {
  console.log('PROBE', ...args);
}
