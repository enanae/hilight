// A long Korean book closed partway through its first split, again and again, in the iPhone's own Safari (coordinator,
// 22 Dec 2026: "close the page partway through the first split of the long Korean book with 30,000 words, then open
// the book again as a reader would"). Restores the long-book reader of e2e/fixtures/long-books.mjs with every paragraph
// its own text (/probe/long-book.json?language=ko&distinct=1) and the Korean pack on, opens the book, and as soon as
// the pack has kept another part of the book's split on the device (kept-splits.ts) has the server kill Safari's page
// processes, as iOS does. Safari loads the page again (or the server opens it, as a reader would). Each visit reports
// what the crash guard decided, the message shown, how much of the book is kept, and how many marked words on screen
// keep their highlight, until the book is split whole or 8 visits have gone by. ?pack=ko-whole never closes the page.
// Run with the iphone-probe workflow (probe close-partway.js, pack ko). Runs in the page.
(() => {
  const STEP_KEY = 'hilight-probe-close-partway';
  const VISIT_KEY = 'hilight-probe-visit';
  const KILLED_KEY = 'hilight-probe-killed';
  // ?words=0 restores the book alone, to tell the book's memory from the saved words'.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const memory = async (reset) => (await fetch(`/probe/memory${reset ? '?reset=1' : ''}`)).json();
  const until = async (test, what, ms = 60000) => {
    const start = Date.now();
    for (;;) {
      let value = null;
      try {
        value = test();
      } catch {}
      if (value) return value;
      if (Date.now() - start > ms) throw new Error(`timed out waiting for ${what}`);
      await sleep(200);
    }
  };
  const e2e = () => window.__e2e;
  // How the page before this one went, read before the app runs: a page the app or Safari reloaded or left fires
  // pagehide first (it leaves a note); a page whose process iOS ended fires nothing. Also what the crash guard kept.
  const LEFT_KEY = 'hilight-probe-left';
  const before = {
    leftNote: localStorage.getItem(LEFT_KEY),
    inUse: localStorage.getItem('hilight-in-use'),
    navigation: performance.getEntriesByType('navigation')[0]?.type,
  };
  localStorage.removeItem(LEFT_KEY);
  addEventListener('pagehide', (event) => localStorage.setItem(LEFT_KEY, JSON.stringify({ at: new Date().toISOString(), persisted: event.persisted, step: localStorage.getItem(STEP_KEY) })));
  const errors = [];
  addEventListener('error', (event) => errors.push(String(event.message)));
  addEventListener('unhandledrejection', (event) => errors.push(String(event.reason?.message ?? event.reason)));
  for (const level of ['error', 'warn']) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      errors.push(`${level}: ${args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : String(a))).join(' ')}`.slice(0, 400));
      original(...args);
    };
  }
  const t0 = performance.now();
  const report = async (step, extra = {}) => {
    const { now, peak } = await memory(true);
    await post('/probe/report', {
      step,
      seconds: Math.round((performance.now() - t0) / 1000),
      memoryNowMb: now,
      memoryPeakMb: peak,
      messages: [...document.querySelectorAll('.message-line-text')].map((m) => m.textContent.trim()),
      errors: errors.splice(0),
      ...extra,
    });
  };
  const shot = async (name) => {
    await sleep(3000);
    await post(`/probe/shot?name=${name}`);
  };
  const tap = (el) => {
    const r = el.getBoundingClientRect();
    const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerdown', at));
    el.dispatchEvent(new PointerEvent('pointerup', at));
    el.dispatchEvent(new MouseEvent('click', at));
  };
  const button = (text, root = document) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text) && b.getClientRects().length > 0);


  // ?pack=ko | ja-sudachi | ja-ipadic | zh, with -used (the backup's words were saved with the pack on) and -whole: the language, its pack, and whether the page is never closed.
  // -split: the book is split in a page of its own before it opens (src/app/split-first.ts); -split-coop: that page in a
  // process of its own (server.mjs). Without it, the book opens as before that trial. The address loses ?pack= there.
  const PACK_KEY = 'hilight-probe-pack';
  const PACK = new URLSearchParams(location.search).get('pack') ?? localStorage.getItem(PACK_KEY) ?? 'ko';
  const SPLIT_FIRST = PACK.includes('-split');
  const PRESSED_KEY = 'hilight-probe-pressed';
  /** Seconds since Continue reading was pressed, over every page since. */
  const sincePressed = () => Math.round((Date.now() - Number(localStorage.getItem(PRESSED_KEY))) / 1000);
  const LANGUAGE = PACK.split('-')[0];
  const WHOLE = PACK.endsWith('-whole') || SPLIT_FIRST;
  /** The kept parts of the language's splits on the device, by name. */
  const keptKeys = async () => {
    const cache = await caches.open('hilight-book-splits');
    return (await cache.keys()).map((request) => request.url).filter((url) => new RegExp(`/${LANGUAGE}/[^/]+/[^/]+/\\d+$`).test(url));
  };
  /** What the page is doing, for each tick: memory with it, to tell which step holds the most. */
  const doing = async () => ({
    kept: (await keptKeys().catch(() => [])).length,
    busy: Boolean(document.querySelector('.language-pack-progress, [data-hl-finishing]')),
    holder: Object.values(JSON.parse(localStorage.getItem('hilight-in-use') ?? '{"tabs":{}}').tabs ?? {}).map((tab) => tab.holder?.kind).filter(Boolean).join(','),
  });
  /** Whether a kept part is one of a first split cut short (partial), read one at a time. */
  const isPartial = async (url) => {
    const text = await (await (await caches.open('hilight-book-splits')).match(url)).text();
    return /"partial":true/.test(text);
  };
  const shown = () => ({
    toasts: [...document.querySelectorAll('.toast-area, .action-toast')].map((t) => t.textContent.trim()).filter(Boolean),
    words: e2e()?.words?.().length ?? 0,
    // Words on screen with a level: marked words keep their highlights only where the pack's words are used.
    markedOnScreen: (e2e()?.words?.() ?? []).filter((w) => e2e().inView(w) && w.dataset.level && w.dataset.level !== '0').length,
    onScreen: (e2e()?.words?.() ?? []).filter((w) => e2e().inView(w)).length,
  });

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (location.pathname.endsWith('/getting-ready.html')) return gettingReady();
    const params = new URLSearchParams(location.search);
    if (step === null) {
      localStorage.clear();
      for (const db of (await indexedDB.databases?.()) ?? []) {
        if (!db.name) continue;
        await new Promise((done) => {
          const request = indexedDB.deleteDatabase(db.name);
          request.onsuccess = request.onerror = request.onblocked = () => done();
        });
      }
      for (const key of await caches.keys()) await caches.delete(key);
      localStorage.setItem('hilight-analysers', JSON.stringify({ [LANGUAGE]: 'yes' }));
      if (LANGUAGE === 'ja') localStorage.setItem('hilight-japanese-word-data', PACK.includes('ipadic') ? 'ipadic' : 'sudachi');
      localStorage.setItem(STEP_KEY, 'start');
      localStorage.setItem(PACK_KEY, PACK);
      // The book named as sent to be split already: it opens as before the trial.
      if (!SPLIT_FIRST) localStorage.setItem('hilight-split-first', `Long book (${LANGUAGE}, every paragraph its own)\nMemory check`);
      location.reload();
      return;
    }
    if (step === 'start') {
      await sleep(3000);
      await report('start-page', { ua: navigator.userAgent });
      localStorage.setItem(STEP_KEY, 'adding the backup');
      const input = await until(() => document.querySelector('.start-back .backup-open-input'), 'Restore from backup');
      const blob = await (await fetch(`/probe/long-book.json?language=${LANGUAGE}&distinct=1${PACK.includes('-used') ? '&used=1' : ''}&words=${params.get('words') ?? 30000}`)).blob();
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], `long-${LANGUAGE}.json`, { type: 'application/json' }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      (await until(() => button('Add from this backup'), 'the backup read', 300000)).click();
      await until(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), 'the backup added', 600000);
      // What the backup said of the pack, as kept here (marked-without-pack.ts takeInPackWords).
      await report('backup-added', { converted: localStorage.getItem('hilight-analysers-converted'), analysers: localStorage.getItem('hilight-analysers') });
      await sleep(10000);
      await report('backup-added-10s', { converted: localStorage.getItem('hilight-analysers-converted') });
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await sleep(1000);
      localStorage.setItem(STEP_KEY, 'visit');
      localStorage.setItem(VISIT_KEY, '1');
      localStorage.setItem(PRESSED_KEY, String(Date.now()));
      (await until(() => button('Continue reading'), 'Continue reading', 30000)).click();
      return visit(1, null);
    }
    if (step === 'adding the backup') {
      localStorage.setItem(STEP_KEY, 'done');
      await report('page-started-again', { during: step, before });
      await post('/probe/report', { step: 'done' });
      return;
    }
    // A visit after the page was closed: by the probe (killed) or by iOS on its own.
    const number = Number(localStorage.getItem(VISIT_KEY) ?? '1') + 1;
    localStorage.setItem(VISIT_KEY, String(number));
    const killed = localStorage.getItem(KILLED_KEY) === String(number - 1);
    return visit(number, { killed, before });
  }

  /** The page that splits the book first: its memory every 2 s, until it opens the app. */
  async function gettingReady() {
    await report('getting-ready', { sincePressed: sincePressed() });
    setInterval(async () => {
      const { now, peak } = await memory(true);
      post('/probe/report', { step: 'tick', visit: 'getting-ready', sincePressed: sincePressed(), percent: document.querySelector('#percent')?.textContent, memoryNowMb: now, memoryPeakMb: peak, kept: (await keptKeys().catch(() => [])).length, errors: errors.splice(0) });
    }, 2000);
  }

  async function visit(number, after) {
    const started = performance.now();
    const keptAtStart = await keptKeys();
    window.probeTicking ??= setInterval(async () => {
      const { now, peak } = await memory(true);
      post('/probe/report', { step: 'tick', visit: number, seconds: Math.round((performance.now() - t0) / 1000), memoryNowMb: now, memoryPeakMb: peak, ...(await doing()) });
    }, 5000);
    // The book, or the start page (after two closes in a row).
    await until(() => e2e()?.words?.().length > 0 || button('Open the book again') || null, 'the book or the start page', 300000);
    const bookSeconds = Math.round((performance.now() - started) / 1000);
    const bookSincePressed = sincePressed();
    // A message that says HiLight goes on puts itself away after a few seconds: read it first.
    await sleep(1500);
    const toasts = shown().toasts;
    await sleep(8000);
    await report('visit', { visit: number, after, bookSeconds, bookSincePressed, keptAtStart: keptAtStart.length, inUse: localStorage.getItem('hilight-in-use'), converted: localStorage.getItem('hilight-analysers-converted'), ...shown(), toastsFirst: toasts });
    await shot(`visit-${number}`);
    if (!(e2e()?.words?.().length > 0)) {
      localStorage.setItem(STEP_KEY, 'done');
      await report('start-page-instead-of-the-book', { visit: number });
      await post('/probe/report', { step: 'done' });
      return;
    }
    if (WHOLE) {
      // Never closed: until the page has been calm (no pack at work, nothing shown as busy) for 30 s.
      let calm = 0;
      const end = performance.now() + 900000;
      while (calm < 30 && performance.now() < end) {
        await sleep(1000);
        const now = await doing();
        calm = now.busy || now.holder ? 0 : calm + 1;
      }
      await report('split-whole', { visit: number, kept: (await keptKeys()).length, seconds: Math.round((performance.now() - started) / 1000), ...shown() });
      localStorage.setItem(STEP_KEY, 'done');
      await post('/probe/report', { step: 'done' });
      return;
    }
    // Wait for another part of the book to be kept; close the page if it is a part of a split cut short.
    const seen = new Set(keptAtStart);
    const deadline = performance.now() + 600000;
    while (performance.now() < deadline) {
      await sleep(1000);
      const now = await keptKeys();
      const fresh = now.filter((url) => !seen.has(url));
      if (fresh.length === 0) continue;
      fresh.forEach((url) => seen.add(url));
      const partial = await isPartial(fresh[fresh.length - 1]);
      // ?pack=ko-whole: never closed, to compare the same book split in one visit.
      if (partial && number < 8) {
        await report('closing', { visit: number, kept: now.length, seconds: Math.round((performance.now() - started) / 1000) });
        localStorage.setItem(KILLED_KEY, String(number));
        await post(`/probe/kill-page?reopen=${encodeURIComponent(location.href)}`);
        await sleep(60000);
        return;
      }
      if (!partial) break;
    }
    // Split whole (or no more parts): let the pack finish, then see the page.
    await until(() => !document.querySelector('.language-pack-progress, [data-hl-finishing]'), 'the language pack ready', 600000).catch(() => null);
    await sleep(20000);
    await report('split-whole', { visit: number, kept: (await keptKeys()).length, seconds: Math.round((performance.now() - started) / 1000), ...shown() });
    await shot('split-whole');
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'done' });
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack, errors })));
})();
