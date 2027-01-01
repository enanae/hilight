// A long Spanish book with a well-used reader in the iPhone's own Safari (Ane, 18 Dec 2026: her Spanish Harry Potter
// closed on her iPhone after a few Next words, read-aloud off, the voice set to Piper). Restores the long-book reader of
// e2e/fixtures/long-books.mjs (a book of about a million characters and 30,000 saved words, served by server.mjs at
// /probe/long-book.json?language=es) with the Piper voice chosen and reading aloud off, opens the book, steps through
// 80 words with Next word, scrolls on, and reports the memory of Safari's page processes after each step and whether
// iOS closed the page. ?listen=1 in the address also presses Listen once, so that the voice runs while stepping.
// Run with the iphone-probe workflow (probe long-book.js; its pack input, as ko, picks the language and turns its pack on). Runs in the page.
(() => {
  const STEP_KEY = 'hilight-probe-long-book';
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


  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    const params = new URLSearchParams(location.search);
    // The workflow's pack input names the language too (?pack=ko: a long Korean book with the Korean pack on).
    const language = params.get('language') ?? (params.get('pack') ?? 'es').split('-')[0];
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
      // As on Ane's phone: the Piper voice chosen, reading aloud off.
      localStorage.setItem('hilight-listen-voice', 'hilight');
      // ?pack=ko-listen: the same, with Listen pressed once (the big voice takes its turn beside the long book).
      localStorage.setItem('hilight-probe-listen', params.get('listen') ?? ((params.get('pack') ?? '').endsWith('-listen') ? '1' : '0'));
      // Korean, Japanese and Chinese with their language pack on, as a reader who said yes to it.
      if (['ko', 'ja', 'zh'].includes(language)) localStorage.setItem('hilight-analysers', JSON.stringify({ [language]: 'yes' }));
      localStorage.setItem(STEP_KEY, 'start');
      location.reload();
      return;
    }
    // ?pack=zh-distinct: no two paragraphs are the same, as in a real book, so that the language pack splits every one.
    // ?pack=ko-few: 100 saved words instead of 30,000, to tell what the words add.
    // ?pack=ko-fresh: the words are added, then the page is loaded again before the book; without it the book is
    // opened in the same visit as the backup was added (a new phone). Safari keeps the same page process across the
    // reload, so its memory does not start from nothing as after a cold launch (22 Dec 2026: 479 MB after reload).
    const fresh = (params.get('pack') ?? '').endsWith('-fresh');
    if (step === 'opened again') {
      await sleep(3000);
      await report('start-page-again');
      return readTheBook();
    }
    if (step !== 'start') {
      localStorage.setItem(STEP_KEY, 'done');
      const { processes } = await (await fetch('/probe/processes')).json();
      await report('page-started-again', { during: step, before, processes });
      await post('/probe/report', { step: 'done' });
      return;
    }
    await sleep(3000);
    await report('start-page', { ua: navigator.userAgent });
    window.probeTicking = setInterval(() => post('/probe/report', { step: 'tick', during: localStorage.getItem(STEP_KEY), seconds: Math.round((performance.now() - t0) / 1000) }), 10000);

    localStorage.setItem(STEP_KEY, 'adding the backup');
    const input = await until(() => document.querySelector('.start-back .backup-open-input'), 'Restore from backup');
    const blob = await (await fetch(`/probe/long-book.json?language=${language}&words=${params.get('words') ?? ((params.get('pack') ?? '').includes('-few') ? '100' : '30000')}${(params.get('pack') ?? '').includes('-distinct') ? '&distinct=1' : ''}`)).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], `long-${language}.json`, { type: 'application/json' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    (await until(() => button('Add from this backup'), 'the backup read', 300000)).click();
    await until(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), 'the backup added', 600000);
    await report('backup-added');
    await sleep(30000);
    await report('backup-added-30s');
    if (fresh) {
      localStorage.setItem(STEP_KEY, 'opened again');
      location.reload();
      return;
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(1000);
    return readTheBook();
  }

  async function readTheBook() {
    if (!window.probeTicking) {
      window.probeTicking = setInterval(() => post('/probe/report', { step: 'tick', during: localStorage.getItem(STEP_KEY), seconds: Math.round((performance.now() - t0) / 1000) }), 10000);
    }
    localStorage.setItem(STEP_KEY, 'opening the book');
    (await until(() => button('Continue reading'), 'Continue reading', 30000)).click();
    const pressed = performance.now();
    await until(() => e2e()?.words?.().length > 0 && !e2e().busy(), 'the book open', 600000);
    const shownSeconds = Math.round((performance.now() - pressed) / 1000);
    // The reader's wait: from Continue reading to the page shown, and to the language pack done with the book.
    await until(() => !document.querySelector('.language-pack-progress, [data-hl-finishing]'), 'the language pack ready', 600000).catch(() => null);
    const readySeconds = Math.round((performance.now() - pressed) / 1000);
    await sleep(15000);
    await report('book-open', { words: e2e().words().length, shownSeconds, readySeconds });
    await shot('long-open');

    localStorage.setItem(STEP_KEY, 'stepping words');
    tap(e2e().words().find((w) => e2e().inView(w) && w.textContent.length > 2));
    await until(() => e2e().popup(), 'the word panel', 15000);
    if (localStorage.getItem('hilight-probe-listen') === '1') {
      const listen = [...document.querySelectorAll('.hl-popup button')].find((b) => /Listen/i.test(b.getAttribute('aria-label') ?? b.textContent));
      if (listen) tap(listen);
      await sleep(20000);
      await report('listened', { found: Boolean(listen) });
    }
    for (let i = 1; i <= 80; i++) {
      const next = document.querySelector('.panel-nav-next');
      if (!next) {
        await report('no-next-button', { i });
        break;
      }
      tap(next);
      await sleep(1500);
      if (i % 10 === 0) await report(`next-word-${i}`, { word: e2e().popup()?.querySelector('.word-panel-low-word')?.textContent });
    }
    await shot('long-stepped');
    localStorage.setItem(STEP_KEY, 'scrolling');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(1000);
    for (let i = 1; i <= 20; i++) {
      document.querySelector('.epub-scroller')?.scrollBy(0, innerHeight * 0.8);
      await sleep(1500);
      if (i % 5 === 0) await report(`scrolled-${i}`);
    }
    localStorage.setItem(STEP_KEY, 'idle');
    await sleep(30000);
    await report('idle-30s');
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'done' });
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack, errors })));
})();
