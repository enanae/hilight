// Memory of each language pack in the iPhone's own Safari (thread "Make the app stable and keep its promises", 20 Dec
// 2026): Settings tells the reader how much memory a pack uses, measured in Chrome and Node. Opens the starter book in
// one language (?pack=es|ko|ja-ipadic|ja-sudachi|zh|ko-cycles in the address; es has no pack and is the baseline) with its
// language pack, then steps through 20 words with Next word. Reports the memory of Safari's page processes (server.mjs
// samples them) after each step, and whether iOS closed the page. Run with the iphone-probe workflow. Runs in the page.
(() => {
  const STEP_KEY = 'hilight-probe-pack-memory';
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
  // What the app writes to the console as an error or a warning (a language pack or the voice that could not start).
  for (const level of ['error', 'warn']) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      errors.push(`${level}: ${args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : String(a))).join(' ')}`.slice(0, 400));
      original(...args);
    };
  }
  const t0 = performance.now();
  // Each step: the memory now and the highest since the step before.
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
    await sleep(6000);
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

  const PACKS = { es: ['Spanish', null], ko: ['Korean', null], 'ja-ipadic': ['Japanese', 'ipadic'], 'ja-sudachi': ['Japanese', 'sudachi'], zh: ['Chinese', null], 'ko-cycles': ['Korean', null] };

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (step === null) {
      const pack = new URLSearchParams(location.search).get('pack') ?? 'ko';
      localStorage.clear();
      // Each deletion is waited for: a page that reloads while one is still under way can find its database blocked.
      for (const db of (await indexedDB.databases?.()) ?? []) {
        if (!db.name) continue;
        await new Promise((done) => {
          const request = indexedDB.deleteDatabase(db.name);
          request.onsuccess = request.onerror = request.onblocked = () => done();
        });
      }
      for (const key of await caches.keys()) await caches.delete(key);
      const [, japanese] = PACKS[pack];
      if (japanese) localStorage.setItem('hilight-japanese-word-data', japanese);
      localStorage.setItem('hilight-probe-pack', pack);
      localStorage.setItem(STEP_KEY, 'start');
      location.reload();
      return;
    }
    const pack = localStorage.getItem('hilight-probe-pack');
    if (step !== 'start') {
      // The page started again in the middle: iOS closed it.
      localStorage.setItem(STEP_KEY, 'done');
      const { processes } = await (await fetch('/probe/processes')).json();
      await report('page-started-again', { pack, during: step, before, processes });
      await post('/probe/report', { step: 'done' });
      return;
    }
    await sleep(3000);
    await report('start-page', { pack, ua: navigator.userAgent });
    setInterval(() => post('/probe/report', { step: 'tick', during: localStorage.getItem(STEP_KEY), seconds: Math.round((performance.now() - t0) / 1000), messages: [...document.querySelectorAll('.message-line')].map((m) => m.textContent.trim()), errors: errors.splice(0) }), 10000);
    const [name] = PACKS[pack];
    const pill = await until(() => document.querySelector('[aria-label^="Language you are learning"]'), 'the start page');
    if (!pill.textContent.includes(name)) {
      pill.click();
      const item = await until(() => [...document.querySelectorAll('.ink-menu button, .ink-menu [role^=menuitem]')].find((x) => x.textContent.trim().startsWith(name)), 'the language menu');
      item.click();
      await until(() => pill.textContent.includes(name), `${name} chosen`);
    }
    localStorage.setItem(STEP_KEY, 'opening the starter book with its language pack');
    tap(await until(() => button('Start with this book'), 'Start with this book'));
    const title = () => e2e().root()?.querySelector('.hl-lead-row')?.shadowRoot?.querySelector('.hl-title-page-start');
    const opened = () => !title() && e2e()?.words?.().length > 0 && !e2e().busy() && !document.querySelector('dialog[open]');
    const answered = new Set();
    await until(() => {
      if (opened()) return true;
      const dialog = document.querySelector('dialog[open]');
      const press = (text, root) => {
        const b = button(text, root);
        if (!b || b.disabled || answered.has(b)) return false;
        answered.add(b);
        tap(b);
        post('/probe/report', { step: 'pressed', button: text });
        return true;
      };
      if (dialog) press('Download and use', dialog) || press('New to', dialog);
      const question = document.querySelector('.word-list-question .btn-primary');
      if (question && !answered.has(question)) {
        answered.add(question);
        tap(question);
        post('/probe/report', { step: 'pressed', button: question.textContent.trim() });
      }
      const open = document.querySelector('dialog.before-page .before-open');
      if (open && !open.disabled && !answered.has(open)) {
        answered.add(open);
        tap(open);
      }
      if (title() && !answered.has(title())) {
        answered.add(title());
        tap(title());
      }
      return false;
    }, 'the first chapter', 900000);
    // Long enough for the pack to split the chapter and settle.
    await sleep(15000);
    // Which pack files the page fetched (proof that the pack runs), and the first words as the pack split them.
    const packFiles = performance.getEntriesByType('resource').map((r) => r.name.split('/').pop()).filter((n) => /kiwi|sudachi|lindera|ipadic|cedict|jieba|\.wasm/i.test(n));
    await report('book-open', { pack, words: e2e().words().length, firstWords: e2e().words().slice(0, 15).map((w) => w.textContent), packFiles });
    await shot(`${pack}-open`);

    const openedAt = performance.now();
    localStorage.setItem(STEP_KEY, 'stepping words');
    const word = e2e().words().find((w) => e2e().inView(w) && w.textContent.length > 1);
    tap(word);
    await until(() => e2e().popup(), 'the word panel', 15000);
    // ko-cycles: one word, then a pause longer than the language pack's sleep (20 s, prepared.ts), eight times over, so
    // that its worker ends and starts again each time: does memory come back each time, or pile up?
    if (pack.endsWith('-cycles')) {
      for (let i = 1; i <= 8; i++) {
        const next = document.querySelector('.panel-nav-next');
        if (!next) break;
        tap(next);
        await sleep(5000);
        await report(`cycle-${i}-word`, { pack });
        await sleep(22000);
        await report(`cycle-${i}-asleep`, { pack });
      }
    }
    for (let i = 1; i <= (pack.endsWith('-cycles') ? 0 : 20); i++) {
      const next = document.querySelector('.panel-nav-next');
      if (!next) break;
      tap(next);
      await sleep(1500);
    }
    // What the page fetched after the book was open: per-language data the word panel loads, and its size.
    const later = performance.getEntriesByType('resource').filter((r) => r.startTime > openedAt).map((r) => `${r.name.split('/').pop().split('?')[0]} ${Math.round((r.decodedBodySize || 0) / 1e3)}kB`);
    await report('after-20-next-words', { pack, word: e2e().popup()?.textContent.slice(0, 30), later });
    localStorage.setItem(STEP_KEY, 'idle');
    await sleep(30000);
    await report('idle-30s', { pack });
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'done' });
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack, errors })));
})();
