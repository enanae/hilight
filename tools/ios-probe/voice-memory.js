// HiLight's big voice (Supertonic) in the iPhone's own Safari, with a Korean book open (thread "Make the big HiLight
// voice work on iPhone", 18 Dec 2026): the voice crashed Ane's Korean book on her iPhone on 17 Dec. Opens the Korean
// starter book (its language pack, Kiwi, runs), turns on reading words aloud with HiLight's voice, downloads the voice
// from the first word, then steps through words with Next word, so the language pack and the voice take turns. Reports
// the memory of Safari's page process (server.mjs samples it) after each step, and whether the page was closed and
// started again (a crash). Run with the iphone-probe workflow: -f inputs[probe]=voice-memory.js. Runs in the app's page.
(() => {
  const STEP_KEY = 'hilight-probe-voice-memory';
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
  const listenBusy = () => document.querySelector('.word-panel-low-listen[aria-busy="true"]') !== null;

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (step === null) {
      localStorage.clear();
      for (const db of (await indexedDB.databases?.()) ?? []) if (db.name) indexedDB.deleteDatabase(db.name);
      for (const key of await caches.keys()) await caches.delete(key);
      localStorage.setItem('hilight-listen-voice', 'hilight');
      localStorage.setItem('hilight-read-aloud', 'on');
      localStorage.setItem(STEP_KEY, 'start');
      location.reload();
      return;
    }
    if (step !== 'start') {
      // The page started again in the middle: iOS closed it.
      localStorage.setItem(STEP_KEY, 'done');
      await report('page-started-again', { during: step, ua: navigator.userAgent });
      await post('/probe/report', { step: 'done' });
      return;
    }
    await report('start', { ua: navigator.userAgent });
    // What the page shows, every 10 s, so that a page closed by iOS shows how far it got.
    setInterval(() => post('/probe/report', { step: 'tick', during: localStorage.getItem(STEP_KEY), seconds: Math.round((performance.now() - t0) / 1000), listenBusy: listenBusy(), voice: performance.getEntriesByType('mark').filter((m) => m.name.startsWith('hilight-voice')).map((m) => `${m.name.slice(15)} ${Math.round(m.startTime / 1000)}s`), messages: [...document.querySelectorAll('.message-line')].map((m) => m.textContent.trim()), errors: errors.splice(0) }), 10000);
    const pill = await until(() => document.querySelector('[aria-label^="Language you are learning"]'), 'the start page');
    pill.click();
    const korean = await until(() => [...document.querySelectorAll('.ink-menu button, .ink-menu [role^=menuitem]')].find((x) => x.textContent.trim().startsWith('Korean')), 'the language menu');
    korean.click();
    await until(() => pill.textContent.includes('Korean'), 'Korean chosen');
    localStorage.setItem(STEP_KEY, 'starting the book');
    tap(await until(() => button('Start with this book'), 'Start with this book'));
    // Then, in whatever order they come: the language pack's question, Before you start, the title page.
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
      if (dialog) press('Download and use', dialog) || press('Turn on', dialog) || press('New to', dialog);
      // The book's own question about the language pack, in the book's place (WordListQuestion.tsx): yes.
      const pack = document.querySelector('.word-list-question .btn-primary');
      if (pack && !answered.has(pack)) {
        answered.add(pack);
        tap(pack);
        post('/probe/report', { step: 'pressed', button: pack.textContent.trim() });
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
    }, 'the first chapter', 600000);
    await sleep(3000);
    await report('book-open-language-pack');
    await shot('book-open');

    localStorage.setItem(STEP_KEY, 'first word');
    const word = e2e().words().find((w) => e2e().inView(w) && w.textContent.length > 1);
    tap(word);
    await until(() => e2e().popup(), 'the word panel', 15000);
    const download = await until(() => button('Download'), 'the offer to download the voice', 30000);
    await report('voice-offered', { word: word.textContent });
    await shot('voice-offered');
    localStorage.setItem(STEP_KEY, 'downloading and loading the voice');
    tap(download);
    await until(() => listenBusy(), 'the voice working', 10000).catch(() => null);
    await shot('voice-downloading');
    await until(() => !listenBusy(), 'the first word said', 600000);
    await report('first-word-said');

    const next = () => document.querySelector('.panel-nav-next');
    for (let i = 1; i <= 8; i++) {
      localStorage.setItem(STEP_KEY, `next word ${i}`);
      const button = next();
      if (!button) break;
      tap(button);
      await sleep(400);
      await until(() => !listenBusy(), `word ${i} said`, 120000).catch(() => null);
      await report(`next-word-${i}`, { word: e2e().popup()?.textContent.slice(0, 30) });
    }
    // Idle long enough for the voice to end (30 s) and the language pack to be asked again.
    localStorage.setItem(STEP_KEY, 'idle');
    await sleep(35000);
    await report('voice-asleep');
    await shot('end');
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'done' });
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack, errors })));
})();
