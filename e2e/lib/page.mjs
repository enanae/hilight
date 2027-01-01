/**
 * One browser tab, driven over the DevTools protocol, with the helpers the
 * tests use. Input goes through Input.dispatchMouseEvent / dispatchTouchEvent,
 * so the browser hit-tests, fires pointer and click events and runs its own
 * gesture handling as it does for a person.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { answerRequest, fulfill, JSON_HEADERS, UNREACHABLE } from './network.mjs';

/** How long a reader's next press comes after the last at the soonest, in tests: past the app's press guard (400 ms, src/app/press-guard.ts). */
const READER_MOMENT_MS = 410;
/** How long Chrome may take to answer a touch, and from when a slow answer is written down, ms. */
const TOUCH_ANSWER_MS = 20_000;
const SLOW_TOUCH_MS = 3000;

/** How long a tap or click stays down, ms. */
const TAP_MS = 30;

/** How long a finger is held still for the app to take it as a hold and not a tap. */
const HOLD_MS = 700;

/**
 * How long past its own limit a wait still gives the page to answer: a page busy for some seconds answers late, and one
 * that never answers (a database that does not open, say) must not hold the test until its whole time is used up.
 */
const LATE_ANSWER_MS = 30_000;

/** The time between two moves of a finger or the mouse: one frame. */
const FRAME_MS = 16;

/** Helpers installed in every document of the tab, as window.__e2e. Kept small: tests do their own reading. */
/** The binding through which the page reports what the Content Security Policy refused. */
const CSP_BINDING = '__e2eCspViolation';
const CSP_LISTENER = `document.addEventListener('securitypolicyviolation', (e) => {
  window.${CSP_BINDING}(e.effectiveDirective + ' ' + (e.blockedURI || '(inline)') + ' at ' + (e.sourceFile || '') + ':' + e.lineNumber + ':' + e.columnNumber);
});`;

export const PAGE_HELPERS = `(() => {
  const h = {
    host: () => document.querySelector('.epub-scroller > div'),
    root: () => h.host()?.shadowRoot ?? null,
    content: () => h.root()?.querySelector('.book-content') ?? null,
    scroller: () => document.querySelector('.epub-scroller'),
    /** Word spans (first pieces), optionally only those whose text is exactly text. */
    words: (text) => {
      const all = [...(h.root()?.querySelectorAll('.hl-word:not([data-cont])') ?? [])];
      return text === undefined ? all : all.filter((s) => s.textContent === text);
    },
    rect: (el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    /** Whether the element's box is inside the scroller's box (wholly, or partly with partly = true). */
    inView: (el, partly = false) => {
      const b = h.scroller().getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return false;
      return partly
        ? r.bottom > b.top && r.top < b.bottom && r.right > b.left && r.left < b.right
        : r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && r.left >= b.left - 1 && r.right <= b.right + 1;
    },
    /**
     * Bring a word in a far paragraph of a long chapter into the layout (src/reader/far-text.ts leaves those out, and
     * a word there has no box): scrolled towards, as a reader would, its paragraph comes back as it comes near. Use it
     * before measuring or scrolling to a word that may be far from the screen.
     */
    reach: async (span) => {
      const standIn = () => {
        for (let at = span.closest('[data-hl-far]'); at; at = at.previousElementSibling ?? at.parentElement?.closest('[data-hl-far]') ?? null) {
          if (at.hasAttribute('data-hl-far-space')) return at;
        }
        return null;
      };
      for (let i = 0; i < 60 && span.getClientRects().length === 0; i++) {
        const space = standIn();
        if (!space) break;
        space.scrollIntoView({ block: 'start' });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
    },
    firstVisible: () => h.words().find((s) => h.inView(s, true)) ?? null,
    /** The words of the part on screen at each level, as the footline's bar carries them: unknown, learning, known. */
    counts: () => {
      const counts = JSON.parse(document.querySelector('#footline .footline-counts')?.dataset.hlCounts ?? '{}');
      // The counts of the default levels: unknown (id 0), learning (1), known (2).
      return { unknown: counts[0] ?? 0, learning: counts[1] ?? 0, known: counts[2] ?? 0 };
    },
    levelsOf: (word) => h.words().filter((s) => s.dataset.word === word).map((s) => s.dataset.level),
    visible: (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    },
    /** The text a screen reader takes as an element's name: its text without the parts hidden from it (a key chip). */
    text: (el) => {
      const copy = el.cloneNode(true);
      for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
      return copy.textContent ?? '';
    },
    /** Whether the reader sees this line of the book, or it is further down: a line that the top bar cuts is hidden (pale-lines.ts). */
    isUncut: (el) => {
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.top >= h.scroller().getBoundingClientRect().top - 1;
    },
    /** A visible button or menu row whose accessible name (aria-label, else text) is name, or contains it with partial = true. */
    button: (name, within = document, partial = false) => {
      const scope = typeof within === 'string' ? document.querySelector(within) : within;
      const labelledBy = (b) => b.getAttribute('aria-labelledby')?.split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
      const label = (b) => (b.getAttribute('aria-label') ?? labelledBy(b) ?? h.text(b)).replace(/\\s+/g, ' ').trim();
      const buttons = [...(scope?.querySelectorAll('button, [role="button"], input[type="checkbox"], [role^="menuitem"]') ?? [])].filter(h.visible);
      return buttons.find((b) => label(b) === name) ?? (partial ? buttons.find((b) => label(b).includes(name)) : null) ?? null;
    },
    popup: () => document.querySelector('.hl-popup[role="dialog"]:not(.leaving)'),
    /** The word of the text whose panel is open. */
    openWord: () => h.root()?.querySelector('.hl-word.hl-pressed') ?? null,
    /** A dialog's accessible name as a screen reader gets it: the text of the elements its aria-labelledby names, else its aria-label. */
    labelOf: (el) => {
      if (!el) return null;
      const ids = el.getAttribute('aria-labelledby');
      if (!ids) return el.getAttribute('aria-label');
      return ids.split(/\\s+/).map((id) => document.getElementById(id)).map((named) => named?.getAttribute('aria-label') ?? named?.textContent ?? '').join(' ').replace(/\\s+/g, ' ').trim();
    },
    /** The popup's name ("Definition of casa", "Phrase: el gato"), or null with no popup. */
    popupLabel: () => h.labelOf(document.querySelector('.hl-popup[role="dialog"]')),
    /** A section or a book is loading, or the shown section's words are still being marked. */
    busy: () => document.querySelector('[data-hl-busy]') !== null,
    /** The reading diary's sittings as stored (IndexedDB since R22), oldest first; [] before any is stored. */
    diary: async () => {
      const known = await indexedDB.databases?.();
      if (known && !known.some((d) => d.name === 'hilight-diary')) return [];
      return new Promise((resolve) => {
        const open = indexedDB.open('hilight-diary');
        open.onerror = () => resolve([]);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('sittings')) {
            db.close();
            return resolve([]);
          }
          const get = db.transaction('sittings').objectStore('sittings').getAll();
          get.onsuccess = () => {
            db.close();
            resolve(get.result.sort((a, b) => a.start - b.start));
          };
          get.onerror = () => resolve([]);
        };
      });
    },
    /** The practice records' database (src/practice/db.ts), made when the app has not made it yet. */
    practiceDatabase: () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-practice', 1);
        open.onupgradeneeded = () => ['words', 'phrases'].forEach((store) => open.result.createObjectStore(store, { keyPath: ['language', 'word'] }));
        open.onerror = () => reject(open.error);
        open.onsuccess = () => resolve(open.result);
      }),
    /** Practice records given as stored, by language and word ({ es: { casa: { box: 1, due: 0 } } }), as if another tab had just stored them; store: 'words' or 'phrases'. */
    givePractice: async (records, store = 'words') => {
      const rows = Object.entries(records).flatMap(([language, words]) => Object.entries(words).map(([word, record]) => ({ language, word, record })));
      const db = await h.practiceDatabase();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite');
        for (const row of rows) tx.objectStore(store).put(row);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      const tab = new BroadcastChannel('hilight-practice');
      tab.postMessage(rows.map((row) => ({ store, ...row })));
      // The app hears it in a task of its own.
      await new Promise((resolve) => setTimeout(resolve, 50));
      tab.close();
    },
    /** The practice records as stored, by language and word. */
    practiceRecords: async (store = 'words') => {
      const db = await h.practiceDatabase();
      const rows = await new Promise((resolve) => {
        const get = db.transaction(store).objectStore(store).getAll();
        get.onsuccess = () => resolve(get.result);
        get.onerror = () => resolve([]);
      });
      db.close();
      const all = {};
      for (const { language, word, record } of rows) (all[language] ??= {})[word] = record;
      return all;
    },
  };
  Object.defineProperty(window, '__e2e', { value: h, configurable: true });
})();`;

const KEYS = {
  Tab: { code: 'Tab', keyCode: 9 },
  Enter: { code: 'Enter', keyCode: 13, text: '\r' },
  Escape: { code: 'Escape', keyCode: 27 },
  ' ': { code: 'Space', keyCode: 32, text: ' ' },
  Space: { key: ' ', code: 'Space', keyCode: 32, text: ' ' },
  ArrowLeft: { code: 'ArrowLeft', keyCode: 37 },
  ArrowUp: { code: 'ArrowUp', keyCode: 38 },
  ArrowRight: { code: 'ArrowRight', keyCode: 39 },
  ArrowDown: { code: 'ArrowDown', keyCode: 40 },
  Home: { code: 'Home', keyCode: 36 },
  End: { code: 'End', keyCode: 35 },
  Backspace: { code: 'Backspace', keyCode: 8 },
  PageUp: { code: 'PageUp', keyCode: 33 },
  PageDown: { code: 'PageDown', keyCode: 34 },
};

function keyInfo(name) {
  if (KEYS[name]) return { key: KEYS[name].key ?? name, ...KEYS[name] };
  if (name.length === 1) {
    const upper = name.toUpperCase();
    const isLetter = /[A-Z]/.test(upper);
    const isDigit = /[0-9]/.test(name);
    return {
      key: name,
      code: isLetter ? `Key${upper}` : isDigit ? `Digit${name}` : '',
      keyCode: isLetter || isDigit ? upper.charCodeAt(0) : 0,
      text: name,
    };
  }
  throw new Error(`key(): unknown key ${name}`);
}

/** What the desk's button and the page were like, for a press on Menu that opened nothing (openDesk). */
const deskPressState = () => {
  const button = document.querySelector('#btn-desk');
  const box = button?.getBoundingClientRect();
  const hit = box ? document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) : null;
  return {
    desk: document.querySelector('#desk') !== null,
    label: button?.getAttribute('aria-label') ?? null,
    bar: document.querySelector('#footline')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) ?? null,
    hit: hit ? `${hit.tagName}#${hit.id}.${String(hit.className).slice(0, 40)}` : null,
    top: Math.round(window.__e2e?.scroller()?.scrollTop ?? -1),
    busy: window.__e2e?.busy?.() ?? null,
    modal: document.querySelector('.modal')?.id ?? null,
    card: document.querySelector('.what-changed')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 200) ?? null,
    focus: document.activeElement ? `${document.activeElement.tagName}#${document.activeElement.id}` : null,
  };
};

class NoAnswer extends Error {}

/** The page's answer, or a NoAnswer rejection once `ms` have passed without one. */
function answerWithin(ms, answer) {
  let timer;
  const tooLate = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new NoAnswer()), ms);
  });
  return Promise.race([answer, tooLate]).finally(() => clearTimeout(timer));
}

export class Page {
  /**
   * @param {import('./cdp.mjs').Connection} connection
   * @param {{ targetId: string, sessionId: string, mobile: boolean, width: number, height: number, origin: string, fixtures: object,
   *   live?: { fonts?: boolean, wiktionary?: boolean }, motion?: boolean }} options  `live`: hosts let through to the network (see
   *   network.mjs); none in the tests. `motion`: the page moves as on a phone with motion on; otherwise it starts with reduced motion.
   */
  constructor(connection, { targetId, sessionId, browserContextId = undefined, mobile, width, height, origin, fixtures, live = {}, formTables = 'none', motion = false }) {
    this.connection = connection;
    this.targetId = targetId;
    this.browserContextId = browserContextId;
    this.session = connection.session(sessionId);
    this.mobile = mobile;
    this.width = width;
    this.height = height;
    this.origin = origin;
    this.fixtures = fixtures;
    this.live = live;
    this.motion = motion;
    /** Which tables of word forms the app gets: 'none', 'small' or 'real' (see network.mjs). */
    this.formTables = formTables;
    /** Requests let through to the network because of `live`. */
    this.liveRequests = [];
    /** Console errors, uncaught exceptions and error log entries, in order. */
    this.errors = [];
    /** External requests that no canned answer covered; they were failed. */
    this.unexpectedRequests = [];
    /** What the Content Security Policy refused, as 'directive blocked-address' (see csp-plugin.ts); any of it fails the test. */
    this.cspViolations = [];
    /** Every intercepted request URL, for debugging. */
    this.requests = [];
    /** Answers a test gave for paths of the app's own site, by path (see answerWith). */
    this.answers = new Map();
    /** Requests held back until a test lets them go (see holdRequests). */
    this.holds = [];
    /** A tool's own answerer for outside requests (see answerOutside), or null. */
    this.outsideAnswerer = null;
  }

  /**
   * Answer requests to other sites with `answerer(request)`, which returns [status, body string], UNREACHABLE to fail
   * the request as a blocked address, or null to leave the request to the usual answers. For tools that replay recorded
   * dictionary answers (tools/first-page-check/).
   */
  answerOutside(answerer) {
    this.outsideAnswerer = answerer;
  }

  /**
   * Hold back the requests whose URL contains `part` (an analyser's download, say) until
   * the returned function is called, to test what happens while they are on their way.
   */
  /** Answer requests for `path` on the app's own site with `body` (JSON), in place of the built file. */
  answerWith(path, body) {
    this.answers.set(path, body);
  }

  holdRequests(part) {
    const hold = { part, waiting: [] };
    this.holds.push(hold);
    return () => {
      this.holds = this.holds.filter((other) => other !== hold);
      for (const go of hold.waiting) go();
    };
  }

  /** Set up emulation, interception and logging. Called by the runner. */
  async init() {
    const { session } = this;
    session.on('Runtime.consoleAPICalled', (event) => {
      if (event.type !== 'error' && event.type !== 'assert') return;
      const text = event.args.map((arg) => arg.value ?? arg.description ?? arg.type).join(' ');
      this.errors.push(`console.${event.type}: ${text}`);
    });
    session.on('Runtime.exceptionThrown', ({ exceptionDetails: d }) => {
      this.errors.push(`uncaught: ${d.exception?.description ?? d.text} (${d.url ?? ''}:${d.lineNumber})`);
    });
    session.on('Log.entryAdded', ({ entry }) => {
      // Without form tables (formTables 'none', the default) the harness itself answers them 404: not the app's error
      // (edge-files:twoFilesChosenAtOnce caught the browser's line for it when the tables were asked for early).
      const noTables = this.formTables === 'none' && /\/forms\/[^/]+$/.test(entry.url ?? '') && /\b404\b/.test(entry.text);
      if (entry.level === 'error' && !noTables) this.errors.push(`log: ${entry.text} ${entry.url ?? ''}`.trim());
    });
    session.on('Runtime.bindingCalled', ({ name, payload }) => {
      if (name === CSP_BINDING) this.cspViolations.push(payload);
    });
    session.on('Fetch.requestPaused', async (event) => {
      this.requests.push(event.request.url);
      const hold = this.holds.find((h) => event.request.url.includes(h.part));
      if (hold) await new Promise((go) => hold.waiting.push(go));
      if (this.outsideAnswerer && !event.request.url.startsWith(this.origin)) {
        const answer = await this.outsideAnswerer(event.request);
        if (answer === UNREACHABLE) {
          session.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
          return;
        }
        if (answer) {
          const [status, body] = answer;
          fulfill(session, event.requestId, status, body, status === 204 ? [...JSON_HEADERS, { name: 'Access-Control-Allow-Headers', value: '*' }] : JSON_HEADERS).catch(() => {});
          return;
        }
      }
      const given = this.answers.get(new URL(event.request.url).pathname);
      if (given !== undefined) {
        fulfill(session, event.requestId, 200, given).catch(() => {});
        return;
      }
      answerRequest(session, event, {
        origin: this.origin,
        fixtures: this.fixtures,
        unexpected: this.unexpectedRequests,
        live: this.live,
        liveLog: this.liveRequests,
        formTables: this.formTables,
      }).catch((error) => {
        // The tab may have closed meanwhile, or the page dropped the request (a reload, an aborted fetch) before it was answered.
        if (!/closed|Invalid InterceptionId/.test(String(error))) this.errors.push(`interception: ${error.message}`);
      });
    });
    await Promise.all([
      session.send('Page.enable'),
      session.send('Runtime.enable'),
      session.send('Log.enable'),
      session.send('Network.enable'),
      session.send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] }),
      session.send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_HELPERS }),
      session.send('Runtime.addBinding', { name: CSP_BINDING }),
      session.send('Page.addScriptToEvaluateOnNewDocument', { source: CSP_LISTENER }),
      session.send('Emulation.setDeviceMetricsOverride', {
        width: this.width,
        height: this.height,
        deviceScaleFactor: this.mobile ? 2 : 1,
        mobile: this.mobile,
      }),
      // The tab behaves as focused, as the one a person is using does (focus events, :focus-visible, key input).
      session.send('Emulation.setFocusEmulationEnabled', { enabled: true }),
      session.send('Emulation.setTouchEmulationEnabled', { enabled: this.mobile, maxTouchPoints: this.mobile ? 5 : 1 }),
      // Paging and review scroll instantly, so a test reads positions once the scroll is done; motion-on.e2e.mjs asks for motion.
      this.setReducedMotion(!this.motion),
    ]);
  }

  /** Reduced motion, as the tests start with, or motion as most phones have it (prefers-reduced-motion). */
  setReducedMotion(reduced) {
    return this.session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  }

  // ─── Navigation and evaluation ─────────────────────────────────────

  /** Load a URL and wait for its load event. */
  async goto(url, { timeout = 15_000 } = {}) {
    await this.#untilLoaded(timeout, async () => {
      const result = await this.session.send('Page.navigate', { url });
      if (result.errorText) throw new Error(`goto ${url}: ${result.errorText}`);
    });
  }

  async reload({ timeout = 15_000 } = {}) {
    await this.#untilLoaded(timeout, () => this.session.send('Page.reload', { ignoreCache: false }));
  }

  /**
   * Start a navigation and wait for its load event. Both are waited for together: a page that never answers the
   * navigation, as after a crash, would otherwise leave the load event's timeout to nobody, which ends the whole run.
   */
  async #untilLoaded(timeout, navigate) {
    await Promise.all([this.session.once('Page.loadEventFired', { timeout }), navigate()]);
  }

  /**
   * Run code in the page and return its (JSON) value; promises are awaited.
   * A function is called with the extra arguments, which must be JSON.
   */
  async evaluate(fnOrString, ...args) {
    const expression =
      typeof fnOrString === 'function' ? `(${fnOrString})(...${JSON.stringify(args)})` : String(fnOrString);
    const { result, exceptionDetails } = await this.session.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw new Error(`evaluate failed: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    }
    return result.value;
  }

  /** Poll fnOrString in the page until it returns a truthy value, which is returned. */
  async waitFor(fnOrString, { timeout = 5000, interval = 50, message = '' } = {}, ...args) {
    const deadline = Date.now() + timeout;
    const what = message || (typeof fnOrString === 'function' ? fnOrString.toString().slice(0, 160) : fnOrString);
    let last;
    for (;;) {
      try {
        last = await answerWithin(deadline + LATE_ANSWER_MS - Date.now(), this.evaluate(fnOrString, ...args));
        if (last) return last;
      } catch (error) {
        if (error instanceof NoAnswer) throw new Error(`waitFor: the page did not answer within ${timeout + LATE_ANSWER_MS} ms: ${what}`);
        // The document may be between two loads.
        last = error.message;
      }
      if (Date.now() > deadline) {
        throw new Error(`waitFor timed out after ${timeout} ms: ${what} (last value: ${JSON.stringify(last)})`);
      }
      await sleep(interval);
    }
  }

  // ─── Input ─────────────────────────────────────────────────────────

  async mouse(type, x, y, extra = {}) {
    await this.session.send('Input.dispatchMouseEvent', { type, x, y, ...extra });
  }

  async touch(type, points) {
    // Without focus emulation (see init), Chrome stopped acknowledging touch events after a key event: fail clearly if
    // that comes back. On GitHub's busy machines an answer has taken more than 5 s, twice in one run (25 Dec 2026).
    let timer;
    const stuck = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Chrome did not acknowledge ${type} within ${TOUCH_ANSWER_MS / 1000} s (is the tab's focus emulation on?)`)), TOUCH_ANSWER_MS);
    });
    const sent = Date.now();
    try {
      await Promise.race([this.session.send('Input.dispatchTouchEvent', { type, touchPoints: points }), stuck]);
    } finally {
      clearTimeout(timer);
    }
    const took = Date.now() - sent;
    if (took > SLOW_TOUCH_MS) console.log(`       ${type} was answered after ${took} ms`);
  }

  /**
   * A click: a finger tap on a phone-size page, a left mouse click otherwise. Clicks come at least a reader's moment
   * apart: for 400 ms after a press the app takes no press on a control that has just appeared under it, which is a
   * double tap (src/app/press-guard.ts). `quick` clicks at once, for a test of that double tap.
   */
  async click(x, y, { pointer = this.mobile ? 'touch' : 'mouse', quick = false } = {}) {
    const wait = quick ? 0 : (this.lastClickAt ?? 0) + READER_MOMENT_MS - Date.now();
    if (wait > 0) await sleep(wait);
    // The finger or button lifts without waiting for the page's answer to the press, as a reader's does. A page busy
    // for half a second answered so late that the tap was a long press, which shows a definition and marks nothing.
    const liftAfterTap = (lift) => sleep(TAP_MS).then(lift);
    if (pointer === 'touch') {
      await Promise.all([this.touch('touchStart', [{ x, y }]), liftAfterTap(() => this.touch('touchEnd', []))]);
    } else {
      await this.mouse('mouseMoved', x, y);
      await Promise.all([
        this.mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 }),
        liftAfterTap(() => this.mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 })),
      ]);
    }
    // Let the click's handlers run.
    await sleep(60);
    // Counted from when the click has surely come, also on a busy machine.
    this.lastClickAt = Date.now();
  }

  /** Hold a finger (phone size) or the left button (desktop) still for ms. */
  async longPress(x, y, { ms = 700, pointer = this.mobile ? 'touch' : 'mouse' } = {}) {
    if (pointer === 'touch') {
      await this.touch('touchStart', [{ x, y }]);
      await sleep(ms);
      await this.touch('touchEnd', []);
    } else {
      await this.mouse('mouseMoved', x, y);
      await this.mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
      await sleep(ms);
      await this.mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 });
    }
    await sleep(60);
  }

  /** A finger put down on `at` and held still past the app's hold time. It stays down. */
  async holdFinger(at) {
    await this.touch('touchStart', [{ x: at.x, y: at.y }]);
    await sleep(HOLD_MS);
  }

  /** The finger that is down, moved through `points`, a frame apart as a real finger's moves come. It stays down. */
  async moveFinger(points) {
    for (const { x, y } of points) {
      await sleep(FRAME_MS);
      await this.touch('touchMove', [{ x, y }]);
    }
  }

  /** A finger put down at the first point, moved through the others and lifted at the last. */
  async dragFinger(points) {
    const [first, ...others] = points;
    await this.touch('touchStart', [{ x: first.x, y: first.y }]);
    await this.moveFinger(others);
    await sleep(FRAME_MS);
    await this.touch('touchEnd', []);
  }

  /** The same with the mouse, its left button down; `shift` holds the Shift key. */
  async dragMouse(points, { shift = false } = {}) {
    const [first, ...others] = points;
    const last = points.at(-1);
    const modifiers = shift ? 8 : 0;
    await this.mouse('mouseMoved', first.x, first.y, { modifiers });
    await this.mouse('mousePressed', first.x, first.y, { button: 'left', buttons: 1, clickCount: 1, modifiers });
    for (const { x, y } of others) {
      await sleep(FRAME_MS);
      await this.mouse('mouseMoved', x, y, { button: 'left', buttons: 1, modifiers });
    }
    await this.mouse('mouseReleased', last.x, last.y, { button: 'left', buttons: 0, clickCount: 1, modifiers });
  }

  /** A drag as the page's reader makes it: a finger on a phone, the mouse on a computer. */
  async drag(points) {
    if (this.mobile) await this.dragFinger(points);
    else await this.dragMouse(points);
  }

  async rightClick(x, y) {
    await this.mouse('mouseMoved', x, y);
    await this.mouse('mousePressed', x, y, { button: 'right', buttons: 2, clickCount: 1 });
    await this.mouse('mouseReleased', x, y, { button: 'right', buttons: 0, clickCount: 1 });
    await sleep(60);
  }

  /** Press and release a key: "Tab", "Enter", "Escape", "ArrowLeft", " " or a single character. */
  async key(name, { shift = false } = {}) {
    const info = keyInfo(name);
    const modifiers = shift ? 8 : 0;
    const common = { key: info.key, code: info.code, windowsVirtualKeyCode: info.keyCode, nativeVirtualKeyCode: info.keyCode, modifiers };
    await this.session.send('Input.dispatchKeyEvent', { type: info.text ? 'keyDown' : 'rawKeyDown', ...common, text: info.text, unmodifiedText: info.text });
    await this.session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
    await sleep(40);
  }

  /** The centre of the first visible button with this accessible name (see PAGE_HELPERS.button), or null. */
  async buttonCenter(name, { within = null, partial = false } = {}) {
    return this.evaluate(
      (n, w, p) => {
        const b = window.__e2e.button(n, w ?? document, p);
        return b ? window.__e2e.rect(b) : null;
      },
      name,
      within,
      partial,
    );
  }

  /** Open the first word on screen the arrows stop at, as Tab from the text does (there is no Word by word button since story R10). */
  async startStepping() {
    await this.evaluate(() => document.querySelector('.epub-scroller')?.focus({ preventScroll: true }));
    await this.key('Tab');
  }

  /** Open the desk from the footline's ⋯, unless it is open (story R3). A word's panel, which lies over the footline, is closed first. */
  async openDesk() {
    if (await this.evaluate(() => window.__e2e.popup() !== null)) {
      await this.key('Escape');
      await this.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
    }
    const before = await this.evaluate(deskPressState);
    if (!before.desk) await this.clickButton('Menu', { within: '#footline' });
    await this.waitFor(() => document.querySelector('#desk'), { message: 'the desk open' }).catch(async (error) => {
      // Now and then the first press after a book opens leaves the desk closed (full runs of 16 Dec 2026), and the page
      // had moved on. Say what the press found, so the next time tells why.
      const after = await this.evaluate(deskPressState);
      throw new Error(`${error.message}\n       before the press: ${JSON.stringify(before)}\n       after: ${JSON.stringify(after)}`);
    });
  }

  /**
   * Press one of the desk's places, as the toolbar's buttons were pressed: Vocabulary, Practice, Contents, Text,
   * Settings or Help. A panel or the Text sheet the place opens closes again with the footline's
   * Close, as its button did; with something else open over the page, that is closed first.
   */
  /**
   * Escape until no dialog place is open: Escape goes one step at a time (story CF8), so a page inside Settings
   * takes two presses, one to its contents and one out.
   */
  async escapeOut({ message = 'the dialog closed' } = {}) {
    for (let i = 0; i < 3; i++) {
      if (await this.evaluate(() => document.querySelector('.modal') === null)) return;
      await this.key('Escape');
      await sleep(150);
    }
    await this.waitFor(() => document.querySelector('.modal') === null, { message });
  }

  /** On Home: take a book off the list of recent books, as the reader does; the list stays open. */
  async removeFromRecentBooks(title) {
    if (!(await this.evaluate(() => document.querySelector('.home-books') !== null))) await this.clickButton('See all books');
    await this.clickButton(`More about ${title}`, { within: '.home-books' });
    await this.clickButton('Remove from Home', { within: '.home-books' });
  }

  async openPlace(name) {
    const shown = { Contents: '#toc-panel.open', Vocabulary: '#vocab-panel.open', Text: '#text-sheet.open' }[name];
    const state = await this.evaluate(
      (sel) => ({
        closes: document.querySelector('#btn-desk')?.getAttribute('aria-label') === 'Close',
        desk: document.querySelector('#desk') !== null,
        same: sel ? document.querySelector(sel) !== null : false,
      }),
      shown ?? null,
    );
    if (state.closes && !state.desk) {
      await this.clickButton('Close', { within: '#footline' });
      if (state.same) return;
    }
    await this.openDesk();
    // In a short window the places scroll between the menu's handle and its Close row: brought into view first.
    await this.evaluate((n) => window.__e2e.button(n, '#desk')?.scrollIntoView({ block: 'nearest' }), name);
    await this.clickButton(name, { within: '#desk' });
  }

  /**
   * Press Next word and wait until the word panel is on another word of the text. The word marked as open in the text
   * tells them apart: the next word can read the same as the one before ("de de").
   */
  async nextWord({ timeout = 60_000 } = {}) {
    await this.evaluate(() => (window.__e2e.wordLeft = window.__e2e.openWord()));
    await this.clickButton('Next word', { partial: true });
    await this.waitFor(() => window.__e2e.openWord() !== window.__e2e.wordLeft, { timeout, interval: 10, message: 'the next word' });
  }

  /**
   * Go to a Contents entry by its name, from the desk, and leave the page clear: on a computer Contents stays open
   * beside the page after a jump (story W4), so it is closed here; on a phone it closes by itself.
   */
  async goToChapter(name, { message = name } = {}) {
    if (!(await this.evaluate(() => document.querySelector('#toc-panel.open') !== null))) await this.openPlace('Contents');
    await this.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
    await this.clickButton(name, { within: '#toc-panel' });
    await this.waitFor(
      (n) =>
        !window.__e2e.busy() &&
        (!document.querySelector('#toc-panel.open') ||
          [...document.querySelectorAll('#toc-panel .toc-link[aria-current="true"] .toc-name, #toc-panel .toc-entry.now .toc-name')].some((e) => e.textContent.trim() === n)),
      // A long book on a slow computer takes longer than the usual wait.
      { message: `${message} shown`, timeout: 15_000 },
      name,
    );
    if (await this.evaluate(() => document.querySelector('#toc-panel.open') !== null)) {
      await this.clickButton('Close', { within: '#footline' });
      await this.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'Contents closed' });
    }
  }

  /** Open the shelf from the book's name and go to the start page with its "Home" tile, keeping the book (DD7, R21 D). */
  async moreBooks() {
    if (!(await this.evaluate(() => document.querySelector('#shelf:not([hidden])') !== null))) {
      // The house comes with the text of the book open at launch (cover.ts).
      await this.waitFor(() => document.querySelector('#btn-shelf')?.checkVisibility({ checkVisibilityCSS: true }), { message: 'the house shown' });
      const name = await this.evaluate(() => window.__e2e.rect(document.querySelector('#btn-shelf')));
      await this.click(name.x, name.y);
    }
    await this.waitFor(() => document.querySelector('#shelf:not([hidden])'), { message: 'the shelf open' });
    await this.clickButton('Home', { within: '#shelf' });
  }

  /**
   * Where the button stays once it has stopped moving and nothing lies over it, as a reader waits for it; after 2 s,
   * where it is then. A card that still grows moves its buttons (a level pressed beside its button, 5 of 88 tries on a
   * laptop, 23 Dec 2026), and a message line sliding in can lie over one for a moment.
   */
  async #whereItRests(name, { within = null, partial = false }) {
    return this.evaluate(
      (n, w, p) =>
        new Promise((resolve) => {
          const STILL_FRAMES = 4;
          const started = performance.now();
          let last = null;
          let still = 0;
          const uncovered = (button, { x, y }) => {
            const hit = button.getRootNode().elementFromPoint?.(x, y) ?? document.elementFromPoint(x, y);
            return !hit || button.contains(hit) || hit.contains(button);
          };
          const check = () => {
            const button = window.__e2e.button(n, w ?? document, p);
            const now = button ? window.__e2e.rect(button) : null;
            const same = now !== null && last !== null && now.x === last.x && now.y === last.y;
            still = same && uncovered(button, now) ? still + 1 : 0;
            last = now ?? last;
            if (still >= STILL_FRAMES || performance.now() - started > 2000) resolve(last);
            else requestAnimationFrame(check);
          };
          check();
        }),
      name,
      within,
      partial,
    );
  }

  /** Click the button with this accessible name; fails when there is none on screen. */
  async clickButton(name, options = {}) {
    const rect = await this.waitFor(
      (n, w, p) => {
        const b = window.__e2e.button(n, w ?? document, p);
        return b ? window.__e2e.rect(b) : null;
      },
      { timeout: options.timeout ?? 5000, message: `a visible button named "${name}"` },
      name,
      options.within ?? null,
      options.partial ?? false,
    );
    if (options.reveal) {
      // In a panel whose body scrolls (the desktop card), a button below the fold is scrolled to first, as a reader would,
      // and clicked once it stays put.
      let last = null;
      for (let i = 0; i < 40; i++) {
        const now = await this.evaluate(
          (n, w, p) => {
            const b = window.__e2e.button(n, w ?? document, p);
            b?.scrollIntoView({ block: 'nearest' });
            return b ? window.__e2e.rect(b) : null;
          },
          name,
          options.within ?? null,
          options.partial ?? false,
        );
        if (now && last && now.x === last.x && now.y === last.y) break;
        last = now ?? last;
        await new Promise((r) => setTimeout(r, 50));
      }
      await this.click(last.x, last.y, options);
      return;
    }
    const at = (await this.#whereItRests(name, options)) ?? rect;
    await this.click(at.x, at.y, options);
  }

  /**
   * Choose an option of the select or ink pill with this accessible name
   * (aria-label; a pill's starts "Name: "), as a person picking from its list
   * does: for a select the value changes and "change" fires; a pill's menu
   * opens and the option is pressed. Fails when there is no such choice or option.
   */
  async choose(label, value, { within = null } = {}) {
    const chosen = await this.waitFor(
      (l, v, w) => {
        const root = w ? document.querySelector(w) : document;
        const pill = [...(root?.querySelectorAll('.ink-pill') ?? [])].find((p) => p.getAttribute('aria-label')?.startsWith(`${l}: `));
        if (pill) {
          if (pill.getAttribute('aria-expanded') !== 'true') pill.click();
          // A pill with words after it (then) sits in a span of its own: its menu follows that span.
          const option = pill.parentElement?.querySelector(`.ink-menu [data-value="${v}"]`) ?? pill.closest('.ink-pill-then')?.parentElement?.querySelector(`.ink-menu [data-value="${v}"]`);
          if (!option) return false;
          // Some pills say something else than the option's name: those are not waited for.
          const nameOf = (o) => o?.querySelector('.ink-menu-label')?.textContent;
          const says = (name) => name && pill.getAttribute('aria-label') === `${l}: ${name}`;
          const saysItsOption = says(nameOf(option.closest('.ink-menu')?.querySelector('[aria-checked="true"]')));
          const shows = saysItsOption ? `${l}: ${nameOf(option)}` : null;
          option.click();
          return { shows };
        }
        const select = root?.querySelector(`select[aria-label="${l}"]`);
        if (!select || ![...select.options].some((option) => option.value === v)) return false;
        select.value = v;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        return { shows: null };
      },
      { message: `a select named "${label}" with the option "${value}"` },
      label,
      value,
      within,
    );
    await sleep(40);
    if (chosen.shows === null) return;
    // A language chosen on the start page is shown once its words are read, and on a cold first visit once the reading
    // app has arrived too: a button pressed before that still opened the free book of the language before it.
    await this.waitFor(
      (shows, start) => {
        const pills = [...document.querySelectorAll('.ink-pill')].filter((p) => p.getAttribute('aria-label')?.startsWith(start));
        return pills.length === 0 || pills.some((p) => p.getAttribute('aria-label') === shows);
      },
      { message: `"${label}" showing what was chosen`, timeout: 20_000 },
      chosen.shows,
      `${label}: `,
    );
  }

  // ─── The reader ────────────────────────────────────────────────────

  /**
   * The on-screen rectangle of the nth (0-based) word span whose text is
   * `text`, inside the reader's shadow root; null when there is none.
   * With scroll = true it is first scrolled into the middle of the reader.
   */
  /**
   * Mark a word of the page as a new reader does: open its word panel (scrolled into view first) and press a level
   * there. `level` is the level button's name ("Learning", "Known"). On a phone a tap opens the panel, with a new
   * reader's settings (the old settings changed the level on the tap itself); with a mouse a click changes the level
   * and a right-click opens the panel.
   */
  async markWord(text, level = 'Learning', { nth = 0, shows = null } = {}) {
    await this.#panelHasGoneOn();
    let rect = await this.wordRect(text, nth, { scroll: true });
    if (!rect) throw new Error(`"${text}" is not on the page`);
    // A panel left open over the word (on a computer it floats by the word before) is closed first, as a reader would.
    const covered = await this.evaluate((t, n) => {
      const span = window.__e2e.words(t)[n];
      const r = span.getBoundingClientRect();
      return window.__e2e.popup() !== null && !span.contains(window.__e2e.root().elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    }, text, nth);
    if (covered) {
      await this.key('Escape');
      await this.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
      rect = await this.wordRect(text, nth, { scroll: true });
    }
    // The page can still be scrolling to keep the word pressed before in view: pressed once the word rests, or the press
    // lands a line off ("y" for "vivía", 24 Dec 2026).
    rect = await this.#wordAtRest(text, nth);
    if (this.mobile) await this.click(rect.x, rect.y);
    else await this.rightClick(rect.x, rect.y);
    // Pressed once the card has its answer, as a reader presses what they see: on a computer a card under its word grows
    // downwards as the answer arrives, and a press aimed a moment before landed on the row above the levels (full run
    // of 21 Dec 2026, practice-asked-form).
    // First that a card came at all: once the press opened none, and the test said only that Learning was missing (26 Dec 2026).
    await this.waitFor(() => window.__e2e.popup() !== null, { message: `the word panel open after a press on "${text}"` });
    await this.waitFor(() => !(window.__e2e.popup()?.textContent ?? '').includes('Looking up'), { message: 'the card has its answer', timeout: 10_000 });
    // With real form tables, the line on the word's form comes when the table is in use, which can be after the answer:
    // the card grows once more, and the levels move down (full run of 24 Dec 2026). `shows` names a part of that line.
    if (shows) await this.waitFor((part) => (window.__e2e.popup()?.textContent ?? '').includes(part), { message: `the card shows "${shows}"`, timeout: 10_000 }, shows);
    await this.clickButton(level, { within: '.hl-popup .level-band', partial: true });
  }

  /**
   * After a mark the panel goes on to the next word, and the book is scrolled to show that word above the panel. On a busy
   * machine that comes late, and moved the page away under a press on another word (25 Dec 2026, practice). Nothing to
   * wait for when no panel is open, or when it stays on its word.
   */
  #panelHasGoneOn() {
    return this.evaluate(
      (limit) =>
        new Promise((resolve) => {
          const started = performance.now();
          const check = () => {
            const word = window.__e2e.popup() && window.__e2e.words().find((w) => w.classList.contains('hl-pressed'));
            const { x, y } = word ? window.__e2e.rect(word) : {};
            const shown = !word || word.contains(window.__e2e.root().elementFromPoint(x, y));
            if (shown || performance.now() - started > limit) resolve();
            else requestAnimationFrame(check);
          };
          check();
        }),
      2000,
    );
  }

  /** Where a word is once it has been in the same place for some frames; where it is by then after two seconds. */
  #wordAtRest(text, nth) {
    return this.evaluate(
      (t, n, STILL_FRAMES) =>
        new Promise((resolve) => {
          const started = performance.now();
          let last = null;
          let still = 0;
          const check = () => {
            const now = window.__e2e.rect(window.__e2e.words(t)[n]);
            still = last !== null && now.x === last.x && now.y === last.y ? still + 1 : 0;
            last = now;
            if (still >= STILL_FRAMES || performance.now() - started > 2000) resolve(now);
            else requestAnimationFrame(check);
          };
          check();
        }),
      text,
      nth,
      6,
    );
  }

  async wordRect(text, nth = 0, { scroll = false } = {}) {
    // Scrolled to, a word is about to be pressed. With a language pack its words can be on the page while the loading
    // page is still over them, and takes the press.
    if (scroll) await this.waitFor(() => document.querySelector('[data-hl-finishing]') === null, { message: 'the loading page gone', timeout: 30_000 });
    const found = await this.evaluate(
      async (t, n, s) => {
        const span = window.__e2e.words(t)[n];
        if (!span) return null;
        if (s) await window.__e2e.reach(span);
        // Brought to the middle when off screen or covered (a message line over the last lines), as a reader would scroll it clear.
        const covered = () => {
          const r = span.getBoundingClientRect();
          const hit = window.__e2e.root().elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !span.contains(hit);
        };
        if (s && (!window.__e2e.inView(span) || covered())) span.scrollIntoView({ block: 'center' });
        return { ...window.__e2e.rect(span), word: span.dataset.word, level: span.dataset.level };
      },
      text,
      nth,
      scroll,
    );
    // Measured once the word rests: a book that is being opened still moves into its place, and a press aimed at that
    // moment opened the word on another line ("el" for "vivía", 28 Dec 2026).
    return scroll && found ? { ...found, ...(await this.#wordAtRest(text, nth)) } : found;
  }

  /** Give a file input files from disk, as choosing them in the file dialog does (input and change events fire). */
  async setInputFiles(selector, files) {
    const { result } = await this.session.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(selector)})` });
    if (!result.objectId) throw new Error(`setInputFiles: no element matches ${selector}`);
    await this.session.send('DOM.setFileInputFiles', { files, objectId: result.objectId });
    await this.session.send('Runtime.releaseObject', { objectId: result.objectId });
  }

  /** Open an epub through the app's own file input and wait for its words to be shown. */
  /**
   * Let the page settle after a step: wait `atLeast` ms (what a fixed sleep waited), then on until nothing moves for
   * `quietMs`: no finite animation or transition running, the book's scroller still, and no change to the page or the
   * book's text. Never shorter than the sleep it replaces, longer on a slow or busy machine, so a test that checks that
   * something did NOT happen still gives it the same time. Gives up quietly after `timeout` (a page that never rests).
   */
  async settled({ atLeast = 0, quietMs = 100, timeout = 3000 } = {}) {
    if (atLeast > 0) await sleep(atLeast);
    await this.evaluate(
      (quiet, limit) =>
        new Promise((resolve) => {
          const started = performance.now();
          let changed = started;
          const touch = () => (changed = performance.now());
          const observer = new MutationObserver(touch);
          const watch = (root) => root && observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
          watch(document.documentElement);
          watch(window.__e2e?.root?.());
          const scroller = window.__e2e?.scroller?.();
          let top = scroller?.scrollTop;
          // An animation tied to a scroll position runs for as long as its scroller is there: it moves
          // only when the scroller does, which `top` watches.
          const moving = () =>
            document
              .getAnimations({ subtree: true })
              .some((a) => a.playState === 'running' && a.timeline === document.timeline && a.effect?.getComputedTiming().endTime !== Infinity);
          const check = (now) => {
            if (scroller && scroller.scrollTop !== top) {
              top = scroller.scrollTop;
              changed = now;
            }
            if (moving()) changed = now;
            if (now - changed >= quiet || now - started > limit) {
              observer.disconnect();
              resolve();
            } else requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        }),
      quietMs,
      timeout,
    );
  }

  /**
   * Wait until the book's scroller has stopped moving: its scroll position the same for `quietMs`. For a smooth page
   * turn or scroll, in place of a fixed sleep that a slow or busy machine outlasts.
   */
  async scrollSettled({ quietMs = 150, timeout = 5000 } = {}) {
    const settled = await this.evaluate(
      (quiet, limit) =>
        new Promise((resolve) => {
          const scroller = window.__e2e.scroller();
          const started = performance.now();
          let last = scroller.scrollTop;
          let lastLeft = scroller.scrollLeft;
          let changed = started;
          const check = (now) => {
            if (scroller.scrollTop !== last || scroller.scrollLeft !== lastLeft) {
              last = scroller.scrollTop;
              lastLeft = scroller.scrollLeft;
              changed = now;
            }
            if (now - changed >= quiet) resolve(true);
            else if (now - started > limit) resolve(false);
            else requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        }),
      quietMs,
      timeout,
    );
    if (!settled) throw new Error(`the page was still scrolling after ${timeout} ms`);
  }

  async openBook(path, { timeout = 15_000 } = {}) {
    await this.setInputFiles('input[type="file"][accept*=".epub"]', [path]);
    await this.waitForBook({ timeout });
  }

  /**
   * Wait until the book shown is kept on this device (the library's "open" record), as it is a moment after its first
   * page shows: a reload before then opens the start page, which is right but not what a test of reopening wants.
   */
  async waitForBookKept() {
    await this.waitFor(
      () =>
        new Promise((resolve) => {
          const request = indexedDB.open('hilight-library');
          request.onerror = () => resolve(false);
          request.onsuccess = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains('books')) return resolve(db.close() ?? false);
            const get = db.transaction('books').objectStore('books').get('open');
            get.onsuccess = () => resolve(typeof get.result === 'string' && (db.close() ?? true));
            get.onerror = () => resolve(db.close() ?? false);
          };
        }),
      { message: 'the book kept on this device' },
    );
  }

  /**
   * Wait until the place on screen is the one stored for the open book, a second after the last scroll (remembered-places.ts).
   * The place is stored as a part of the chapter's length, and the length can change just after: the chapter's end is
   * drawn once its words are counted (121 px in one book). So the place may fit any length the chapter has had meanwhile.
   */
  async waitForPlaceKept() {
    await this.evaluate(() => {
      window.__e2eRanges = new Set();
    });
    const isKept = () => {
      const scroller = window.__e2e.scroller();
      const ranges = window.__e2eRanges.add(scroller.scrollHeight - scroller.clientHeight);
      const [latest] = JSON.parse(localStorage.getItem('hilight-book-positions') ?? '[]');
      return latest !== undefined && [...ranges].some((range) => Math.abs(latest.scrollFraction * range - scroller.scrollTop) <= 2);
    };
    // Looked at once before the scroll has settled, so that the length it had then counts too.
    await this.evaluate(isKept);
    await this.scrollSettled();
    await this.waitFor(isKept, { message: 'the reading place stored' });
  }

  /** End the tab's process as a crash does, and wait until it is gone: only then can the tab load a page again. */
  async crash() {
    const crashed = this.session.once('Inspector.targetCrashed', { timeout: 30_000 });
    // Never answered: the page is gone.
    void this.session.send('Page.crash').catch(() => {});
    await crashed;
  }

  /**
   * Wait until the app works offline: its service worker stores the app's files a few seconds after the page has
   * loaded and a book being opened is open (service-worker.ts), and then answers for the page.
   */
  async waitForOfflineReady() {
    await this.waitFor(() => navigator.serviceWorker?.ready.then(() => navigator.serviceWorker.controller !== null), { timeout: 15_000, message: 'the service worker in charge of the page' });
  }

  /** Wait until the reader shows a section with words and is not loading. */
  async waitForBook({ timeout = 15_000 } = {}) {
    await this.waitFor(() => window.__e2e.words().length > 0 && !window.__e2e.busy(), { timeout, message: 'the book shown with word spans' });
  }

  /**
   * Close the definition popup (the word-by-word mode) by a tap on the page
   * outside it and outside any word, away from the popup and the screen's
   * edges (an edge tap pages). A tap on a word would move the mode there
   * instead, and so, with a new reader's settings, would a tap within 12 px of
   * one (gestures.ts): so the tap goes to clear page first, beside the last
   * word of a line (or under the last of a column), and only where there is
   * none to the space between two words. Returns the word beside the tap,
   * whose level the tap should not change.
   */
  async tapOutsidePopup() {
    const target = await this.evaluate(() => {
      const h = window.__e2e;
      const p = h.popup().getBoundingClientRect();
      const box = h.scroller().getBoundingClientRect();
      const words = h.words().filter((s) => h.inView(s));
      const away = (x, y) => y < p.top - 20 || y > p.bottom + 20 || x < p.left - 20 || x > p.right + 20;
      const middle = (x) => x > box.left + box.width * 0.2 && x < box.right - box.width * 0.2;
      const boxes = words.map((w) => w.getBoundingClientRect());
      // Every word near the screen, also one half under an edge that inView leaves out.
      const near = h.words().map((w) => w.getBoundingClientRect()).filter((r) => r.bottom > box.top - 40 && r.top < box.bottom + 40);
      const distance = (x, y, r) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      const clear = (x, y) => {
        if (!away(x, y) || !middle(x) || y < box.top + 20 || y > box.bottom - 20) return false;
        if (near.some((r) => distance(x, y, r) < 14)) return false;
        const hit = h.root().elementFromPoint(x, y);
        return hit !== null && h.root().contains(hit) && !hit.closest('a, button, [data-word], .hl-word');
      };
      for (let i = 0; i < words.length; i++) {
        const a = boxes[i];
        const midX = (a.left + a.right) / 2;
        const midY = (a.top + a.bottom) / 2;
        for (const [x, y] of [[a.right + 28, midY], [a.left - 28, midY], [midX, a.bottom + 28]]) {
          if (clear(x, y)) return { x, y, index: h.words().indexOf(words[i]), level: words[i].dataset.level };
        }
      }
      for (let i = 0; i + 1 < words.length; i++) {
        const a = words[i].getBoundingClientRect();
        const b = words[i + 1].getBoundingClientRect();
        // Side by side on a line, or one under the other in a column of vertical text.
        const across = Math.abs(a.top - b.top) < 4 && b.left - a.right >= 3;
        const down = Math.abs(a.left - b.left) < 4 && b.top - a.bottom >= 3;
        const sameLine = across || down;
        const x = across ? (a.right + b.left) / 2 : (a.left + a.right) / 2;
        const y = across ? (a.top + a.bottom) / 2 : (a.bottom + b.top) / 2;
        if (sameLine && away(x, y) && middle(x)) return { x, y, index: h.words().indexOf(words[i]), level: words[i].dataset.level };
      }
      return null;
    });
    if (!target) throw new Error('tapOutsidePopup: no space between words on screen outside the popup');
    await this.click(target.x, target.y);
    await this.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed by a tap outside it' });
    return target;
  }

  async counts() {
    return this.evaluate(() => window.__e2e.counts());
  }

  // ─── Browser state ─────────────────────────────────────────────────

  async setOffline(offline) {
    await this.session.send('Network.emulateNetworkConditions', {
      offline,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  }

  /** Clear everything the origin stored: IndexedDB, localStorage, caches, service workers, cookies. */
  async clearStorage() {
    await this.session.send('Storage.clearDataForOrigin', { origin: this.origin, storageTypes: 'all' });
  }

  /** Let downloads go into dir without asking. */
  async allowDownloads(dir) {
    await this.connection.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, eventsEnabled: true, ...(this.browserContextId && { browserContextId: this.browserContextId }) });
  }

  /** The viewport as a PNG; with `clip` ({ x, y, width, height } in CSS pixels) only that part. Its folder is made if need be. */
  async screenshot(path, { clip = null } = {}) {
    const { data } = await this.session.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.from(data, 'base64'));
  }

  /** The JS heap in use, after a garbage collection, in bytes; and the DOM node count. */
  async memory() {
    await this.session.send('HeapProfiler.collectGarbage').catch(() => {});
    const { usedSize, totalSize } = await this.session.send('Runtime.getHeapUsage');
    await this.session.send('Performance.enable');
    const { metrics } = await this.session.send('Performance.getMetrics');
    const metric = (name) => metrics.find((m) => m.name === name)?.value;
    return { usedSize, totalSize, nodes: metric('Nodes'), jsHeapUsed: metric('JSHeapUsedSize') };
  }

  /**
   * Close the tab and wait until it is gone, so that its last writes (the reading place, saved as it goes) are made
   * before the next test clears the storage: a tab still closing wrote after that clear, and the next test opened the
   * book at this one's place (place:reopenedBook…WithoutScrollAnchoring, 6 Dec).
   */
  async close() {
    // The runner closes every page of a test at its end. One that the test closed itself sends no word of it again, and
    // waiting for that cost 5 seconds each time: 45 minutes over all the machines of a full run (25 Dec 2026).
    if (this.closed) return;
    this.closed = true;
    const gone = this.connection.once('Target.detachedFromTarget', { test: (e) => e.targetId === this.targetId || e.sessionId === this.sessionId, timeout: 5000 }).catch(() => {});
    await this.connection.send('Target.closeTarget', { targetId: this.targetId }).catch(() => {});
    await gone;
  }
}
