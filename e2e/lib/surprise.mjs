/**
 * The surprise probe's measuring tools (six-week plan, Lane C, story C1). A reader is surprised when the app does
 * something they did not ask for or cannot see coming. The probe counts seven kinds, each against a target:
 *
 * - moved:        how far the control just pressed moved before the next press (target at most 1 px)
 * - placeLost:    lines between the reading place before and after an event (target 0)
 * - pause:        ms from a press to the first change on screen, on a slowed phone (target under 100 ms)
 * - jump:         layout shift inside the reading area while nobody touches it (target 0)
 * - unasked:      a word, phrase, note or setting written without a press on that thing (target 0)
 * - interruption: messages and asks that came up, and any covering the next press (target 0 covering)
 * - deadEnd:      a screen with no visible way back, or a wait that does not end (target 0)
 *
 * `installSurpriseWatch` goes in before the app loads; `Surprise` drives one task at a time and keeps what it saw.
 */
import { setTimeout as sleep } from 'node:timers/promises';

/** What counts as a message or an ask on screen. */
export const MESSAGE_SELECTOR = [
  '.message-line',
  '.placed-message',
  '.toast-area > *',
  '.slip-tip',
  '.unsaved-line',
  '[role="alertdialog"]',
].join(', ');

/** Settings and records the app keeps by itself: the place, the diary, visit counts, sizes. Not counted as changes. */
const BACKGROUND_KEYS =
  /place|position|reading|opened|last|visit|use-record|seen|told|diary|session|tip|count|width|height|measure|scroll|left-at|came|now|time|backup|ask|request|shown|sw-|update|install|fetch-ahead|histories|definition-sources|^hilight-sort$|probe|e2e/i;

/** The watch the page carries from its first script: writes, layout shifts, slow events, messages, first changes. */
const WATCH = `(() => {
  if (window.__surprise) return;
  const s = { writes: [], shifts: [], events: [], messages: [], changes: [], pressAt: null };
  Object.defineProperty(window, '__surprise', { value: s, configurable: true });
  const watched = new Set(['words', 'phrases', 'notes']);
  const keyOf = (v) => {
    if (v == null) return '';
    if (Array.isArray(v)) return v.join('/');
    if (typeof v === 'object') return [v.language, v.word ?? v.id ?? v.text].filter(Boolean).join('/');
    return String(v);
  };
  for (const op of ['put', 'add', 'delete', 'clear']) {
    const original = IDBObjectStore.prototype[op];
    IDBObjectStore.prototype[op] = function (...args) {
      if (watched.has(this.name)) {
        const value = op === 'put' || op === 'add' ? args[0] : null;
        s.writes.push({ t: performance.now(), kind: this.name, op, key: keyOf(value ?? args[0]), level: value?.level ?? null });
      }
      return original.apply(this, args);
    };
  }
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (this === window.localStorage && this.getItem(key) !== String(value)) s.writes.push({ t: performance.now(), kind: 'setting', op: 'set', key, value: String(value).slice(0, 60) });
    return setItem.call(this, key, value);
  };
  const removeItem = Storage.prototype.removeItem;
  Storage.prototype.removeItem = function (key) {
    if (this === window.localStorage && this.getItem(key) !== null) s.writes.push({ t: performance.now(), kind: 'setting', op: 'remove', key });
    return removeItem.call(this, key);
  };
  const inBook = (node) => {
    for (let n = node; n; n = n.parentNode ?? n.host) if (n.classList?.contains('epub-scroller')) return true;
    return false;
  };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        s.shifts.push({ t: e.startTime, value: e.value, recent: e.hadRecentInput, inBook: (e.sources ?? []).some((src) => inBook(src.node)) });
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) s.events.push({ t: e.startTime, name: e.name, duration: e.duration });
    }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  } catch {}
  // The first change to the page after a press: a node or attribute changed, then the frame that shows it.
  const note = () => {
    if (s.pressAt === null) return;
    const at = s.pressAt;
    s.pressAt = null;
    // The frame that draws the change starts with this callback and paints before any other task runs; a timer
    // set here would wait behind whatever work the press started after that frame (a chapter being laid out).
    requestAnimationFrame(() => s.changes.push({ press: at, shown: performance.now() }));
  };
  const press = (event) => {
    if (event.isTrusted) s.pressAt = performance.now();
  };
  addEventListener('pointerup', press, true);
  addEventListener('keydown', press, true);
  const seen = new WeakSet();
  const lookForMessages = () => {
    for (const el of document.querySelectorAll(${JSON.stringify(MESSAGE_SELECTOR)})) {
      if (seen.has(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      seen.add(el);
      s.messages.push({ t: performance.now(), text: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 90), cls: String(el.className).split(' ')[0] });
    }
  };
  const observer = new MutationObserver(() => {
    note();
    lookForMessages();
  });
  const watch = (root) => observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
  const start = () => {
    watch(document.documentElement);
    // The book's words live in a shadow root: watch it once it is there.
    const roots = new WeakSet();
    setInterval(() => {
      const root = document.querySelector('.epub-scroller > div')?.shadowRoot;
      if (root && !roots.has(root)) {
        roots.add(root);
        watch(root);
      }
      lookForMessages();
    }, 250);
  };
  if (document.documentElement) start();
  else addEventListener('DOMContentLoaded', start);
})();`;

/** Put the watch in before the app's own scripts, for this page and every reload. */
export async function installSurpriseWatch(page) {
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
}

/**
 * Where an element is now. A target is { word, nth } (a word of the book), { name, within, partial } (a button by its
 * accessible name), or { selector, root: 'book' } (the first visible match, in the book's shadow root with root 'book').
 */
const LOCATE = `(target) => {
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  if (target.word !== undefined) {
    const all = window.__e2e.words(target.word === '*' ? undefined : target.word);
    if (target.word === '*') return all.filter((w) => window.__e2e.inView(w))[target.nth ?? 0] ?? null;
    return all[target.nth ?? 0] ?? null;
  }
  if (target.name !== undefined) return window.__e2e.button(target.name, target.within === 'book' ? window.__e2e.root() : target.within ?? document, target.partial ?? false);
  const root = target.root === 'book' ? window.__e2e.root() : document;
  return [...(root?.querySelectorAll(target.selector) ?? [])].filter(visible)[target.nth ?? 0] ?? null;
}`;

/** The reading place: the first word wholly on screen, as its place among the chapter's words and what follows it. */
const PLACE = `() => {
  const scroller = window.__e2e.scroller();
  if (!scroller) return null;
  const words = window.__e2e.words();
  const box = scroller.getBoundingClientRect();
  const vertical = getComputedStyle(window.__e2e.content() ?? scroller).writingMode.startsWith('vertical');
  const index = words.findIndex((w) => {
    const r = w.getBoundingClientRect();
    return vertical ? r.right <= box.right + 1 && r.left >= box.left : r.top >= box.top - 1 && r.bottom <= box.bottom;
  });
  if (index < 0) return null;
  const word = words[index];
  const r = word.getBoundingClientRect();
  const line = parseFloat(getComputedStyle(word).lineHeight) || r.height * 1.5;
  return {
    index,
    print: words.slice(index, index + 6).map((w) => w.textContent).join(' '),
    offset: vertical ? box.right - r.right : r.top - box.top,
    line,
    chapter: document.querySelector('#footline .footline-place')?.textContent.replace(/\\s+/g, ' ').trim().slice(0, 60) ?? '',
  };
}`;

/** Lines between two places; null when the place could not be found again at all (counted as lost). */
const LINES_BETWEEN = `(before) => {
  const words = window.__e2e.words();
  const scroller = window.__e2e.scroller();
  if (!scroller || !before) return null;
  const box = scroller.getBoundingClientRect();
  const vertical = getComputedStyle(window.__e2e.content() ?? scroller).writingMode.startsWith('vertical');
  const printAt = (i) => words.slice(i, i + 6).map((w) => w.textContent).join(' ');
  let index = printAt(before.index) === before.print ? before.index : words.findIndex((_, i) => printAt(i) === before.print);
  if (index < 0) return { found: false };
  const r = words[index].getBoundingClientRect();
  const offset = vertical ? box.right - r.right : r.top - box.top;
  const line = parseFloat(getComputedStyle(words[index]).lineHeight) || r.height * 1.5;
  return { found: true, lines: Math.round(Math.abs(offset - before.offset) / line), px: Math.round(offset - before.offset) };
}`;

/** A visible way back: a Close, Back, Done or Menu button, or the bottom bar. */
const WAY_BACK = `() => {
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && cs.visibility !== 'hidden' && cs.opacity !== '0';
  };
  const named = [...document.querySelectorAll('button, [role="button"], a')].filter(visible).map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim());
  if (named.some((n) => /^(close|back|done|menu|‹|×|not now|dismiss|cancel|home)/i.test(n))) return { ok: true };
  return { ok: false, buttons: named.slice(0, 8) };
}`;

/** One task's results, and the whole run's. */
export class Surprise {
  constructor(page, size) {
    this.page = page;
    this.size = size;
    this.tasks = [];
    this.task = null;
  }

  /** Start a task: everything recorded from here belongs to it. */
  async begin(name, { allow = [] } = {}) {
    const t = await this.page.evaluate(() => performance.now());
    await this.page.evaluate(() => {
      window.__surprise.pressAt = null;
    });
    this.task = { name, size: this.size, allow, started: t, moved: [], placeLost: [], pause: [], jump: [], unasked: [], messages: [], covering: [], deadEnd: [], notes: [], error: null };
    this.tasks.push(this.task);
  }

  /** Where a target is, or null. */
  async locate(target) {
    return this.page.evaluate(
      `(${LOCATE})(${JSON.stringify(target)}) ? (() => { const r = (${LOCATE})(${JSON.stringify(target)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, top: r.top, w: r.width, h: r.height }; })() : null`,
    );
  }

  /** Whether a message covers the point about to be pressed. */
  async coveredAt(x, y) {
    return this.page.evaluate(
      (px, py, sel) => {
        const hit = document.elementFromPoint(px, py);
        const message = hit?.closest(sel);
        return message ? (message.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) : null;
      },
      x,
      y,
      MESSAGE_SELECTOR,
    );
  }

  /**
   * Press a target (tap on a phone, click on a laptop, or `how`: 'long', 'right'), then check it stayed under the
   * finger: right after things settle, and again `lateMs` later (a line that comes and goes). Returns the rect after.
   */
  async press(target, { label = describe(target), how = 'tap', lateMs = 1200, settleMs = 350, expectGone = false, movesBecause = null } = {}) {
    const before = await this.locate(target);
    if (!before) throw new Error(`nothing to press for ${label}`);
    const covering = await this.coveredAt(before.x, before.y);
    if (covering) this.task.covering.push(`${label}: covered by "${covering}"`);
    await this.page.evaluate(`(() => { document.querySelectorAll('[data-surprise]').forEach((e) => e.removeAttribute('data-surprise')); window.__e2e.root()?.querySelectorAll('[data-surprise]').forEach((e) => e.removeAttribute('data-surprise')); (${LOCATE})(${JSON.stringify(target)})?.setAttribute('data-surprise', ''); })()`);
    this.lastPress = await this.now();
    if (how === 'long') await this.page.longPress(before.x, before.y);
    else if (how === 'right') await this.page.rightClick(before.x, before.y);
    else await this.page.click(before.x, before.y);
    await this.page.settled({ atLeast: settleMs });
    await this.recordPause(label);
    if (expectGone) return null;
    // A sheet's grabber rises with the sheet it pulls up, as on iOS: listed, not counted.
    if (movesBecause) {
      this.task.notes.push(`${label} moves on purpose: ${movesBecause}`);
      return this.findMarked();
    }
    const soon = await this.findMarked();
    if (soon) this.checkMoved(label, before, soon, 'right after the press');
    if (lateMs && soon) {
      await sleep(lateMs);
      const late = await this.findMarked();
      if (late) this.checkMoved(label, soon, late, 'a moment later');
    }
    return soon;
  }

  /** Press a key, and time its first change. */
  async key(name, { label = `key ${name}`, settleMs = 300, shift = false } = {}) {
    this.lastPress = await this.now();
    await this.page.key(name, { shift });
    await this.page.settled({ atLeast: settleMs });
    await this.recordPause(label);
  }

  /** The pressed element (marked), wherever it is now; null when gone or off screen. */
  async findMarked() {
    return this.page.evaluate(() => {
      const el = document.querySelector('[data-surprise]') ?? window.__e2e.root()?.querySelector('[data-surprise]');
      if (!el || !el.isConnected) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return null;
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, top: r.top, w: r.width, h: r.height };
    });
  }

  checkMoved(label, a, b, when) {
    const dx = Math.round(b.left - a.left);
    const dy = Math.round(b.top - a.top);
    const distance = Math.hypot(dx, dy);
    // A control may grow or shrink in place; what counts is whether the finger's spot is still on it.
    const stillUnder = a.x >= b.left && a.x <= b.left + b.w && a.y >= b.top && a.y <= b.top + b.h;
    if (distance > 1) this.task.moved.push({ label, dx, dy, when, stillUnder });
  }

  /** The page's clock, read just before a press, so only that press's own events are timed. */
  now() {
    return this.page.evaluate(() => performance.now());
  }

  /** The time from this press to the first change shown, and its slowest event's time to the next frame. */
  async recordPause(label) {
    const seen = await this.page.evaluate((since) => {
      const s = window.__surprise;
      const change = s.changes.filter((c) => c.press >= since).at(-1);
      const events = s.events.filter((e) => e.t >= since);
      const slowest = events.reduce((a, e) => (e.duration > (a?.duration ?? -1) ? e : a), null);
      return { change: change ? Math.round(change.shown - change.press) : null, slowest: slowest?.duration ?? 0, slowestEvent: slowest?.name ?? null };
    }, this.lastPress ?? this.task.started);
    const ms = Math.max(seen.change ?? 0, seen.slowest);
    this.task.pause.push({ label, ms, firstChange: seen.change, eventToFrame: seen.slowest, slowestEvent: seen.slowestEvent });
  }

  /** The reading place now. */
  place() {
    return this.page.evaluate(`(${PLACE})()`);
  }

  /** Compare the place with one taken before an event. */
  async placeSince(before, event) {
    if (!before) {
      this.task.notes.push(`${event}: no reading place to compare`);
      return;
    }
    const now = await this.page.evaluate(`(${LINES_BETWEEN})(${JSON.stringify(before)})`);
    if (!now || !now.found) this.task.placeLost.push({ event, lines: null, note: `the first line before ("${before.print}") is not on the page any more` });
    else if (now.lines > 0) this.task.placeLost.push({ event, lines: now.lines, px: now.px });
  }

  /** Wait with no touch, and count what moved in the reading area meanwhile. */
  async idle(ms, label = `waiting ${ms / 1000} s`) {
    const since = await this.page.evaluate(() => performance.now());
    const before = await this.place();
    await sleep(ms);
    const shifts = await this.page.evaluate((t) => window.__surprise.shifts.filter((e) => e.t >= t && !e.recent && e.inBook).reduce((sum, e) => sum + e.value, 0), since);
    if (shifts > 0.001) this.task.jump.push({ label, layoutShift: Math.round(shifts * 1000) / 1000 });
    if (before) {
      const now = await this.page.evaluate(`(${LINES_BETWEEN})(${JSON.stringify(before)})`);
      if (now?.found && Math.abs(now.px) > 1) this.task.jump.push({ label, px: now.px });
    }
  }

  /** Whether the screen shows a way back; counted as a dead end when not. */
  async wayBack(where) {
    const seen = await this.page.evaluate(`(${WAY_BACK})()`);
    if (!seen.ok) this.task.deadEnd.push({ where, buttons: seen.buttons });
  }

  /** A wait that should end: counted as a dead end when the app is still busy after `ms`. */
  async waitEnds(where, ms = 10_000) {
    const ended = await this.page
      .waitFor(() => !window.__e2e.busy() && !document.querySelector('.hl-wait-words, .hl-ph-line'), { timeout: ms })
      .then(() => true)
      .catch(() => false);
    if (!ended) this.task.deadEnd.push({ where, wait: `still waiting after ${ms / 1000} s` });
  }

  /** Close the task: what was written and which messages came up while it ran. */
  async end() {
    const seen = await this.page.evaluate((since) => {
      const s = window.__surprise;
      return { writes: s.writes.filter((w) => w.t >= since), messages: s.messages.filter((m) => m.t >= since) };
    }, this.task.started);
    // A level moved from a printed form to its dictionary form at the same level (a put and a delete written
    // together, vocabulary.ts consolidate): the reader sees no change. Listed, not counted.
    const paired = new Set();
    for (const put of seen.writes.filter((w) => w.kind === 'words' && w.op === 'put')) {
      const gone = seen.writes.find((w) => w.kind === 'words' && w.op === 'delete' && !paired.has(w) && Math.abs(w.t - put.t) < 50);
      if (gone) {
        paired.add(put).add(gone);
        this.task.notes.push(`stored under its dictionary form: ${gone.key} -> ${put.key} (same level, nothing shown changes)`);
      }
    }
    for (const w of seen.writes) {
      if (paired.has(w)) continue;
      if (w.kind === 'setting' && BACKGROUND_KEYS.test(w.key)) continue;
      const allowed = this.task.allow.includes(w.kind) || (w.kind === 'setting' && this.task.allow.some((a) => a instanceof RegExp && a.test(w.key)));
      if (!allowed) this.task.unasked.push(w.kind === 'setting' ? `setting ${w.key} = ${w.value ?? '(removed)'}` : `${w.kind} ${w.op} ${w.key}${w.level != null ? ` (level ${w.level})` : ''}`);
    }
    // One message drawn twice in a row (a re-render) is one message.
    this.task.messages = seen.messages.filter((m, i, all) => i === 0 || all[i - 1].text !== m.text || m.t - all[i - 1].t > 1000).map((m) => m.text || m.cls);
    this.task.allow = this.task.allow.map(String);
    this.lastPress = null;
    const done = this.task;
    this.task = null;
    return done;
  }

  /** Run one task, keeping going after a failure (it is recorded on the task). */
  async run(name, options, body, reset) {
    await this.begin(name, options);
    try {
      await body(this);
    } catch (error) {
      this.task.error = String(error.message ?? error).split('\n')[0].slice(0, 200);
    }
    const task = await this.end();
    if (reset) await reset().catch(() => {});
    return task;
  }
}

/** The counts of one task, as the report gives them. */
export function counts(task) {
  return {
    moved: task.moved.length,
    movedPx: task.moved.reduce((m, x) => Math.max(m, Math.round(Math.hypot(x.dx, x.dy))), 0),
    placeLost: task.placeLost.reduce((m, x) => Math.max(m, x.lines ?? 999), 0),
    pauseMs: task.pause.reduce((m, x) => Math.max(m, x.ms), 0),
    jump: task.jump.length,
    unasked: task.unasked.length,
    messages: task.messages.length,
    covering: task.covering.length,
    deadEnd: task.deadEnd.length,
  };
}

/** Targets: the same as `counts`, as pass or fail. */
export const TARGETS = { movedPx: 1, placeLost: 0, pauseMs: 100, jump: 0, unasked: 0, covering: 0, deadEnd: 0 };

export function describe(target) {
  if (target.word !== undefined) return target.word === '*' ? `word on screen #${target.nth ?? 0}` : `word "${target.word}"`;
  if (target.name !== undefined) return target.name;
  return target.selector;
}
