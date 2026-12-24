/**
 * How long the actions readers use most take to answer (Ane, 21 Dec 2026: "it's important to reduce lag for ALL the most
 * used actions"), in every starter language, with a finger on a phone and with a mouse and the keys on a laptop.
 *
 * Each action is timed from the input event (the finger lifted, the click, the key) to the first frame painted that
 * shows its answer: the word panel for a tapped word, the new highlight for a marked level, the panel gone for Close,
 * the page moving for a page turn, the Vocabulary page open. Next and Previous word have their own probe
 * (step-lag-probe.e2e.mjs). The processor is slowed 4x, as in the speed budget.
 *
 *   PROBE_ONLY=es,zh PROBE_INPUTS=touch node e2e/run.mjs --files=action-lag-probe.e2e.mjs actionLagInEveryLanguage
 *   PROBE_ACTIONS=tap,mark   only these actions (tap, mark, close, page, vocabulary, firstStep)
 *   PROBE_DETAIL=1           each timing and the longest frames
 *   PROBE_PROFILE=1          a CPU profile of the actions, by source function (PROBE_ACTIONS to narrow it)
 *
 * Prints one line per language, input and action: "ACT <case> <input> <action> med <ms> worst <ms> n <count>".
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openFullReader, PHONE, LAPTOP } from './lib/full-reader.mjs';

export const runsAlone = true;
export const onlyWhenNamed = true;
export const timeouts = { actionLagInEveryLanguage: 7_200_000, answerLagInEveryLanguage: 7_200_000, actionLagForAWellUsedReader: 1_200_000, actionLagInALongChapter: 1_200_000 };

const SLOWER = Number(process.env.PROBE_SLOWER ?? 4);
const REPEATS = Number(process.env.PROBE_REPEATS ?? 4);
const LATENCY = Number(process.env.PROBE_LATENCY ?? 300);
const ONLY = process.env.PROBE_ONLY ? new Set(process.env.PROBE_ONLY.split(',')) : null;
const INPUTS = (process.env.PROBE_INPUTS ?? 'touch,mouse,keys').split(',');
const ACTIONS = new Set((process.env.PROBE_ACTIONS ?? 'tap,mark,close,page,vocabulary,firstStep').split(','));
const LANGUAGES = ['ar', 'da', 'de', 'en', 'es', 'fi', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt', 'ru', 'sv', 'th', 'tr', 'uk', 'vi', 'zh'];
const FIRST_STORY = { th: 'พบกันเป็นครั้งแรก' };
/** The starter book, or another book in that language named by PROBE_BOOK_<code> (a short Finnish text, a long Spanish one). */
const STARTER = (code) => process.env[`PROBE_BOOK_${code}`] ?? new URL(`../public/starters/${code}.epub`, import.meta.url).pathname;

/**
 * In the page before its scripts. `arm(check)` waits for the next input event (finger lifted, mouse button released,
 * key pressed, or a wheel turn), then looks at each frame for `check()` to come true; the frame where it does is
 * painted at the next task after it (a message posted in the frame).
 */
const WATCH = `(() => {
  const A = { pending: null, frames: [] };
  window.__act = A;
  A.book = () => document.querySelector('.epub-scroller > div')?.shadowRoot ?? null;
  A.arm = (check) => { A.pending = { check, t: null, shown: null, painted: null, timedOut: false }; };
  const input = (e) => { const p = A.pending; if (p && p.t === null) p.t = e.timeStamp; };
  for (const type of ['pointerup', 'touchend', 'keydown', 'wheel', 'contextmenu']) addEventListener(type, input, { capture: true, passive: true });
  const channel = new MessageChannel();
  channel.port1.onmessage = () => { const p = A.pending; if (p && p.shown !== null && p.painted === null) p.painted = performance.now(); };
  const frame = (t) => {
    const p = A.pending;
    if (p && p.t !== null && p.shown === null) {
      let ok = false;
      try { ok = !!p.check(); } catch {}
      if (ok) { p.shown = t; channel.port2.postMessage(0); }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  new PerformanceObserver((list) => {
    for (const f of list.getEntries()) {
      const top = [...(f.scripts || [])].sort((a, b) => b.duration - a.duration)[0];
      A.frames.push({ start: f.startTime, ms: Math.round(f.duration), blocked: Math.round(f.blockingDuration || 0), parts: 'scripts ' + Math.round(f.scripts.reduce((t, x) => t + x.duration, 0)) + ' ms, render at +' + Math.round((f.renderStart || 0) - f.startTime) + ', style and layout at +' + Math.round((f.styleAndLayoutStart || 0) - f.startTime) + ', scripts: ' + f.scripts.length,
        what: top ? (top.invoker + ' ' + (top.sourceFunctionName || '') + ' ' + (top.sourceURL || '').split('/').pop() + ':' + top.sourceCharPosition + ' forced ' + Math.round(top.forcedStyleAndLayoutDuration)) : '' });
    }
  }).observe({ type: 'long-animation-frame', buffered: true });
})();`;

const BUILD = join(dirname(fileURLToPath(import.meta.url)), '.artifacts', 'build');
const maps = new Map();
let traceMapping = null;

function placeOf(file, line, column) {
  if (!maps.has(file)) {
    const path = join(BUILD, 'assets', `${file}.map`);
    maps.set(file, existsSync(path) ? new traceMapping.TraceMap(readFileSync(path, 'utf8')) : null);
  }
  const map = maps.get(file);
  if (!map || line < 1 || column < 0) return `${file}:${line}`;
  const found = traceMapping.originalPositionFor(map, { line, column });
  return found?.source ? `${found.source.split('/').pop()}:${found.line} ${found.name ?? ''}`.trim() : `${file}:${line}`;
}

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
    self.set(keyOf(top), (self.get(keyOf(top)) ?? 0) + ms);
    const seen = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const key = keyOf(byId.get(at).callFrame);
      if (seen.has(key) || key === '(root)') continue;
      seen.add(key);
      incl.set(key, (incl.get(key) ?? 0) + ms);
    }
  });
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `        ${Math.round(v)} ${k}`).join('\n');
  console.log(`      INCLUSIVE (ms, slowed):\n${top(incl, 45)}\n      SELF:\n${top(self, 25)}`);
}

/** One action traced (PROBE_TRACE=<action>): each style recalculation and layout after it, and what forced it. */
async function traceOnePress(page, press) {
  const stop = await startTrace(page);
  await press();
  await sleep(2500);
  console.log(await stop());
}

/** Start a trace of style and layout passes; the function returned ends it and gives them as lines. */
async function startTrace(page) {
  if (!traceMapping) { const { TraceMap, originalPositionFor } = await import('@jridgewell/trace-mapping'); traceMapping = { TraceMap, originalPositionFor }; }
  const events = [];
  const off = page.session.on('Tracing.dataCollected', ({ value }) => events.push(...value));
  const done = new Promise((resolve) => page.session.on('Tracing.tracingComplete', resolve));
  await page.session.send('Tracing.start', { categories: `devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.stack${process.env.PROBE_INVALIDATIONS ? ',disabled-by-default-devtools.timeline.invalidationTracking' : ''}${process.env.PROBE_SELECTORS ? ',disabled-by-default-blink.debug' : ''}`, transferMode: 'ReportEvents' });
  return async () => {
    await page.session.send('Tracing.end');
    await done;
    off?.();
    return traceLines(events).join('\n');
  };
}

function traceLines(events) {
  const lines = [];
  const start = Math.min(...events.filter((e) => e.name === 'EventDispatch' && /click|keydown|mouseup|pointerup|touchend/.test(e.args?.data?.type ?? '')).map((e) => e.ts));
  if (process.env.PROBE_RENDERING) {
    // Time by kind of work on the main thread (the renderer's main thread only), top-level and nested alike.
    const main = events.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
    const totals = new Map();
    for (const e of events) if (e.ph === 'X' && e.dur && (!main || (e.pid === main.pid && e.tid === main.tid))) totals.set(e.name, (totals.get(e.name) ?? 0) + e.dur);
    for (const [name, dur] of [...totals].sort((a, b) => b[1] - a[1]).slice(0, 25)) lines.push(`      TOTAL ${name} ${Math.round(dur / 1000)} ms`);
    // Layout passes with how much of the tree they touched.
    for (const e of events.filter((e) => ['Layout', 'UpdateLayoutTree', 'PrePaint', 'Paint'].includes(e.name) && e.dur > 20_000).slice(0, 30))
      lines.push(`      PASS ${e.name} ${Math.round(e.dur / 1000)} ms ${JSON.stringify(e.args?.beginData ?? e.args?.data ?? e.args ?? {}).slice(0, 160)} ${JSON.stringify(e.args?.endData ?? {}).slice(0, 120)}`);
  }
  if (process.env.PROBE_SELECTORS) {
    // Time spent matching each style rule, over all the passes traced (Chrome's selector stats).
    const rules = new Map();
    for (const e of events.filter((e) => e.name === 'SelectorStats'))
      for (const t of e.args?.selector_stats?.selector_timings ?? []) {
        const r = rules.get(t.selector) ?? { us: 0, tries: 0, matches: 0 };
        r.us += t['elapsed (us)'] ?? 0;
        r.tries += t.match_attempts ?? 0;
        r.matches += t.match_count ?? 0;
        rules.set(t.selector, r);
      }
    lines.push(`      RULES ${events.filter((e) => e.name === 'SelectorStats').length} passes, ${rules.size} rules, ${Math.round([...rules.values()].reduce((t, r) => t + r.us, 0) / 1000)} ms matching in all`);
    for (const [sel, r] of [...rules].sort((a, b) => b[1].us - a[1].us).slice(0, 30)) lines.push(`      RULE ${Math.round(r.us / 1000)} ms tries ${r.tries} matches ${r.matches}  ${sel.slice(0, 200)}`);
  }
  if (process.env.PROBE_RENDERING === 'all')
    for (const e of events.filter((e) => e.dur > 50_000 && !['Layout', 'UpdateLayoutTree'].includes(e.name) && e.ph === 'X').sort((a, b) => a.ts - b.ts))
      lines.push(`      RENDER ${e.name} ${Math.round(e.dur / 1000)} ms ${JSON.stringify(e.args?.data ?? {}).slice(0, 160)}`);
  for (const e of events.filter((e) => (e.name === 'Layout' || e.name === 'UpdateLayoutTree') && e.dur > 5000).sort((a, b) => a.ts - b.ts)) {
    const d = e.args?.beginData ?? e.args ?? {};
    const stack = (d.stackTrace ?? e.args?.data?.stackTrace ?? []).slice(0, 7).map((f) => (f.url?.includes('/assets/') ? placeOf(f.url.split('/').pop(), f.lineNumber, f.columnNumber - 1) : f.functionName)).join(' < ');
    if (process.env.PROBE_INVALIDATIONS && e.name === 'UpdateLayoutTree') {
      // What marked elements for restyling before this pass: each reason with the elements it named, most first.
      const why = new Map();
      for (const i of events) {
        if (i.ts > e.ts || i.ts < e.ts - 400_000 || !/Invalidation/.test(i.name)) continue;
        const d = i.args?.data ?? {};
        const list = d.invalidationList?.map((l) => JSON.stringify(l)).join(';') ?? '';
        const key = `${i.name} ${d.reason ?? ''} ${list.length > 120 ? `${list.slice(0, 60)}…${list.length}` : list} ${d.changedClass ?? d.changedAttribute ?? d.changedId ?? d.changedPseudo ?? d.selectors?.map((x) => x.selector).join(',') ?? ''} on ${d.nodeName ?? ''}`;
        why.set(key, (why.get(key) ?? 0) + 1);
      }
      for (const [key, n] of [...why].filter(([key]) => !key.startsWith('Layout')).sort((a, b) => b[1] - a[1]).slice(0, 40)) lines.push(`        ${n} x ${key}`);
      // Everything said about the elements that hold the book.
      const holders = /^(HTML|BODY)|class='(app|main-area|reader-area[^']*|epub-scroller|book-host[^']*|book-content)'/;
      for (const i of events) {
        if (i.ts > e.ts || i.ts < e.ts - 400_000 || !/Invalidation/.test(i.name) || i.name.startsWith('Layout')) continue;
        const d = i.args?.data ?? {};
        if (holders.test(d.nodeName ?? '') && d.selectors && d.reason === 'Invalidation set invalidates subtree') lines.push(`        SUBTREE ${d.nodeName}:\n${d.selectors.map((x) => `          ${x.selector}`).join('\n')}`);
        else if (holders.test(d.nodeName ?? '')) lines.push(`        HOLDER ${i.name} ${JSON.stringify(d).slice(0, 400)}`);
      }
    }
    lines.push(`      TRACE +${Math.round((e.ts - start) / 1000)} ${e.name} ${Math.round(e.dur / 1000)} ms dirty ${d.dirtyObjects ?? ''}/${d.totalObjects ?? ''} elements ${e.args?.elementCount ?? ''} ${d.partialLayout ? 'partial' : ''} ${stack}`);
  }
  return lines;
}

/** Every Wiktionary question answered at once with a one-line definition, after LATENCY ms. */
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

/** A word on screen to act on, away from the bars and the panel; `k` picks another one each time. */
const wordOnScreen = (page, k) =>
  page.evaluate((k) => {
    const h = window.__e2e;
    const spans = h.words().filter((s) => h.inView(s) && s.dataset.word && s.getBoundingClientRect().top > 56 && s.getBoundingClientRect().bottom < innerHeight * 0.6 && !s.closest('h1, h2, h3'));
    const span = spans[(k * 5 + 2) % Math.max(1, spans.length)];
    if (!span) return null;
    window.__act.target = span;
    return h.rect(span);
  }, k);

const popupOpen = () => window.__e2e.popup()?.querySelector('.word-panel-low-word, .hl-card-word, [class*="word"]') != null;

/**
 * Time one action: arm the watch with `check` (a function run in the page), do `act`, and wait for the answer to be
 * painted. Returns the time from the input to the painted answer, or null if it never came.
 */
async function timeOne(page, check, act, { timeout = 10_000 } = {}) {
  await page.evaluate((src) => window.__act.arm(new Function(`return (${src})();`)), check.toString());
  // PROBE_PROFILE=press: a profile of this press alone, printed by `add` for the actions PROBE_PROFILE_ACTION names.
  const profiling = process.env.PROBE_PROFILE === 'press';
  const stopTrace = process.env.PROBE_TRACE && process.env.PROBE_TRACE !== 'vocabulary' ? await startTrace(page) : null;
  if (profiling) {
    if (!traceMapping) { const { TraceMap, originalPositionFor } = await import('@jridgewell/trace-mapping'); traceMapping = { TraceMap, originalPositionFor }; }
    await page.session.send('Profiler.setSamplingInterval', { interval: 100 });
    await page.session.send('Profiler.start');
  }
  if (process.env.PROBE_MUTATIONS === 'all')
    await page.evaluate(() => {
      window.__muts = [];
      const watch = (root) => new MutationObserver((list) => {
        for (const m of list) {
          const many = m.target.querySelectorAll?.('*').length ?? 0;
          if (many > 300 || m.target.shadowRoot) window.__muts.push(`${m.target.nodeName}.${String(m.target.className).split(' ')[0]} (${many}) ${m.attributeName}: ${String(m.oldValue).slice(0, 80)} -> ${String(m.target.getAttribute(m.attributeName)).slice(0, 80)}`);
        }
      }).observe(root, { subtree: true, attributes: true, attributeOldValue: true });
      watch(document.documentElement);
      const book = document.querySelector('.book-host')?.shadowRoot;
      if (book) watch(book);
    });
  await act();
  const start = Date.now();
  try {
    for (;;) {
      const p = await page.evaluate(() => {
        const p = window.__act.pending;
        return { t: p.t, painted: p.painted };
      });
      if (p.painted !== null && p.t !== null) return p.painted - p.t;
      if (Date.now() - start > timeout) return null;
      await sleep(50);
    }
  } finally {
    if (profiling) lastProfile = (await page.session.send('Profiler.stop')).profile;
    if (stopTrace) lastTrace = await stopTrace();
    if (process.env.PROBE_MUTATIONS === 'all') lastTrace = `${lastTrace ?? ''}\n${(await page.evaluate(() => window.__muts)).map((m) => `      MUT ${m}`).join('\n')}`;
  }
}
let lastProfile = null;
let lastTrace = null;

/** Close whatever is open: Escape, and the Close button if one is left. */
async function closeOpen(page) {
  for (let i = 0; i < 2; i++) {
    if (!(await page.evaluate(() => window.__e2e.popup() !== null || document.querySelector('#vocab-panel.open') !== null))) return;
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
  }
}

/** A starter that opens on its title page: Start reading, so that words are on screen. */
async function pastTheTitlePage(page) {
  for (let i = 0; i < 3; i++) {
    if (await page.evaluate(() => window.__e2e.words().filter((s) => window.__e2e.inView(s)).length > 12)) return;
    const start = await page.evaluate(() => {
      const root = window.__e2e.root();
      const b = [...(root?.querySelectorAll('button') ?? []), ...document.querySelectorAll('button')].find((b) => /start reading/i.test(b.textContent) && b.getBoundingClientRect().width > 0);
      return b ? window.__e2e.rect(b) : null;
    });
    if (start) await page.click(start.x, start.y);
    else await page.evaluate(() => window.__e2e.scroller().scrollBy(0, innerHeight * 0.6));
    await page.settled({ atLeast: 1200 });
  }
}

/** Words on screen to act on: back up a little when the page turns left too few in view (a chapter's end). */
async function wordsInView(page) {
  for (let i = 0; i < 4; i++) {
    if (await page.evaluate(() => window.__e2e.words().filter((s) => window.__e2e.inView(s) && s.getBoundingClientRect().top > 56 && s.getBoundingClientRect().bottom < innerHeight * 0.6).length > 4)) return;
    await page.evaluate(() => window.__e2e.scroller().scrollBy({ top: -innerHeight * 0.4, behavior: 'instant' }));
    await page.settled({ atLeast: 600 });
  }
}

/** Open a word's panel the way `input` does: a tap, a right-click (a click marks on a laptop), or Tab. */
async function openWord(page, input, k) {
  if (input === 'keys') {
    await page.key('Tab');
    return;
  }
  const at = await wordOnScreen(page, k);
  if (!at) throw new Error(`no word on screen: ${await page.evaluate(() => window.__e2e.words().filter((s) => window.__e2e.inView(s)).slice(0, 5).map((s) => s.textContent + '@' + Math.round(s.getBoundingClientRect().top)).join(' ') + ' h ' + innerHeight + ' all ' + window.__e2e.words().length + ' first ' + JSON.stringify(window.__e2e.words()[0]?.getBoundingClientRect()) + ' sc ' + JSON.stringify(window.__e2e.scroller()?.getBoundingClientRect()) + ' top ' + window.__e2e.scroller()?.scrollTop + ' text ' + (window.__e2e.root()?.textContent || '').slice(0, 120) + ' panels ' + [...document.querySelectorAll('.open')].map((e) => e.id || e.className).join(','))}`);
  if (input === 'mouse') {
    await page.mouse('mouseMoved', at.x, at.y);
    await page.mouse('mousePressed', at.x, at.y, { button: 'right', buttons: 2, clickCount: 1 });
    await page.mouse('mouseReleased', at.x, at.y, { button: 'right', buttons: 0, clickCount: 1 });
  } else await page.click(at.x, at.y);
}

/** The level buttons in the open panel: a level other than the word's own. */
const levelButton = (page) =>
  page.evaluate(() => {
    const b = [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => b.getAttribute('aria-pressed') !== 'true' && b.getBoundingClientRect().width > 0);
    return b ? window.__e2e.rect(b) : null;
  });

/** The word whose panel is open, kept to watch its level. */
const holdPressedWord = (page) =>
  page.evaluate(() => {
    const span = window.__act.book()?.querySelector('.hl-pressed');
    window.__act.target = span ?? null;
    window.__act.level = span?.dataset.level ?? null;
    return span !== null && span !== undefined;
  });

/** Adds a time to `times`, and prints the press's profile or trace when PROBE_PROFILE=press or PROBE_TRACE ask for it. */
const adder = (times) => (name, ms) => {
  (times[name] ??= []).push(ms);
  if (lastProfile && new RegExp(process.env.PROBE_PROFILE_ACTION ?? '.').test(name)) {
    console.log(`      PRESS ${name} ${Math.round(ms ?? -1)} ms`);
    printProfile(lastProfile);
  }
  lastProfile = null;
  if (lastTrace && new RegExp(process.env.PROBE_TRACE).test(name)) console.log(`      PRESS ${name} ${Math.round(ms ?? -1)} ms\n${lastTrace}`);
  lastTrace = null;
};

/** Run every action REPEATS times on the open book; returns { action: [ms...] } and the long frames. */
async function measureActions(page, input) {
  if (process.env.PROBE_DROP_RULES) {
    // Bisecting the style rules that restyle the whole page: the rules whose text matches PROBE_DROP_RULES, numbered
    // in order over the page and the book, those in PROBE_DROP_RANGE (from-to) taken out.
    const dropped = await page.evaluate(([pattern, range]) => {
      const match = new RegExp(pattern);
      const [from, to] = (range ?? '0-1000000').split('-').map(Number);
      let n = 0;
      const names = [];
      const walk = (list) => {
        for (let i = list.cssRules.length - 1; i >= 0; i--) {
          const rule = list.cssRules[i];
          if (rule.cssRules && !rule.selectorText) walk(rule);
          else if (rule.selectorText && match.test(rule.selectorText)) {
            if (n >= from && n < to) { names.push(rule.selectorText.slice(0, 120)); list.deleteRule(i); }
            n++;
          }
        }
      };
      const roots = [document, document.querySelector('.book-host')?.shadowRoot].filter(Boolean);
      for (const root of roots) for (const sheet of [...root.styleSheets, ...(root.adoptedStyleSheets ?? [])]) {
        try { walk(sheet); } catch {}
      }
      return { n, names };
    }, [process.env.PROBE_DROP_RULES, process.env.PROBE_DROP_RANGE]);
    console.log(`      DROPPED ${dropped.names.length} of ${dropped.n}: ${process.env.PROBE_DROP_LIST ? dropped.names.join(' || ') : ''}`);
  }
  const times = {};
  const add = adder(times);
  await page.evaluate(() => (window.__act.frames.length = 0));
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  if (process.env.PROBE_PROFILE) {
    if (process.env.PROBE_PROFILE === 'press') await page.session.send('Profiler.enable');
  }
  if (process.env.PROBE_PROFILE && process.env.PROBE_PROFILE !== 'press') {
    const { TraceMap, originalPositionFor } = await import('@jridgewell/trace-mapping');
    traceMapping = { TraceMap, originalPositionFor };
    await page.session.send('Profiler.enable');
    await page.session.send('Profiler.setSamplingInterval', { interval: 250 });
    await page.session.send('Profiler.start');
  }
  try {
    for (let k = 0; k < REPEATS; k++) {
      await wordsInView(page);
      // Open a word's panel.
      if (ACTIONS.has('tap') || ACTIONS.has('mark') || ACTIONS.has('close')) {
        const opened = await timeOne(page, popupOpen, () => openWord(page, input, k));
        if (ACTIONS.has('tap')) add(input === 'keys' ? 'open (Tab)' : input === 'mouse' ? 'open (right-click)' : 'tap a word', opened);
        await sleep(900);
      }
      // Mark a level: the word wears its new highlight.
      if (ACTIONS.has('mark') && (await holdPressedWord(page))) {
        const before = await page.evaluate(() => window.__act.level);
        const check = () => window.__act.target && window.__act.target.dataset.level !== window.__act.level;
        if (input === 'keys') {
          const digit = before === '1' ? '3' : '2';
          add('mark a level', await timeOne(page, check, () => page.key(digit)));
        } else {
          const at = await levelButton(page);
          if (at) add('mark a level', await timeOne(page, check, () => page.click(at.x, at.y)));
        }
        await sleep(900);
      }
      // Close the panel.
      if (ACTIONS.has('close') && (await page.evaluate(() => window.__e2e.popup() !== null))) {
        const gone = () => window.__e2e.popup() === null;
        if (input === 'keys') add('close the panel', await timeOne(page, gone, () => page.key('Escape')));
        else {
          const at = await page.evaluate(() => {
            const b = [...document.querySelectorAll('button')].find((b) => /^close$/i.test((b.getAttribute('aria-label') || b.textContent || '').trim()) && b.getBoundingClientRect().width > 0);
            return b ? window.__e2e.rect(b) : null;
          });
          if (at) add('close the panel', await timeOne(page, gone, () => page.click(at.x, at.y)));
        }
        await sleep(700);
      }
      await closeOpen(page);
      // A laptop click on a word marks it at once.
      if (ACTIONS.has('mark') && input === 'mouse') {
        const at = await wordOnScreen(page, k + 7);
        if (at) {
          await page.evaluate(() => (window.__act.level = window.__act.target.dataset.level ?? null));
          add('click marks a word', await timeOne(page, () => window.__act.target.dataset.level !== window.__act.level, () => page.click(at.x, at.y)));
          await sleep(900);
          await closeOpen(page);
        }
      }
      // Turn the page on: the page starts to move.
      if (ACTIONS.has('page')) {
        await page.evaluate(() => (window.__act.scroll = window.__e2e.scroller().scrollTop + window.__e2e.scroller().scrollLeft));
        const moved = () => window.__e2e.scroller().scrollTop + window.__e2e.scroller().scrollLeft !== window.__act.scroll;
        if (input === 'keys') add('next page (Space)', await timeOne(page, moved, () => page.key(' ')));
        else if (input === 'mouse') add('wheel', await timeOne(page, moved, () => page.session.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 400, deltaX: 0, deltaY: 300 })));
        else {
          add(
            'swipe the page',
            await timeOne(page, moved, async () => {
              const at = { x: 187, y: 560 };
              await page.touch('touchStart', [{ x: at.x, y: at.y }]);
              for (let i = 1; i <= 10; i++) {
                await page.touch('touchMove', [{ x: at.x, y: at.y - i * 30 }]);
                await sleep(16);
              }
              // The finger lifted: the time starts here, but the page already moves under the finger.
              await page.touch('touchEnd', []);
            }),
          );
        }
        await sleep(1200);
        if (process.env.PROBE_DETAIL) console.log('      scroll', await page.evaluate(() => [window.__act.scroll, window.__e2e.scroller().scrollTop, window.__e2e.scroller().scrollLeft]));
      }
    }
    // Open Vocabulary from a word's panel.
    if (ACTIONS.has('vocabulary')) {
      for (let k = 0; k < Math.min(REPEATS, 3); k++) {
        await wordsInView(page);
        await openWord(page, input, k + 3);
        await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 30_000, message: 'the word panel' });
        await sleep(900);
        const button = await page.evaluate(() => {
          const b = [...document.querySelectorAll('.hl-popup button')].find((b) => /open in vocabulary/i.test(b.textContent || b.getAttribute('aria-label') || ''));
          return b ? window.__e2e.rect(b) : null;
        });
        if (process.env.PROBE_MUTATIONS && k === 1)
          await page.evaluate(() => {
            // Attribute changes on elements with many elements under them: each may restyle all of them.
            window.__muts = [];
            const watch = (root) => new MutationObserver((list) => {
              for (const m of list) {
                const many = m.target.querySelectorAll?.('*').length ?? 0;
                if (many > 300 || m.target.shadowRoot) window.__muts.push(`${m.target.nodeName}.${String(m.target.className).split(' ')[0]} (${many}) ${m.attributeName}: ${String(m.oldValue).slice(0, 80)} -> ${String(m.target.getAttribute(m.attributeName)).slice(0, 80)}`);
              }
            }).observe(root, { subtree: true, attributes: true, attributeOldValue: true });
            watch(document.documentElement);
            // Inherited values on the book's ancestors, to compare after the press.
            window.__chain = () => {
              const out = {};
              for (let el = document.querySelector('.book-host'); el; el = el.parentElement) {
                const cs = getComputedStyle(el);
                for (let i = 0; i < cs.length; i++) out[`${el.nodeName}.${String(el.className).split(' ')[0]} ${cs[i]}`] = cs.getPropertyValue(cs[i]);
              }
              return out;
            };
            window.__before = window.__chain();
            const book = document.querySelector('.book-host')?.shadowRoot;
            if (book) watch(book);
          });
        if (button && process.env.PROBE_TRACE === 'vocabulary' && k === 1) await traceOnePress(page, () => page.click(button.x, button.y));
        else if (button) add('open Vocabulary', await timeOne(page, () => document.querySelector('#vocab-panel.open .vt-word') !== null, () => page.click(button.x, button.y)));
        else if (input === 'keys') add('open Vocabulary', await timeOne(page, () => document.querySelector('#vocab-panel.open .vt-word') !== null, () => page.key('v')));
        await sleep(1200);
        if (process.env.PROBE_DEPS) console.log(`      DEPS ${await page.evaluate(() => { const c = window.__changed ?? []; window.__changed = []; return c.join(' | '); })}`);
        if (process.env.PROBE_MUTATIONS && k === 1) console.log((await page.evaluate(() => { const now = window.__chain(); return Object.keys(now).filter((k) => now[k] !== window.__before[k]).map((k) => `${k}: ${String(window.__before[k]).slice(0, 60)} -> ${String(now[k]).slice(0, 60)}`); })).map((m) => `      CHANGED ${m}`).join('\n'));
        if (process.env.PROBE_MUTATIONS && k === 1) console.log((await page.evaluate(() => window.__muts)).map((m) => `      MUT ${m}`).join('\n'));
        if (process.env.PROBE_DETAIL) console.log(`      elements: ${await page.evaluate(() => [...document.querySelectorAll('#vocab-panel > *, #vocab-panel')].map((e) => `${e.className.split(' ')[0]}=${e.querySelectorAll('*').length}`).join(' ') + ` book=${document.querySelector('.book-host')?.shadowRoot?.querySelectorAll('*').length} page=${document.querySelectorAll('*').length}`)}`);
        await closeOpen(page);
        await closeOpen(page);
        await sleep(600);
      }
    }
    if (process.env.PROBE_PROFILE && process.env.PROBE_PROFILE !== 'press') printProfile((await page.session.send('Profiler.stop')).profile);
    return { times, frames: await page.evaluate(() => [...window.__act.frames].sort((a, b) => b.ms - a.ms).slice(0, 4)) };
  } finally {
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
}

function report(name, input, { times, frames }) {
  for (const [action, list] of Object.entries(times)) {
    console.log(`ACT ${name.padEnd(22)} ${input.padEnd(5)} ${action.padEnd(20)} med ${String(median(list)).padStart(4)} worst ${String(worst(list)).padStart(4)} n ${list.filter((x) => x !== null).length}/${list.length}`);
    if (process.env.PROBE_DETAIL) console.log(`      ${list.map((x) => (x === null ? '-' : Math.round(x))).join(' ')}`);
  }
  if (process.env.PROBE_DETAIL) for (const f of frames) console.log(`      long frame ${f.ms} ms: ${f.what}`);
}

async function newWatchedPage(ctx, size) {
  const page = await ctx.newPage(size);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  return page;
}

/** Press a button the way `input` does: a finger tap, a mouse click, or `key`. */
async function pressAnswer(page, input, selector, key) {
  if (input === 'keys') return page.key(key);
  const at = await page.evaluate((sel) => {
    const b = [...document.querySelectorAll(sel)].find((x) => x.getBoundingClientRect().width > 0 && !x.disabled);
    return b ? window.__e2e.rect(b) : null;
  }, selector);
  if (!at) throw new Error(`no ${selector} to press`);
  await page.click(at.x, at.y, { pointer: input === 'touch' ? 'touch' : 'mouse' });
}

/** What the Sort card or the Practice card shows now: changes when the next card is drawn, or a card turns over. */
const CARD_NOW = `() => {
  const sort = document.querySelector('.sort-card:not(.under) .sort-word');
  if (sort) return 'sort ' + sort.textContent;
  const p = document.querySelector('.practice-content');
  if (!p) return null;
  return [p.querySelector('.practice-end-title') ? 'end' : '', [...p.querySelectorAll('.practice-dots .practice-dot')].map((d) => d.className).join(','), p.querySelector('.practice-card')?.textContent ?? '', p.querySelector('.practice-actions')?.textContent ?? ''].join('|');
}`;
const holdCard = (page) => page.evaluate((src) => { window.__act.cardNow = new Function(`return (${src})();`); window.__act.card = window.__act.cardNow(); }, CARD_NOW);
const cardChanged = () => window.__act.cardNow() !== window.__act.card;

/** Sort: a round of the next pages' words, answered Know it and Not sure in turn. Returns the times of each answer. */
async function measureSort(page, input, times) {
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort'), { message: 'Sort' });
  await page.settled({ atLeast: 600 });
  const start = () => page.evaluate(() => {
    const b = [...document.querySelectorAll('.sort button')].find((x) => /^Sort \d+ words?/.test(x.textContent.trim()) && x.getBoundingClientRect().width > 0);
    b?.click();
    return Boolean(b);
  });
  if (!(await start())) {
    await page.clickButton('In the next pages', { partial: true, within: '.sort' }).catch(() => {});
    await page.settled({ atLeast: 300 });
    if (!(await start())) throw new Error(`no Sort round to start: ${await page.evaluate(() => [...document.querySelectorAll('.sort button')].map((b) => b.textContent.trim()).join(' | '))}`);
  }
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: 'the first card' });
  await page.settled({ atLeast: 800 });
  for (let k = 0; k < REPEATS * 2; k++) {
    if (!(await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word') !== null))) break;
    await holdCard(page);
    const knew = k % 2 === 0;
    adder(times)('Sort answer', await timeOne(page, cardChanged, () => pressAnswer(page, input, knew ? `.sort-answers .sort-big:last-child` : `.sort-answers .sort-big:first-child`, knew ? 'ArrowRight' : 'ArrowLeft')));
    await sleep(700);
  }
  await page.key('Escape');
  await page.settled({ atLeast: 600 });
  if (await page.evaluate(() => document.querySelector('.sort') !== null)) await page.key('Escape');
  await page.settled({ atLeast: 600 });
}

/** Practice: a few words saved, a session of the words due, each card shown and answered. */
async function measurePractice(page, input, times) {
  const words = await page.evaluate(() => {
    const seen = new Set();
    return window.__e2e.words().filter((s) => window.__e2e.inView(s) && s.dataset.level === '0' && s.dataset.word && !seen.has(s.dataset.word) && seen.add(s.dataset.word)).slice(2, 6).map((s) => s.textContent);
  });
  for (const word of words) await page.markWord(word).catch(() => {});
  await page.key('Escape');
  await page.settled({ atLeast: 600 });
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the Practice start screen', timeout: 15_000 }).catch(async (e) => { throw new Error(`${e.message.split('\n')[0]}: ${await page.evaluate(() => [...document.querySelectorAll('.open, [open]')].map((x) => x.id || x.className).join(', ')) + ' :: ' + (document.querySelector('.practice-content')?.innerText ?? '').slice(0, 300).replace(/\s+/g, ' ')}`); });
  await page.clickButton('Words due today', { within: '.practice', partial: true }).catch(() => {});
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session' });
  await page.settled({ atLeast: 800 });
  for (let k = 0; k < REPEATS * 2; k++) {
    const card = await page.evaluate(() => ({
      end: document.querySelector('.practice-end-title') !== null,
      show: Boolean(document.querySelector('.practice-show')),
      knew: Boolean(document.querySelector('.practice-knew')),
      choices: document.querySelectorAll('.practice-choice:not(:disabled)').length,
      picked: document.querySelector('.practice-choice.right') !== null,
    }));
    if (card.end) break;
    await holdCard(page);
    if (card.show) adder(times)('Practice show answer', await timeOne(page, cardChanged, () => pressAnswer(page, input, '.practice-show', 'Space')));
    else if (card.knew) adder(times)('Practice Knew it', await timeOne(page, cardChanged, () => pressAnswer(page, input, '.practice-knew', 'ArrowRight')));
    else if (card.choices >= 2 && !card.picked) adder(times)('Practice pick', await timeOne(page, cardChanged, () => pressAnswer(page, input, '.practice-choice', '1')));
    else adder(times)('Practice next card', await timeOne(page, cardChanged, () => pressAnswer(page, input, '.practice-actions .btn-primary', 'Enter')));
    await sleep(700);
  }
  await page.key('Escape');
  await page.settled({ atLeast: 600 });
}

/** Sort and Practice answers in every starter book: a finger on a phone, a mouse and the keys on a laptop. */
export async function answerLagInEveryLanguage(ctx) {
  for (const code of LANGUAGES) {
    if (ONLY && !ONLY.has(code)) continue;
    for (const input of INPUTS) {
      const page = await newWatchedPage(ctx, input === 'touch' ? PHONE : LAPTOP);
      anEntryForEveryWord(page, code);
      const times = {};
      try {
        await page.goto(ctx.appUrl);
        await page.evaluate((l) => {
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
        await pastTheTitlePage(page);
        await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
        if (process.env.PROBE_PROFILE) await page.session.send('Profiler.enable');
        if (ACTIONS.has('sort') || !process.env.PROBE_ACTIONS) await measureSort(page, input, times).catch((e) => console.log(`ACT ${code} ${input} Sort FAILED ${e.message.split('\n')[0]}`));
        if (ACTIONS.has('practice') || !process.env.PROBE_ACTIONS) await measurePractice(page, input, times).catch((e) => console.log(`ACT ${code} ${input} Practice FAILED ${e.message.split('\n')[0]}`));
        report(code, input, { times, frames: await page.evaluate(() => [...window.__act.frames].sort((a, b) => b.ms - a.ms).slice(0, 4)) });
      } catch (error) {
        console.log(`ACT ${code.padEnd(22)} ${input.padEnd(5)} FAILED ${error.message.split('\n')[0]}`);
      } finally {
        await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {});
        await page.close();
      }
    }
  }
}

/** Every starter book, a new reader: a finger on a phone, a mouse and the keys on a laptop. */
export async function actionLagInEveryLanguage(ctx) {
  for (const code of LANGUAGES) {
    if (ONLY && !ONLY.has(code)) continue;
    for (const input of INPUTS) {
      const page = await newWatchedPage(ctx, input === 'touch' ? PHONE : LAPTOP);
      anEntryForEveryWord(page, code);
      try {
        await page.goto(ctx.appUrl);
        await page.evaluate((l) => {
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
        await pastTheTitlePage(page);
        report(code, input, await measureActions(page, input));
      } catch (error) {
        console.log(`ACT ${code.padEnd(22)} ${input.padEnd(5)} FAILED ${error.message.split('\n')[0]}`);
      } finally {
        await page.close();
      }
    }
  }
}

/** The well-used reader (4,000 words) in the full-size Spanish book, with the real tables of word forms. */
export async function actionLagForAWellUsedReader(ctx) {
  for (const input of INPUTS) {
    const page = await openFullReader(ctx, { ...(input === 'touch' ? PHONE : LAPTOP), formTables: 'real', before: (p) => p.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH }) });
    try {
      await sleep(3000);
      report('well-used es', input, await measureActions(page, input));
    } catch (error) {
      console.log(`ACT ${'well-used es'.padEnd(22)} ${input.padEnd(5)} FAILED ${error.message.split('\n')[0]}`);
    } finally {
      await page.close();
    }
  }
}

/**
 * The first press of Next word right after a long chapter opens (a 30,000-word chapter whose words are still being
 * marked): the slowest single press left by the Next and Previous work.
 */
export async function actionLagInALongChapter(ctx) {
  for (const input of INPUTS) {
    const page = await newWatchedPage(ctx, input === 'touch' ? PHONE : LAPTOP);
    try {
      await page.goto(ctx.appUrl);
      await page.openBook(ctx.books.large, { timeout: 120_000 });
      await page.settled({ atLeast: 1500 });
      const times = {};
      for (let round = 0; round < Math.max(2, Math.min(REPEATS, 3)); round++) {
        await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
        // PROBE_PROFILE=open: a CPU profile of going to the long chapter.
        if (process.env.PROBE_PROFILE === 'open' && round === 0) {
          if (!traceMapping) { const { TraceMap, originalPositionFor } = await import('@jridgewell/trace-mapping'); traceMapping = { TraceMap, originalPositionFor }; }
          await page.session.send('Profiler.enable');
          await page.session.send('Profiler.setSamplingInterval', { interval: 500 });
          await page.session.send('Profiler.start');
        }
        const mark = (what) => process.env.PROBE_DETAIL && page.evaluate((w) => console.log(`[mark] ${w} ${Math.round(performance.now())}`), what).then(() => page.evaluate(() => Math.round(performance.now()))).then((t) => console.log(`      AT ${t} ${what}`));
        await mark('to the long chapter');
        await page.goToChapter('La parte larga');
        await mark('in the long chapter');
        if (process.env.PROBE_GAPS && round === 0)
          await page.evaluate(() => {
            // Gaps between frames, and between turns of a task loop: tells drawing held back from a busy main thread.
            window.__gaps = [];
            const t0 = performance.now();
            let lastFrame = t0;
            let lastTask = t0;
            const frame = (now) => { if (now - lastFrame > 150) window.__gaps.push(`frame gap ${Math.round(now - lastFrame)} ms ending at ${Math.round(now)}`); lastFrame = now; if (now - t0 < 12000) requestAnimationFrame(frame); };
            requestAnimationFrame(frame);
            const channel = new MessageChannel();
            channel.port1.onmessage = () => { const now = performance.now(); if (now - lastTask > 150) window.__gaps.push(`task gap ${Math.round(now - lastTask)} ms ending at ${Math.round(now)}`); lastTask = now; if (now - t0 < 12000) setTimeout(() => channel.port2.postMessage(0), 20); };
            channel.port2.postMessage(0);
          });
        const stopOpenTrace = process.env.PROBE_RENDERING && round === 0 ? await startTrace(page) : null;
        if (process.env.PROBE_PROFILE === 'open' && round === 0) {
          await sleep(3000);
          printProfile((await page.session.send('Profiler.stop')).profile);
          const frames = await page.evaluate(() => [...window.__act.frames].sort((a, b) => b.ms - a.ms).slice(0, 3));
          for (const f of frames) console.log(`      long frame ${f.ms} ms: ${f.what}`);
        }
        await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await page.waitFor(() => window.__e2e.words().some((s) => window.__e2e.inView(s)), { timeout: 60_000, message: 'words on screen' });
        await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
        await sleep(300);
        if (stopOpenTrace) { await sleep(8000); console.log(await stopOpenTrace()); }
        if (process.env.PROBE_GAPS && round === 0) { await sleep(9000); console.log((await page.evaluate(() => window.__gaps)).map((g) => `      GAP ${g}`).join('\n')); }
        (times['open a word'] ??= []).push(await timeOne(page, popupOpen, () => openWord(page, input, 0)));
        await sleep(600);
        await page.evaluate(() => (window.__act.word = window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent ?? null));
        const changed = () => (window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent ?? null) !== window.__act.word;
        (times['first Next word'] ??= []).push(
          await timeOne(page, changed, async () => {
            if (input === 'keys') return page.key('n');
            const at = await page.evaluate(() => {
              const b = [...document.querySelectorAll('.panel-nav-next')].find((x) => x.getBoundingClientRect().width > 0);
              return b ? window.__e2e.rect(b) : null;
            });
            if (at) await page.click(at.x, at.y, { pointer: input === 'touch' ? 'touch' : 'mouse' });
          }),
        );
        await sleep(600);
        await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await closeOpen(page);
        await mark('back to Uno');
        await page.goToChapter('Uno').catch(() => {});
        await page.settled({ atLeast: 800 });
        await mark('in Uno');
      }
      if (process.env.PROBE_DETAIL) for (const f of await page.evaluate(() => [...window.__act.frames].filter((f) => f.ms > 1000))) console.log(`      LONG at ${Math.round(f.start)} for ${f.ms} ms: ${f.parts}`);
      report('long chapter, just opened', input, { times, frames: await page.evaluate(() => [...window.__act.frames].sort((a, b) => b.ms - a.ms).slice(0, 4)) });
    } catch (error) {
      console.log(`ACT ${'long chapter, just opened'.padEnd(22)} ${input.padEnd(5)} FAILED ${error.message.split('\n')[0]}`);
    } finally {
      await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {});
      await page.close();
    }
  }
}

/**
 * What runs in the 4 s after the words show on a reopen (the speed budget's "reopen, after the words show"): the
 * full-size book, 4,000 saved words and the real tables of forms, a phone at 4x. A CPU profile of those 4 s, by
 * source function. REOPEN_ROUNDS (2) reopens.
 */
export async function workAfterReopen(ctx) {
  const page = await openFullReader(ctx, { ...PHONE, formTables: 'real' });
  await sleep(4000);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  if (!traceMapping) { const { TraceMap, originalPositionFor } = await import('@jridgewell/trace-mapping'); traceMapping = { TraceMap, originalPositionFor }; }
  await page.session.send('Profiler.enable');
  await page.session.send('Profiler.setSamplingInterval', { interval: 250 });
  for (let k = 0; k < Number(process.env.REOPEN_ROUNDS ?? 2); k++) {
    await page.reload({ timeout: 60_000 });
    await page.waitFor(() => window.__e2e?.words?.().some((span) => window.__e2e.inView(span)), { timeout: 60_000, message: 'the words on screen' });
    const stopTrace = process.env.PROBE_TRACE === 'reopen' ? await startTrace(page) : null;
    if (!stopTrace) await page.session.send('Profiler.start');
    await sleep(4000);
    if (stopTrace) console.log(await stopTrace());
    else printProfile((await page.session.send('Profiler.stop')).profile);
  }
}
