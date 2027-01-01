/**
 * A measuring run, not a test: how long a press of Next word or Previous word takes to show its word, in every language,
 * on a phone with a finger, on a laptop with a mouse and with the keys, and in the cases that once made it slow: a long
 * chapter still being marked, a very long book with a huge Vocabulary, a well-used reader (Ane, 21 Dec 2026: "the
 * actions users repeat most often are the most key to bring down to zero perceptible lag").
 *
 * Each press is timed in the page, from the press (the key going down, the finger or the button coming up) to the
 * frame that shows the new word in the panel, painted. The work the page does after the word shows, before the next
 * press, is counted too (long animation frames): a reader stepping on quickly meets it as the next press's lag.
 * Dictionary answers come after PROBE_LATENCY ms (default 300), each word with an entry of its own.
 *
 *   node e2e/run.mjs --files=step-lag-probe.e2e.mjs
 *   PROBE_ONLY=es,zh PROBE_SLOWER=4 PROBE_STEPS=12 node e2e/run.mjs --files=step-lag-probe.e2e.mjs stepLagInEveryLanguage
 *
 * Prints a LAG line per case: median and worst press-to-word time, median and worst blocked time after a press, and a
 * burst of quick presses (a reader holding the key, or tapping fast): how long until the panel caught up.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { longBookReader, longChapterBook } from './fixtures/long-books.mjs';
import { openFullReader, PHONE, LAPTOP } from './lib/full-reader.mjs';

export const onlyWhenNamed = true;
export const knownDefects = {};
export const timeouts = {
  stepLagInEveryLanguage: 3_600_000,
  stepLagForAWellUsedReader: 900_000,
  stepLagInALongChapterStillBeingMarked: 900_000,
  stepLagInAVeryLongBook: 1_800_000,
  stepLagInALongChapterInEveryLanguage: 3_600_000,
  nextWordPartsForAWellUsedReader: 1_800_000,
};

const SLOWER = Number(process.env.PROBE_SLOWER ?? 4);
const STEPS = Number(process.env.PROBE_STEPS ?? 10);
const BACK = Number(process.env.PROBE_BACK ?? 5);
const BURST = Number(process.env.PROBE_BURST ?? 8);
/** How long a reader looks at each word before the next press. */
const READ_MS = Number(process.env.PROBE_READ_MS ?? 700);
const LATENCY = Number(process.env.PROBE_LATENCY ?? 300);
const ONLY = process.env.PROBE_ONLY ? new Set(process.env.PROBE_ONLY.split(',')) : null;
const INPUTS = (process.env.PROBE_INPUTS ?? 'touch,mouse,keys').split(',');
const LANGUAGES = ['ar', 'da', 'de', 'en', 'es', 'fi', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt', 'ru', 'sv', 'th', 'tr', 'uk', 'vi', 'zh'];
/** Starters that open on a short title page: the steps start in the first story, past its few words. */
const FIRST_STORY = { th: 'พบกันเป็นครั้งแรก' };
const STARTER = (code) => new URL(`../public/starters/${code}.epub`, import.meta.url).pathname;

/** In the page before its scripts: every press of Next or Previous, the frame that showed its word, and every long frame. */
const WATCH = `(() => {
  const L = { presses: [], frames: [], defs: [] };
  window.__lag = L;
  // The word in the panel, and which word in the book it is: two "de" in a row are two different words.
  const ids = new WeakMap();
  let lastId = 0;
  const idOf = (el) => {
    if (!el) return '';
    if (!ids.has(el)) ids.set(el, ++lastId);
    return ids.get(el);
  };
  const shown = () => {
    const popup = document.querySelector('.hl-popup');
    const word = popup && popup.querySelector('.word-panel-low-word');
    if (!word) return null;
    return word.textContent + '#' + idOf(pressedWord());
  };
  // Looked for near the word pressed before: a search of the whole chapter every frame, about 4 s of the run in a
  // Chinese chapter of 150,000 characters, was counted as the app's own work. Next and Previous move to a word beside
  // the last one, so its block and the blocks beside it hold the new one; the whole chapter is searched only after a
  // jump.
  let pressed = null;
  const pressedWord = () => {
    if (pressed?.isConnected && pressed.classList.contains('hl-pressed')) return pressed;
    const block = pressed?.isConnected ? pressed.closest('p, li, h1, h2, h3, h4, blockquote, div') : null;
    const near = block ? [block, block.previousElementSibling, block.nextElementSibling].filter(Boolean) : [];
    for (const b of near) {
      const found = b.querySelector('.hl-pressed');
      if (found) return (pressed = found);
    }
    const book = document.querySelector('.epub-scroller > div')?.shadowRoot;
    pressed = book?.querySelector('.hl-pressed') ?? pressed;
    return pressed?.classList.contains('hl-pressed') ? pressed : null;
  };
  const gloss = () => {
    const popup = document.querySelector('.hl-popup');
    return popup ? popup.querySelector('.word-panel-low-gloss:not(:has(.hl-wait-words))') !== null : false;
  };
  const press = (kind, t) => {
    L.presses.push({ kind, t, before: shown(), was: pressedWord(), shownAt: null, painted: null, lit: null, litPainted: null });
  };
  addEventListener('keydown', (e) => { if (e.key === 'n' || e.key === 'p') press(e.key === 'n' ? 'next' : 'previous', e.timeStamp); }, true);
  addEventListener('pointerup', (e) => {
    const b = e.composedPath().find((n) => n instanceof Element && n.matches('.panel-nav-next, .panel-nav-prev'));
    if (b) press(b.matches('.panel-nav-next') ? 'next' : 'previous', e.timeStamp);
  }, true);
  const channel = new MessageChannel();
  let waiting = [];
  channel.port1.onmessage = () => { const now = performance.now(); for (const p of waiting) p.painted = now; waiting = []; };
  let defWord = null;
  // The frame that drew the highlight on the new word: the same message after the frame as for the panel.
  const channel2 = new MessageChannel();
  let lighting = [];
  channel2.port1.onmessage = () => { const now = performance.now(); for (const p of lighting) p.litPainted = now; lighting = []; };
  const frame = (t) => {
    const now = shown();
    const lit = pressedWord();
    for (const p of L.presses) {
      if (p.shownAt === null && now !== null && now !== p.before) { p.shownAt = t; p.word = now; waiting.push(p); }
      if (p.lit === null && lit !== null && lit !== p.was) { p.lit = t; lighting.push(p); }
    }
    if (lighting.length) channel2.port2.postMessage(0);
    if (waiting.length) channel.port2.postMessage(0);
    if (now !== defWord) { defWord = now; L.defs.push({ word: now, from: performance.now(), at: null }); }
    const last = L.defs[L.defs.length - 1];
    if (last && last.at === null && gloss()) last.at = performance.now();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  new PerformanceObserver((list) => {
    for (const f of list.getEntries()) {
      const top = [...(f.scripts || [])].sort((a, b) => b.duration - a.duration)[0];
      L.frames.push({ start: f.startTime, ms: Math.round(f.duration), blocked: Math.round(f.blockingDuration || 0),
        what: top ? (top.invoker + ' ' + (top.sourceFunctionName || '') + ' ' + (top.sourceURL || '').split('/').pop() + ':' + top.sourceCharPosition) : '',
        layout: top ? Math.round(top.forcedStyleAndLayoutDuration) : 0,
        render: Math.round(f.renderStart ? f.startTime + f.duration - f.renderStart : 0),
        styleLayout: Math.round(f.styleAndLayoutStart ? f.startTime + f.duration - f.styleAndLayoutStart : 0),
        all: [...(f.scripts || [])].map((x) => Math.round(x.duration) + 'ms ' + x.invoker + ' ' + (x.sourceFunctionName || '') + ' ' + (x.sourceURL || '').split('/').pop() + ':' + x.sourceCharPosition + ' forced ' + Math.round(x.forcedStyleAndLayoutDuration)) });
    }
  }).observe({ type: 'long-animation-frame', buffered: true });
})();`;

const BUILD = join(dirname(fileURLToPath(import.meta.url)), '.artifacts', 'build');
const maps = new Map();
let traceMapping = null;

/** A profiler frame as a place in the sources: "word-mode.ts:330 step". */
function placeOf(file, line, column) {
  if (!maps.has(file)) {
    const path = join(BUILD, 'assets', `${file}.map`);
    maps.set(file, existsSync(path) ? new traceMapping.TraceMap(readFileSync(path, 'utf8')) : null);
  }
  const map = maps.get(file);
  if (!map) return `${file}:${line}`;
  const found = traceMapping.originalPositionFor(map, { line, column });
  return found?.source ? `${found.source.split('/').pop()}:${found.line} ${found.name ?? ''}`.trim() : `${file}:${line}`;
}

/** The CPU profile of the steps (PROBE_PROFILE=1): the most time, inclusive and self, by function. */
function printProfile(profile) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const keyOf = (f) => (f.url.includes('/assets/') ? placeOf(f.url.split('/').pop(), f.lineNumber + 1, f.columnNumber) : f.functionName || '(anon)');
  const incl = new Map();
  const self = new Map();
  profile.samples.forEach((id, i) => {
    const ms = (profile.timeDeltas[i] ?? 0) / 1000;
    const top = byId.get(id).callFrame;
    if (top.functionName === '(idle)' || top.functionName === '(program)') return;
    const topKey = keyOf(top);
    self.set(topKey, (self.get(topKey) ?? 0) + ms);
    const seen = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const key = keyOf(byId.get(at).callFrame);
      if (seen.has(key) || key === '(root)') continue;
      seen.add(key);
      incl.set(key, (incl.get(key) ?? 0) + ms);
    }
  });
  const only = process.env.PROBE_FILTER ? new RegExp(process.env.PROBE_FILTER) : null;
  const top = (m, n) => [...m].filter(([k]) => !only || only.test(k)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${Math.round(v)} ${k}`).join('\n        ');
  console.log(`      INCLUSIVE (ms, slowed):\n        ${top(incl, 45)}`);
  console.log(`      SELF:\n        ${top(self, 30)}`);
}

/** A short entry for every word, after LATENCY ms. */
function anEntryForEveryWord(page, language) {
  page.answerOutside(async (request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    await sleep(LATENCY);
    if (request.method === 'OPTIONS') return [204, ''];
    const REST = '/api/rest_v1/page/definition/';
    if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
    const word = decodeURIComponent(url.pathname.slice(REST.length));
    return [200, JSON.stringify({ [language]: [{ partOfSpeech: 'Noun', language, definitions: [{ definition: `the word ${word}` }] }] })];
  });
}

const median = (values) => {
  const sorted = values.filter((v) => v !== null && Number.isFinite(v)).sort((a, b) => a - b);
  return sorted.length ? Math.round(sorted[Math.floor(sorted.length / 2)]) : null;
};
const worst = (values) => {
  const v = values.filter((x) => x !== null && Number.isFinite(x));
  return v.length ? Math.round(Math.max(...v)) : null;
};

/** One press traced (PROBE_TRACE=1): every style recalculation and layout in the second after it, and what forced it. */
async function traceOnePress(page, press) {
  traceMapping ??= await import('@jridgewell/trace-mapping');
  const events = [];
  const off = page.session.on('Tracing.dataCollected', ({ value }) => events.push(...value));
  const done = new Promise((resolve) => page.session.on('Tracing.tracingComplete', resolve));
  await page.session.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.stack', transferMode: 'ReportEvents' });
  await press();
  await sleep(READ_MS);
  await page.session.send('Tracing.end');
  await done;
  off?.();
  const start = Math.min(...events.filter((e) => e.name === 'EventDispatch' && /click|keydown/.test(e.args?.data?.type ?? '')).map((e) => e.ts));
  for (const e of events.filter((e) => (e.name === 'Layout' || e.name === 'UpdateLayoutTree') && e.dur > 500).sort((a, b) => a.ts - b.ts)) {
    const d = e.args?.beginData ?? e.args ?? {};
    const stack = (d.stackTrace ?? e.args?.data?.stackTrace ?? []).slice(0, 5).map((f) => (f.url?.includes('/assets/') ? placeOf(f.url.split('/').pop(), f.lineNumber + 1, f.columnNumber) : f.functionName)).join(' < ');
    console.log(`      TRACE +${Math.round((e.ts - start) / 1000)} ${e.name} ${Math.round(e.dur / 1000)} ms dirty ${d.dirtyObjects ?? ''}/${d.totalObjects ?? ''} elements ${e.args?.elementCount ?? ''} ${d.partialLayout ? 'partial' : ''} ${stack}`);
  }
}

/** Press Next or Previous once, the way `input` does. */
async function pressOnce(page, input, dir, quick = false) {
  if (input === 'keys') {
    const key = dir === 1 ? 'n' : 'p';
    const common = { key, code: `Key${key.toUpperCase()}`, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0), nativeVirtualKeyCode: key.toUpperCase().charCodeAt(0) };
    await page.session.send('Input.dispatchKeyEvent', { type: 'keyDown', ...common, text: key, unmodifiedText: key });
    await page.session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
    return;
  }
  const selector = dir === 1 ? '.panel-nav-next' : '.panel-nav-prev';
  const at = await page.evaluate((s) => {
    const b = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width > 0);
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);
  if (!at) return;
  await page.click(at.x, at.y, { pointer: input === 'touch' ? 'touch' : 'mouse', quick });
}

/** Tap (or click) a word near the top of the screen to open its panel. */
async function openAWord(page, input = 'touch') {
  if (input !== 'touch') {
    // On a laptop a click changes a word's level: the steps start from the keyboard, as Tab starts them.
    await page.startStepping();
    await page.waitFor(() => document.querySelector('.hl-popup .word-panel-low-word'), { timeout: 30_000, message: 'the word panel' });
    return;
  }
  const at = await page.evaluate(() => {
    const spans = window.__e2e.words().filter((s) => window.__e2e.inView(s) && s.dataset.word && s.getBoundingClientRect().top > 120);
    const span = spans[2] ?? spans[0];
    return span ? window.__e2e.rect(span) : null;
  });
  if (!at) throw new Error('no word on screen');
  await page.click(at.x, at.y);
  await page.waitFor(() => document.querySelector('.hl-popup .word-panel-low-word'), { timeout: 30_000, message: 'the word panel' });
}

/** Step on, then back, then a quick burst; return what was measured. */
async function measureSteps(page, input) {
  await page.evaluate(() => {
    window.__lag.presses.length = 0;
    window.__lag.frames.length = 0;
    window.__lag.defs.length = 0;
  });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  if (process.env.PROBE_PROFILE) {
    traceMapping ??= await import('@jridgewell/trace-mapping');
    await page.session.send('Profiler.enable');
    await page.session.send('Profiler.setSamplingInterval', { interval: 250 });
    await page.session.send('Profiler.start');
  }
  try {
    const plan = [...Array(STEPS).fill(1), ...Array(BACK).fill(-1)];
    for (const [k, dir] of plan.entries()) {
      if (process.env.PROBE_TRACE && k === 4) {
        await traceOnePress(page, () => pressOnce(page, input, dir));
        continue;
      }
      await pressOnce(page, input, dir);
      await sleep(READ_MS);
    }
    if (process.env.PROBE_PROFILE) printProfile((await page.session.send('Profiler.stop')).profile);
    const burstFrom = await page.evaluate(() => window.__lag.presses.length);
    const burstStart = Date.now();
    for (let i = 0; i < BURST; i++) {
      await pressOnce(page, input, 1, true);
      await sleep(input === 'keys' ? 80 : 60);
    }
    // Until the panel has caught up: the word stays for 500 ms.
    await page.waitFor(
      (from) => {
        const p = window.__lag.presses.slice(from);
        return p.length > 0 && p.every((x) => x.painted !== null || performance.now() - x.t > 8000) ? true : null;
      },
      { timeout: 60_000, message: 'the burst shown' },
      burstFrom,
    );
    const burstWall = Date.now() - burstStart;
    await sleep(1500);
    const lag = await page.evaluate(() => window.__lag);
    const presses = lag.presses;
    const steady = presses.slice(0, burstFrom);
    const burst = presses.slice(burstFrom);
    const shown = steady.map((p) => (p.painted === null ? null : p.painted - p.t));
    // Blocked time from each press until the next one: what a reader stepping on meets.
    const blockedAfter = steady.map((p, i) => {
      const until = presses[i + 1]?.t ?? p.t + READ_MS;
      return lag.frames.filter((f) => f.start >= p.t - 5 && f.start < until).reduce((sum, f) => sum + f.blocked, 0);
    });
    const longest = [...lag.frames].sort((a, b) => b.ms - a.ms).slice(0, 3);
    if (process.env.PROBE_FRAMES) {
      for (const p of steady.slice(2, 6)) {
        const f = lag.frames.filter((x) => x.start <= p.t + 2 && x.start + x.ms >= p.t);
        for (const x of lag.frames.filter((x) => x.start >= p.t - 20 && x.start < p.t + 600)) console.log(`      press +${Math.round(x.start - p.t)}: ${x.ms} ms (render ${x.render}, style+layout ${x.styleLayout}) ${x.all.join(' | ')}`);
        console.log('      --');
      }
    }
    const lastBurst = burst.at(-1);
    const burstCatch = lastBurst?.painted ? Math.round(lastBurst.painted - lastBurst.t) : null;
    const defWaits = lag.defs.filter((d) => d.word).map((d) => (d.at === null ? null : d.at - d.from));
    const unshown = steady.filter((p) => p.painted === null).length;
    return {
      shownMedian: median(shown),
      shownWorst: worst(shown),
      next: median(steady.filter((p) => p.kind === 'next').map((p) => (p.painted === null ? null : p.painted - p.t))),
      previous: median(steady.filter((p) => p.kind === 'previous').map((p) => (p.painted === null ? null : p.painted - p.t))),
      blockedMedian: median(blockedAfter),
      blockedWorst: worst(blockedAfter),
      burstCatch,
      burstWall,
      defMedian: median(defWaits),
      unshown,
      longest: longest.map((f) => `${f.ms}ms ${f.what} (layout ${f.layout})`),
      each: steady.map((p) => `${p.kind === 'next' ? '>' : '<'}${p.painted === null ? '-' : Math.round(p.painted - p.t)}${p.word ? ` ${p.word.split('#')[0]}` : ''}`),
    };
  } finally {
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
}

function report(name, input, r) {
  console.log(
    `LAG ${name.padEnd(22)} ${input.padEnd(5)} shown med ${String(r.shownMedian).padStart(4)} worst ${String(r.shownWorst).padStart(4)} ` +
      `(next ${r.next}, prev ${r.previous})  blocked-after med ${String(r.blockedMedian).padStart(4)} worst ${String(r.blockedWorst).padStart(4)}  ` +
      `burst last ${r.burstCatch} ms  definition med ${r.defMedian}${r.unshown ? `  UNSHOWN ${r.unshown}` : ''}`,
  );
  if (process.env.PROBE_DETAIL) {
    console.log(`      each press: ${r.each.join('  ')}`);
    for (const l of r.longest) console.log(`      ${l}`);
  }
}

async function newWatchedPage(ctx, size) {
  const page = await ctx.newPage(size);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  return page;
}

/** Every starter book, a new reader: a finger on a phone, a mouse and the keys on a laptop. */
export async function stepLagInEveryLanguage(ctx) {
  for (const code of LANGUAGES) {
    if (ONLY && !ONLY.has(code)) continue;
    for (const input of INPUTS) {
      const size = input === 'touch' ? PHONE : LAPTOP;
      const page = await newWatchedPage(ctx, size);
      anEntryForEveryWord(page, code);
      try {
        await page.goto(ctx.appUrl);
        await page.evaluate((l) => {
          // Languages written without spaces take their language pack without the question.
          if (['ja', 'zh', 'ko', 'th'].includes(l)) localStorage.setItem('hilight-analysers', JSON.stringify({ [l]: 'yes' }));
          if (l === 'ja') localStorage.setItem('hilight-japanese-word-data', 'ipadic');
        }, code);
        await page.reload();
        await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
        await page.openBook(STARTER(code), { timeout: 120_000 });
        await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the language pack ready' });
        await page.settled({ atLeast: 2500 });
        if (FIRST_STORY[code]) {
          await page.goToChapter(FIRST_STORY[code]);
          await page.settled({ atLeast: 2500 });
        }
        await openAWord(page, input);
        await sleep(800);
        report(code, input, await measureSteps(page, input));
      } catch (error) {
        console.log(`LAG ${code.padEnd(22)} ${input.padEnd(5)} FAILED ${error.message.split('\n')[0]}`);
      } finally {
        await page.close();
      }
    }
  }
}

/** The well-used reader (4,000 words) in the full-size Spanish book. */
export async function stepLagForAWellUsedReader(ctx) {
  for (const input of INPUTS) {
    const size = input === 'touch' ? PHONE : LAPTOP;
    const page = await openFullReader(ctx, { ...size, formTables: 'real', before: (p) => p.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH }) });
    try {
      await sleep(3000);
      await openAWord(page, input);
      await sleep(800);
      report('well-used es', input, await measureSteps(page, input));
    } finally {
      await page.close();
    }
  }
}

/**
 * Next word in the full-size Spanish novel with the well-used reader's 4,000 saved words, each press taken apart:
 * (1) until the highlight is drawn on the next word, (2) until the panel shows it, (3) until its definition shows.
 * At reading pace (READ_MS between presses) and in a quick burst; first with definitions not on the device (each
 * answer after LATENCY ms, as over a phone's network), then again over the same words, their definitions saved.
 * On the phone the page cannot hover, as a phone cannot. PROBE_INPUTS narrows the inputs.
 */
export async function nextWordPartsForAWellUsedReader(ctx) {
  for (const input of INPUTS) {
    const size = input === 'touch' ? PHONE : LAPTOP;
    const page = await openFullReader(ctx, {
      ...size,
      formTables: 'real',
      before: async (p) => {
        await p.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
        if (input === 'touch') await p.session.send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'none' }, { name: 'any-hover', value: 'none' }, { name: 'pointer', value: 'coarse' }] });
      },
    });
    anEntryForEveryWord(page, 'es');
    try {
      await sleep(3000);
      await openAWord(page, input);
      await sleep(1500);
      await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
      const pass = async (name, presses, gap, dir = 1) => {
        const from = await page.evaluate(() => window.__lag.presses.length);
        const profiling = process.env.PROBE_PROFILE && name === process.env.PROBE_PROFILE;
        if (profiling) {
          traceMapping ??= await import('@jridgewell/trace-mapping');
          await page.session.send('Profiler.enable');
          await page.session.send('Profiler.setSamplingInterval', { interval: 250 });
          await page.session.send('Profiler.start');
        }
        for (let i = 0; i < presses; i++) {
          await pressOnce(page, input, dir, gap < 200);
          await sleep(gap);
        }
        if (profiling) printProfile((await page.session.send('Profiler.stop')).profile);
        await sleep(2500);
        const lag = await page.evaluate(() => window.__lag);
        const mine = lag.presses.slice(from);
        const defOf = (p) => {
          if (!p.word) return null;
          const d = lag.defs.find((x) => x.word === p.word && x.from >= p.t - 5);
          return d && d.at !== null ? d.at - p.t : null;
        };
        const parts = (p) => ({ lit: p.litPainted === null ? null : p.litPainted - p.t, panel: p.painted === null ? null : p.painted - p.t, def: defOf(p) });
        const each = mine.map(parts);
        const fmt = (k) => `med ${String(median(each.map((e) => e[k]))).padStart(4)} worst ${String(worst(each.map((e) => e[k]))).padStart(5)}`;
        const last = each.at(-1);
        console.log(`PARTS ${input.padEnd(5)} ${name.padEnd(26)} highlight ${fmt('lit')}  panel ${fmt('panel')}  definition ${fmt('def')}  missing def ${each.filter((e) => e.def === null).length}/${each.length}` + (gap < 200 ? `  last press: highlight ${Math.round(last?.lit ?? -1)} panel ${Math.round(last?.panel ?? -1)} definition ${Math.round(last?.def ?? -1)}` : ''));
        if (process.env.PROBE_FRAMES) {
          for (const p of mine.slice(2, 5)) {
            for (const x of lag.frames.filter((f) => f.start >= p.t - 20 && f.start < p.t + 400)) console.log(`      press +${Math.round(x.start - p.t)}: ${x.ms} ms (style+layout ${x.styleLayout}) ${x.all.join(' | ')}`);
            console.log('      --');
          }
        }
        if (process.env.PROBE_DETAIL) console.log('      ' + each.map((e) => `${Math.round(e.lit ?? -1)}/${Math.round(e.panel ?? -1)}/${Math.round(e.def ?? -1)}`).join('  '));
      };
      await pass('reading pace, not saved', STEPS, READ_MS);
      await pass('back (saved)', STEPS, READ_MS, -1);
      await pass('reading pace, saved', STEPS, READ_MS);
      await pass('fast presses, not saved', BURST, input === 'keys' ? 80 : 60);
      await pass('fast presses back (saved)', BURST, input === 'keys' ? 80 : 60, -1);
    } catch (error) {
      console.log(`PARTS ${input} FAILED ${error.message.split('\n')[0]}`);
    } finally {
      await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {});
      await page.close();
    }
  }
}

/** A chapter of 30,000 words, stepped through at once after it opens, while its words are still being marked. */
export async function stepLagInALongChapterStillBeingMarked(ctx) {
  for (const input of INPUTS) {
    const size = input === 'touch' ? PHONE : LAPTOP;
    const page = await newWatchedPage(ctx, size);
    anEntryForEveryWord(page, 'es');
    try {
      await page.goto(ctx.appUrl);
      await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
      await page.openBook(ctx.books.large, { timeout: 60_000 });
      await page.settled({ atLeast: 500 });
      await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
      await page.goToChapter('La parte larga');
      await page.waitFor(() => window.__e2e.words().length > 1000 || null, { timeout: 60_000, message: 'the long chapter shown' });
      await openAWord(page, input);
      report('long chapter marking', input, await measureSteps(page, input));
    } catch (error) {
      console.log(`LAG long chapter marking ${input} FAILED ${error.message.split('\n')[0]}`);
    } finally {
      await page.close();
    }
  }
}

/**
 * A chapter of about 150,000 characters in each language (fixtures/long-books.mjs longChapterBook), stepped through
 * from its middle. On the phone the page cannot hover, as a phone's cannot: the laptop's hover fades cost work that a
 * phone never does.
 */
export async function stepLagInALongChapterInEveryLanguage(ctx) {
  for (const code of LANGUAGES) {
    if (ONLY && !ONLY.has(code)) continue;
    const path = join(tmpdir(), `hilight-long-chapter-${code}.epub`);
    writeFileSync(path, longChapterBook(code));
    for (const input of INPUTS) {
      const size = input === 'touch' ? PHONE : LAPTOP;
      const page = await newWatchedPage(ctx, size);
      if (input === 'touch') {
        await page.session.send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'none' }, { name: 'any-hover', value: 'none' }, { name: 'pointer', value: 'coarse' }] });
      }
      anEntryForEveryWord(page, code);
      try {
        await page.goto(ctx.appUrl);
        await page.evaluate((l) => {
          if (['ja', 'zh', 'ko', 'th'].includes(l)) localStorage.setItem('hilight-analysers', JSON.stringify({ [l]: 'yes' }));
          if (l === 'ja') localStorage.setItem('hilight-japanese-word-data', 'ipadic');
        }, code);
        await page.reload();
        await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
        await page.openBook(path, { timeout: 120_000 });
        await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the language pack ready' });
        await page.settled({ atLeast: 2500 });
        await page.evaluate(() => {
          const scroller = document.querySelector('.epub-scroller');
          if (getComputedStyle(scroller).writingMode.startsWith('vertical')) scroller.scrollLeft = -scroller.scrollWidth / 2;
          else scroller.scrollTop = scroller.scrollHeight / 2;
        });
        await page.settled({ atLeast: 4000 });
        await openAWord(page, input);
        await sleep(800);
        report(`long chapter ${code}`, input, await measureSteps(page, input));
      } catch (error) {
        console.log(`LAG long chapter ${code.padEnd(9)} ${input.padEnd(5)} FAILED ${error.message.split('\n')[0]}`);
      } finally {
        await page.close();
      }
    }
  }
}

/** A book of a million characters and a reader with 30,000 saved words, in Chinese and in Spanish. */
export async function stepLagInAVeryLongBook(ctx) {
  for (const language of ['zh', 'es']) {
    if (ONLY && !ONLY.has(language) && !ONLY.has('long')) continue;
    for (const input of INPUTS) {
      const size = input === 'touch' ? PHONE : LAPTOP;
      const { backup } = longBookReader(language);
      const path = join(tmpdir(), `hilight-lag-long-${language}.json`);
      writeFileSync(path, JSON.stringify(backup));
      const page = await newWatchedPage(ctx, size);
      anEntryForEveryWord(page, language);
      try {
        await page.goto(ctx.appUrl);
        if (language === 'zh') {
          await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ zh: 'yes' })));
          await page.reload();
        }
        await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore from backup on the start screen' });
        await page.setInputFiles('.start-back .backup-open-input', [path]);
        await page.waitFor(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Add from this backup')) || null, { timeout: 120_000, message: 'the backup read' });
        await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Add from this backup')).click());
        await page.waitFor(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup') || null, { timeout: 300_000, message: 'the backup added' });
        await page.escapeOut({ message: 'Backups closed' });
        await page.clickButton('Continue reading', { timeout: 10_000 });
        await page.waitForBook({ timeout: 180_000 });
        await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the book ready to read' });
        await page.settled({ atLeast: 8000 });
        await openAWord(page, input);
        await sleep(800);
        report(`long book ${language}`, input, await measureSteps(page, input));
      } catch (error) {
        console.log(`LAG long book ${language} ${input} FAILED ${error.message.split('\n')[0]}`);
      } finally {
        await page.close();
      }
    }
  }
}
