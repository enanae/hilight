/**
 * Helpers for long chapters whose paragraphs are laid out late (src/reader/late-layout.ts): Safari's path in Chrome,
 * and how far the text jumps while the reader scrolls back up.
 */

/** Safari's path: its vendor, and no scroll anchoring (which Safari lacks), so that text laid out late above the screen moves what is on it. */
export const SAFARI = `Object.defineProperty(Navigator.prototype, 'vendor', { get: () => 'Apple Computer, Inc.' });
document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.epub-scroller { overflow-anchor: none !important }'; document.head.append(s); });`;

/**
 * Scroll up `steps` times by a third of a screen, as a reader going back does, and after each step (two frames, for
 * paragraphs laid out late to take their height) see how far a word on screen moved beyond the scroll: the jump.
 */
export async function jumpsScrollingUp(page, steps) {
  const jumps = [];
  for (let i = 0; i < steps; i++) {
    jumps.push(
      await page.evaluate(async () => {
        const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
        const scroller = window.__e2e.scroller();
        const box = scroller.getBoundingClientRect();
        // A word, never what lies between two paragraphs: that is the whole chapter, whose top rightly moves when text
        // above the screen turns out higher or lower than it was taken to be (24 Dec 2026: "jumps" of 38 px, now and then).
        const wordAt = (share, down) => window.__e2e.root().elementFromPoint(box.left + box.width * share, box.top + box.height / 2 + down)?.closest('.hl-word');
        let word = null;
        for (let down = 0; !word && down < box.height / 3; down += 6) word = [0.5, 0.3, 0.7].map((share) => wordAt(share, down)).find(Boolean) ?? null;
        if (!word) throw new Error('no word near the middle of the screen');
        const before = word.getBoundingClientRect().top;
        const step = Math.round(box.height / 3);
        const from = scroller.scrollTop;
        scroller.scrollTop = from - step;
        const scrolled = from - scroller.scrollTop;
        await frame();
        await frame();
        await frame();
        return Math.round(Math.abs(word.getBoundingClientRect().top - before - scrolled));
      }),
    );
  }
  return { steps, worstJump: Math.max(...jumps), jumps: jumps.filter((j) => j > 2).length, all: jumps.join(' ') };
}


/**
 * Run in a page before the app loads (a reload): notes, from the start of the load, the first frame with the
 * chapter's words on screen (firstWords) and the frame after the app stopped working (done), with every frame and
 * long animation frame meanwhile, in window.__long.
 */
export const RELOAD_WATCH = `(() => {
  const w = { frames: [], loaf: [], start: 0, firstWords: null, done: null };
  window.__long = w;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) w.loaf.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'long-animation-frame', buffered: true }); } catch {}
  w.obs = { disconnect() {} };
  const tick = (t) => {
    w.frames.push(t);
    const root = window.__e2e?.root?.();
    const words = root ? root.querySelectorAll('.hl-word').length : 0;
    const scroller = document.querySelector('.epub-scroller');
    const box = scroller?.getBoundingClientRect();
    if (w.firstWords === null && words > 0 && box && box.height > 0) {
      const hit = root.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (hit && root.contains(hit) && (hit.textContent ?? '').trim()) w.firstWords = t;
    }
    if (w.firstWords !== null && w.done === null && window.__e2e && !window.__e2e.busy()) w.done = t;
    if (w.done === null || t < w.done + 300) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();`;

/** Sum up window.__long once done (in the page; its times are from w.start). */
export function summedUp() {
  const w = window.__long;
  w.obs.disconnect();
  const end = w.start + w.done;
  const frames = w.frames.filter((t) => t >= w.start && t <= end + 1);
  const gaps = frames.slice(1).map((t, i) => t - frames[i]);
  const loaf = w.loaf.filter((f) => f.t + f.d >= w.start && f.t <= end);
  return {
    firstWords: Math.round(w.firstWords),
    done: Math.round(w.done),
    worstGap: Math.round(Math.max(0, ...gaps)),
    over50: gaps.filter((g) => g > 50).length,
    longFrameMs: Math.round(loaf.reduce((s, f) => s + f.d, 0)),
  };
}
