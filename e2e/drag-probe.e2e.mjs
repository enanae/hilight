/**
 * A measuring run, not a test: every drag in the app, with a full-size section (about 30,000 words) open and a
 * large Vocabulary (3,000 saved words), on a laptop (mouse, 1440 × 900) and on a phone (touch, CPU slowed 4×).
 * For each drag it prints the main thread's work per pointer move, the layouts and style recalculations per move,
 * the frames the page drew while the pointer moved, and how far the dragged thing still travelled after the pointer
 * stopped (a transition trailing the finger). Not part of a full run (onlyWhenNamed): run it with
 *   node e2e/run.mjs --files=drag-probe.e2e.mjs            (add PROBE_PROFILE=1 for the busiest functions of each drag)
 * Thread "Find why dragging feels laggy", 8 Dec 2026.
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const knownDefects = {};
export const onlyWhenNamed = true;
export const startsWithOldSettings = true;

const LAPTOP = { width: 1440, height: 900, mobile: false };
const PHONE_SLOWER = 4;
const LAPTOP_SLOWER = Number(process.env.PROBE_LAPTOP_SLOWER ?? 1);
const SAVED_WORDS = 3000;

async function seedVocabulary(page) {
  await page.evaluate(
    (count) =>
      new Promise((resolve, reject) => {
        const inBook = [...new Set(window.__e2e.words().map((s) => s.dataset.word).filter(Boolean))];
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(['words'], 'readwrite');
          const store = tx.objectStore('words');
          const now = Date.now();
          for (let i = 0; i < count; i++) {
            const word = i < inBook.length ? inBook[i] : `palabra${i}`;
            store.put({ language: 'es', word, level: 1 + (i % 4), added: now - i * 60_000, changed: now - i * 60_000 });
          }
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    SAVED_WORDS,
  );
}

async function inTheLongSection(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.large);
  await page.waitFor(() => !window.__e2e.busy(), { timeout: 30_000, message: 'the book' });
  await seedVocabulary(page);
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.goToChapter('La parte larga');
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 25_000, { timeout: 90_000, message: 'the long section marked' });
  await sleep(1500);
  return page;
}

/** Start watching frames and long frames in the page. */
const startWatch = (page, follow) =>
  page.evaluate((selector) => {
    const w = { frames: [], loaf: [], on: true, trail: [] };
    window.__probe = w;
    const tick = (t) => {
      w.frames.push(t);
      if (w.on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    w.obs = new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        w.loaf.push({
          d: e.duration,
          forced: e.scripts.reduce((s, x) => s + x.forcedStyleAndLayoutDuration, 0),
          style: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
          scripts: e.scripts.map((s) => ({ src: `${s.sourceFunctionName || '?'} ${(s.sourceURL || '').split('/').pop()}:${s.sourceCharPosition}`, invoker: s.invoker, d: s.duration, forced: s.forcedStyleAndLayoutDuration })),
        });
    });
    w.obs.observe({ type: 'long-animation-frame' });
    w.selector = selector;
  }, follow ?? null);

/** Stop watching; also follows the dragged thing for 400 ms after the last move, before any release. */
const stopWatch = (page) =>
  page.evaluate(async () => {
    const w = window.__probe;
    const where = () => {
      const el = w.selector && document.querySelector(w.selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    };
    const first = where();
    const t0 = performance.now();
    await new Promise((r) => setTimeout(r, 400));
    const last = where();
    w.on = false;
    w.obs.disconnect();
    const gaps = w.frames.slice(1).map((t, i) => t - w.frames[i]);
    gaps.sort((a, b) => a - b);
    const scripts = new Map();
    for (const f of w.loaf)
      for (const s of f.scripts) {
        const key = `${s.invoker} → ${s.src}`;
        const was = scripts.get(key) ?? { d: 0, forced: 0, n: 0 };
        scripts.set(key, { d: was.d + s.d, forced: was.forced + s.forced, n: was.n + 1 });
      }
    return {
      frames: w.frames.length,
      medianGap: gaps[Math.floor(gaps.length / 2)] ?? 0,
      worstGap: gaps.at(-1) ?? 0,
      over50: gaps.filter((g) => g > 50).length,
      longFrames: w.loaf.length,
      longFrameMs: w.loaf.reduce((s, f) => s + f.d, 0),
      forcedMs: w.loaf.reduce((s, f) => s + f.forced, 0),
      renderMs: w.loaf.reduce((s, f) => s + f.style, 0),
      top: [...scripts].sort((a, b) => b[1].d - a[1].d).slice(0, 4).map(([k, v]) => `${k} ${Math.round(v.d)} ms (forced layout ${Math.round(v.forced)}) ×${v.n}`),
      trail: first && last ? Math.round(Math.hypot(last.x - first.x, last.y - first.y) + Math.abs(last.w - first.w) + Math.abs(last.h - first.h)) : null,
      settleMs: Math.round(performance.now() - t0),
    };
  });

async function metrics(page) {
  const all = Object.fromEntries((await page.session.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  return all;
}

/**
 * Drag with the mouse or a finger from (x, y) along `path` (a list of [dx, dy]), one move every 16 ms, and report.
 * `follow`: a selector of the thing that should follow the pointer.
 */
async function measureDrag(ctx, page, name, { x, y, path, touch = false, follow = null, slower = 1, release = true, before = null }) {
  await page.session.send('Performance.enable');
  if (before) await before();
  if (slower > 1) await page.session.send('Emulation.setCPUThrottlingRate', { rate: slower });
  await startWatch(page, follow);
  if (process.env.PROBE_PROFILE) {
    await page.session.send('Profiler.enable');
    await page.session.send('Profiler.setSamplingInterval', { interval: 200 });
    await page.session.send('Profiler.start');
  }
  const m0 = await metrics(page);
  if (touch) await page.touch('touchStart', [{ x, y }]);
  else {
    await page.mouse('mouseMoved', x, y);
    await page.mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
  }
  const t0 = Date.now();
  let at = { x, y };
  for (const [dx, dy] of path) {
    at = { x: x + dx, y: y + dy };
    if (touch) await page.touch('touchMove', [at]);
    else await page.mouse('mouseMoved', at.x, at.y, { button: 'left', buttons: 1 });
    await sleep(16);
  }
  const wall = Date.now() - t0;
  const m1 = await metrics(page);
  if (process.env.PROBE_PROFILE) {
    const { profile } = await page.session.send('Profiler.stop');
    const self = new Map();
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const dt = profile.timeDeltas;
    profile.samples.forEach((id, i) => {
      const n = byId.get(id);
      const f = n.callFrame;
      const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}:${f.columnNumber}`;
      self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000);
    });
    const parent = new Map();
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const incl = new Map();
    profile.samples.forEach((id, i) => {
      const seenKeys = new Set();
      for (let at = id; at !== undefined; at = parent.get(at)) {
        const f = byId.get(at).callFrame;
        if (!f.url.includes('/assets/')) continue;
        const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}:${f.columnNumber}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        incl.set(key, (incl.get(key) ?? 0) + (dt[i] ?? 0) / 1000);
      }
    });
    console.log(`INCLUSIVE ${name}\n  ${[...incl].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${Math.round(v)}ms ${k}`).join('\n  ')}`);
    const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${Math.round(v)}ms ${k}`);
    console.log(`PROFILE ${name}\n  ${top.join('\n  ')}`);
  }
  const seen = await stopWatch(page);
  if (release) {
    if (touch) await page.touch('touchEnd', []);
    else await page.mouse('mouseReleased', at.x, at.y, { button: 'left', buttons: 0, clickCount: 1 });
  }
  if (slower > 1) await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const moves = path.length;
  const per = (key, scale = 1000) => ((m1[key] - m0[key]) * scale) / moves;
  const row = {
    drag: name,
    cpu: `${slower}×`,
    moves,
    wallMsPerMove: +(wall / moves).toFixed(1),
    taskMsPerMove: +per('TaskDuration').toFixed(1),
    scriptMsPerMove: +per('ScriptDuration').toFixed(1),
    layoutMsPerMove: +per('LayoutDuration').toFixed(1),
    styleMsPerMove: +per('RecalcStyleDuration').toFixed(1),
    layoutsPerMove: +per('LayoutCount', 1).toFixed(2),
    stylesPerMove: +per('RecalcStyleCount', 1).toFixed(2),
    ...seen,
  };
  console.log(`PROBE ${JSON.stringify(row)}`);
  ctx.measure(`${name} (${slower}×): main-thread ms per move`, row.taskMsPerMove);
  await sleep(600);
  return row;
}

const out = (n, dx, dy) => Array.from({ length: n }, (_, i) => [(dx * (i + 1)) / n, (dy * (i + 1)) / n]);
const outAndBack = (n, dx, dy) => [...out(n, dx, dy), ...out(n, dx, dy).reverse().slice(1), [0, 0]];
const rect = (page, selector) => page.evaluate((s) => window.__e2e.rect(document.querySelector(s)), selector);

async function openVocabularyList(page) {
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-row').length > 50, { timeout: 20_000, message: 'a long Vocabulary list' });
  await page.settled({ atLeast: 500 });
}

// ─── Laptop ──────────────────────────────────────────────────────────

export async function laptopDrags(ctx) {
  const page = await inTheLongSection(ctx, LAPTOP);
  const slower = LAPTOP_SLOWER;
  const rows = await page.evaluate(() => document.querySelectorAll('.vb-row').length);

  // 1. Selecting a phrase with the mouse across lines in the long section.
  const word = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => window.__e2e.inView(s) && s.getBoundingClientRect().top > 200);
    return window.__e2e.rect(span);
  });
  await measureDrag(ctx, page, 'laptop: selecting text with the mouse', { ...word, path: out(40, 200, 120), slower });
  await page.key('Escape');
  await sleep(500);

  // 2. Vocabulary's edge, the list alone.
  await openVocabularyList(page);
  const vrows = await page.evaluate(() => document.querySelectorAll('#vocab-panel .vb-row').length);
  console.log(`PROBE-NOTE vocabulary rows in the DOM: ${vrows} (before: ${rows})`);
  let edge = await rect(page, '#vocab-panel .panel-resizer');
  await measureDrag(ctx, page, 'laptop: Vocabulary edge, list', { ...edge, path: outAndBack(30, -300, 0), follow: '.book-host', slower });
  // Same, to see how far the book trails the pointer: stop out, before the release.
  edge = await rect(page, '#vocab-panel .panel-resizer');
  await measureDrag(ctx, page, 'laptop: Vocabulary edge, list, held out', { ...edge, path: out(20, -300, 0), follow: '.book-host', slower });
  edge = await rect(page, '#vocab-panel .panel-resizer');
  await measureDrag(ctx, page, 'laptop: Vocabulary edge, list, back', { ...edge, path: out(20, 300, 0), slower });

  // 3. Vocabulary's edge with a word open beside the list (the book rewraps).
  const row = await rect(page, '#vocab-panel .vb-row');
  await page.click(row.x, row.y);
  await page.waitFor(() => document.querySelector('#vocab-panel.side-by-side'), { timeout: 10_000, message: 'a word beside the list' });
  await page.settled({ atLeast: 800 });
  edge = await rect(page, '#vocab-panel .panel-resizer');
  await measureDrag(ctx, page, 'laptop: Vocabulary edge, word open', { ...edge, path: outAndBack(30, 200, 0), slower });

  // 4. Scrolling the Vocabulary list with the wheel (the top folds away).
  const list = await rect(page, '#vocab-panel .vocab-scroll');
  await page.session.send('Performance.enable');
  await startWatch(page, null);
  const m0 = await metrics(page);
  for (let i = 0; i < 30; i++) {
    await page.mouse('mouseWheel', list.x, list.y, { deltaX: 0, deltaY: 60 });
    await sleep(16);
  }
  const m1 = await metrics(page);
  const wheel = await stopWatch(page);
  console.log(`PROBE ${JSON.stringify({ drag: 'laptop: Vocabulary list wheel', taskMsPerMove: +(((m1.TaskDuration - m0.TaskDuration) * 1000) / 30).toFixed(1), layoutsPerMove: (m1.LayoutCount - m0.LayoutCount) / 30, ...wheel })}`);
  await page.clickButton('Close', { within: '#footline' }).catch(() => page.key('Escape'));
  await sleep(800);

  // 5. A frame column's edge: Settings, Sort.
  for (const place of ['Settings', 'Sort words']) {
    await page.openPlace(place);
    await page.waitFor(() => document.querySelector('.frame-column[open] .panel-resizer'), { timeout: 10_000, message: `${place} with an edge` });
    await page.settled({ atLeast: 500 });
    edge = await rect(page, '.frame-column[open] .panel-resizer');
    await measureDrag(ctx, page, `laptop: ${place} edge`, { ...edge, path: outAndBack(30, -200, 0), follow: '.book-host', slower });
    await page.key('Escape');
    await sleep(800);
  }
  await page.close();
}

// ─── Phone ───────────────────────────────────────────────────────────

export async function phoneDrags(ctx) {
  const page = await inTheLongSection(ctx, {});
  const slower = PHONE_SLOWER;

  // 1. Selecting text with a finger: a long press, then a drag across lines.
  const word = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => window.__e2e.inView(s) && s.getBoundingClientRect().top > 200);
    return window.__e2e.rect(span);
  });
  await page.touch('touchStart', [{ x: word.x, y: word.y }]);
  await sleep(800);
  await measureDrag(ctx, page, 'phone: selecting text with a finger (after a long press)', {
    ...word,
    path: out(30, 0, 150),
    touch: true,
    slower,
    before: async () => {},
  });
  await sleep(800);
  await page.tapOutsidePopup().catch(() => {});
  await sleep(500);

  // 2. The word panel by its handle (the test dictionary's 'casa', with a definition).
  const casa = await page.wordRect('casa', 3, { scroll: true });
  await page.click(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house') && document.querySelector('.hl-popup-handle'), { message: 'the word panel' });
  await sleep(800);
  let handle = await rect(page, '.hl-popup-handle');
  await measureDrag(ctx, page, 'phone: word panel handle', { ...handle, path: outAndBack(30, 0, -240), touch: true, follow: '.hl-popup', slower });
  await sleep(800);
  await page.tapOutsidePopup().catch(() => {});
  await sleep(800);

  // 3. Panels pulled down to close: Vocabulary (3,000 words), Contents.
  for (const [place, selector] of [
    ['Vocabulary', '#vocab-panel'],
    ['Contents', '#toc-panel'],
  ]) {
    await page.openPlace(place);
    await page.waitFor((s) => document.querySelector(`${s}.open`), { timeout: 20_000, message: place }, selector);
    await page.settled({ atLeast: 800 });
    const title = await page.evaluate((s) => {
      const panel = document.querySelector(s);
      const r = panel.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + 20 };
    }, selector);
    await measureDrag(ctx, page, `phone: ${place} pulled down`, { ...title, path: outAndBack(25, 0, 200), touch: true, follow: selector, slower });
    await sleep(800);
    await page.clickButton('Close', { within: '#footline' }).catch(() => page.key('Escape'));
    await sleep(800);
  }

  // 4. Scrolling Vocabulary's list with a finger.
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-row').length > 50, { timeout: 20_000, message: 'a long list' });
  await page.settled({ atLeast: 800 });
  const list = await rect(page, '#vocab-panel .vocab-scroll');
  await measureDrag(ctx, page, 'phone: Vocabulary list, finger scroll', { x: list.x, y: list.y + 150, path: out(30, 0, -300), touch: true, slower });
  await page.clickButton('Close', { within: '#footline' }).catch(() => page.key('Escape'));
  await sleep(800);

  // 5. The book page itself, a finger scroll.
  await measureDrag(ctx, page, 'phone: book page, finger scroll', { x: 190, y: 600, path: out(30, 0, -400), touch: true, slower });
  await page.close();
}

export async function phoneHandleDrag(ctx) {
  const page = await inTheLongSection(ctx, {});
  const slower = PHONE_SLOWER;
  // 1. A handle at the end of a word, dragged along the line to make a phrase.
  const word = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => window.__e2e.inView(s) && s.getBoundingClientRect().top > 160 && s.getBoundingClientRect().left < 80);
    return window.__e2e.rect(span);
  });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-end-handle-end'), { timeout: 10_000, message: 'the handles' });
  await sleep(800);
  const knob = await page.evaluate(() => window.__e2e.rect(window.__e2e.root().querySelector('.hl-end-handle-end .hl-end-handle-knob')));
  await measureDrag(ctx, page, 'phone: end handle of a word, along the line', { ...knob, path: out(30, 220, 0), touch: true, slower });
  await sleep(1000);
  await page.tapOutsidePopup().catch(() => {});
  await sleep(800);
  await page.close();
}

/** Sort's and Practice's cards, swiped and held, in the Spanish book (the cards cover the book; its length does not matter). */
export async function phoneCards(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  for (const word of ['casa', 'hablaba', 'río']) {
    const r = await page.wordRect(word, 0, { scroll: true });
    await page.click(r.x, r.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: word }, word);
  }
  await page.key('Escape').catch(() => {});
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-sources'), { message: 'Practice' });
  await page.clickButton('Any of my Spanish words', { within: '.practice', partial: true });
  await page.clickButton('Start with 3 words', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-card'), { message: 'a card' });
  await sleep(600);
  const card = await rect(page, '.practice-card');
  await measureDrag(ctx, page, 'phone: Practice card, swiped and held', { ...card, path: outAndBack(25, 120, 0), touch: true, follow: '.practice-card', slower: PHONE_SLOWER });
  await page.escapeOut().catch(() => page.key('Escape'));
  await sleep(600);
  await page.openPlace('Sort words');
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('Sort 6 words');
  await page.waitFor(() => document.querySelector('.sort-card:not(.under)'), { message: 'a Sort card' });
  await sleep(600);
  const sortCard = await rect(page, '.sort-card:not(.under)');
  await measureDrag(ctx, page, 'phone: Sort card, swiped and held', { ...sortCard, path: outAndBack(25, 120, 0), touch: true, follow: '.sort-card:not(.under)', slower: PHONE_SLOWER });
  await page.close();
}
