// The eight actions readers use most, timed in the iPhone's own Safari with the well-used reader's book and words (thread
// "Make every button respond at once", 25 Dec 2026): continue reading, scroll, tap a word, give it a level, Next word,
// close the panel, go on to the next chapter, and open a word in Vocabulary. Each time runs from the press to the
// frame drawn after the answer shows, ROUNDS times each. The same presses are filmed in Chrome, on a processor four
// times slower, by e2e/press-steps-probe.e2e.mjs; Safari has no such setting, so these are a fast phone's times.
// Run with the iphone-probe workflow (probe eight-actions.js). Runs in the page.
(() => {
  const STEP_KEY = 'hilight-probe-eight-actions';
  const LATENCY_MS = 300;
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (!url.hostname.endsWith('wiktionary.org')) return realFetch(input, init);
    await new Promise((r) => setTimeout(r, LATENCY_MS));
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const REST = '/api/rest_v1/page/definition/';
    const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    if (!url.pathname.startsWith(REST)) return json({ error: { code: 'missingtitle' } });
    const word = decodeURIComponent(url.pathname.slice(REST.length));
    return json({ es: [{ partOfSpeech: 'Noun', language: 'es', definitions: [{ definition: `the word ${word}` }] }] });
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const until = async (test, what, ms = 60000) => {
    const start = Date.now();
    for (;;) {
      let value = null;
      try {
        value = test();
      } catch {}
      if (value) return value;
      if (Date.now() - start > ms) throw new Error(`timed out waiting for ${what}`);
      await sleep(150);
    }
  };
  const e2e = () => window.__e2e;
  const errors = [];
  addEventListener('error', (event) => errors.push(String(event.message)));
  addEventListener('unhandledrejection', (event) => errors.push(String(event.reason?.message ?? event.reason)));

  const tap = (el) => {
    const r = el.getBoundingClientRect();
    const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerdown', at));
    el.dispatchEvent(new PointerEvent('pointerup', at));
    el.dispatchEvent(new MouseEvent('click', at));
  };
  const button = (name, within) => e2e().button(name, within ?? document);
  const ROUNDS = 7;
  const popup = () => e2e().popup();
  const panelWord = () => popup()?.querySelector('.word-panel-low-word')?.textContent ?? null;
  const shown = (el) => el !== null && el.getBoundingClientRect().width > 0;

  /** From the press to the frame drawn after `check` comes true: a task posted from that frame runs once it is drawn. */
  const timed = (press, check, ms = 15000) =>
    new Promise((resolve, reject) => {
      const start = performance.now();
      press();
      const look = () => {
        if (check()) {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => resolve(Math.round(performance.now() - start));
          channel.port2.postMessage(0);
        } else if (performance.now() - start > ms) reject(new Error('no answer'));
        else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });

  /**
   * Gaps of more than STALL_MS in three clocks: the frames, the page's own timers, and a worker's timers, which run
   * whatever the page does. A gap in the worker's clock too is the Mac's pause, not the app's; one in the frames and the
   * page alone is the app's work; one in the frames alone is Safari's drawing.
   */
  const STALL_MS = 400;
  const BEAT_MS = 300;
  const stalls = [];
  nameLongWork();
  let doing = 'opening';
  function watchClocks() {
    const noted = (clock) => (gap) => gap > STALL_MS && stalls.push({ clock, gap: Math.round(gap), until: new Date().toISOString().slice(11, 23), doing });
    const [frames, page, worker] = ['frames', 'page', 'worker'].map(noted);
    let lastFrame = performance.now();
    const frame = () => {
      const now = performance.now();
      frames(now - lastFrame);
      lastFrame = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    let lastTick = performance.now();
    setInterval(() => {
      const now = performance.now();
      page(now - lastTick);
      lastTick = now;
    }, 50);
    setInterval(() => post('/probe/beat'), BEAT_MS);
    new Worker('/probe/clock.worker.js').onmessage = (event) => {
      if (event.data === 0) stalls.push({ clock: 'worker', started: true });
      else worker(event.data);
    };
  }

  /** Calls that make the browser lay the page out or read much at once, and the page's timers, noted when one is long. */
  function nameLongWork() {
    const LONG_MS = 200;
    const note = (what, ms, stack) => stalls.push({ clock: 'code', gap: Math.round(ms), until: new Date().toISOString().slice(11, 23), doing, what, stack });
    const timedCall = (what, call) =>
      function (...given) {
        const start = performance.now();
        try {
          return call.apply(this, given);
        } finally {
          const ms = performance.now() - start;
          if (ms > LONG_MS) note(what, ms, new Error().stack.split('\n').slice(1, 7).map((line) => line.replace(/https?:.*\/assets\//, '')).join(' < '));
        }
      };
    for (const [owner, names] of [[Element.prototype, ['getBoundingClientRect', 'getClientRects', 'querySelectorAll']], [Range.prototype, ['getBoundingClientRect', 'getClientRects']], [JSON, ['parse', 'stringify']], [Document.prototype, ['elementFromPoint', 'elementsFromPoint']]])
      for (const name of names) if (owner[name]) owner[name] = timedCall(name, owner[name]);
    for (const [owner, names] of [[HTMLElement.prototype, ['offsetHeight', 'offsetWidth', 'offsetTop']], [Element.prototype, ['scrollTop', 'scrollHeight', 'clientHeight', 'clientWidth']], [IDBRequest.prototype, ['result']]])
      for (const name of names) {
        const own = Object.getOwnPropertyDescriptor(owner, name);
        if (own?.get) Object.defineProperty(owner, name, { ...own, get: timedCall(name, own.get) });
      }
    for (const name of ['setTimeout', 'requestAnimationFrame']) {
      const given = window[name];
      window[name] = (work, ...rest) => given.call(window, typeof work === 'function' ? timedCall(`${name} ${String(work).slice(0, 160)}`, work) : work, ...rest);
    }
  }

  const times = {};
  async function measure(name, press, check) {
    doing = name;
    try {
      (times[name] ??= []).push(await timed(press, check));
    } catch (error) {
      errors.push(`${name}: ${error.message}`);
    }
    await sleep(1200);
  }

  const wordOnScreen = (nth) => e2e().words().filter((s) => e2e().inView(s) && s.dataset.level === '0' && s.getBoundingClientRect().top > 120 && s.getBoundingClientRect().bottom < innerHeight * 0.5)[nth];

  async function wordRound(round) {
    const word = wordOnScreen(round % 3) ?? e2e().words().find((s) => e2e().inView(s));
    await measure('tap a word', () => tap(word), () => panelWord() !== null);
    const marked = e2e().root().querySelector('.hl-pressed');
    const level = [...document.querySelectorAll('.hl-popup .level-band button[data-slides]')].find((b) => b.getAttribute('aria-pressed') !== 'true' && shown(b));
    await measure('give it a level', () => tap(level), () => marked.dataset.level !== '0');
    const before = panelWord();
    await measure('next word', () => tap(document.querySelector('.panel-nav-next')), () => panelWord() !== before);
    await measure('close the panel', () => tap(button('Close', popup())), () => popup() === null);
  }

  /** The time between frames while the page is moved a little in each, as a finger's scroll moves it. */
  async function scrollRound() {
    doing = 'scroll';
    const scroller = e2e().scroller();
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    let last = await frame();
    let longest = 0;
    for (let i = 0; i < 45; i++) {
      scroller.scrollTop += 14;
      const now = await frame();
      longest = Math.max(longest, now - last);
      last = now;
    }
    (times['scroll, longest frame'] ??= []).push(Math.round(longest));
    await sleep(1000);
  }

  async function vocabularyRound() {
    tap(wordOnScreen(1));
    await until(() => panelWord(), 'the word panel');
    await sleep(1200);
    await measure('open in Vocabulary', () => tap(e2e().button('Open in Vocabulary', popup(), true)), () => shown(button('Context', '#vocab-panel')));
    tap(e2e().button('Close vocabulary', '#vocab-panel', true));
    await until(() => !document.querySelector('#vocab-panel.open'), 'Vocabulary closed');
    await sleep(1000);
    if (popup()) tap(button('Close', popup()));
    await sleep(1000);
  }

  async function chapterRound() {
    const goOn = () => e2e().button('Go on to', e2e().root(), true);
    for (let i = 0; i < 12 && !goOn(); i++) {
      e2e().scroller().scrollTop = 1e9;
      await sleep(600);
    }
    const first = e2e().words()[0];
    await measure('next chapter', () => tap(goOn()), () => e2e().words().length > 0 && e2e().words()[0] !== first && !e2e().busy());
    await sleep(4000);
  }

  async function bookRound() {
    await measure('continue reading', () => tap(button('Continue reading')), () => e2e()?.words().length > 0 && !e2e().busy());
    await sleep(5000);
  }

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (step === null) {
      localStorage.clear();
      localStorage.setItem('hilight-first-hint', 'seen');
      localStorage.setItem(STEP_KEY, 'started');
      location.reload();
      return;
    }
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'start', ua: navigator.userAgent });
    // As a reader moving to a new device: Restore from backup, Add from this backup, Continue reading.
    const input = await until(() => document.querySelector('.start-back .backup-open-input'), 'Restore from backup');
    const blob = await (await fetch('/probe/files/' + encodeURIComponent('HiLight words, full reader.json'))).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'HiLight words, full reader.json', { type: 'application/json' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    (await until(() => button('Add from this backup'), 'Add from this backup', 20000)).click();
    await until(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), 'the backup added', 60000);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(1500);
    await until(() => button('Continue reading'), 'Continue reading', 20000);
    watchClocks();
    await bookRound();
    document.querySelector('dialog.before-page .frame-close')?.click();
    // The chapter is marked and laid out for some seconds after it opens: measured once that is over.
    await sleep(20000);
    for (let round = 0; round < ROUNDS; round++) {
      await wordRound(round);
      await scrollRound();
    }
    for (let round = 0; round < ROUNDS; round++) await vocabularyRound();
    for (let round = 0; round < 3; round++) await chapterRound();
    for (const [step, all] of Object.entries(times)) {
      const sorted = all.toSorted((a, b) => a - b);
      await post('/probe/report', { step, middle: sorted[Math.floor(sorted.length / 2)], slowest: sorted.at(-1), all });
    }
    for (const stall of stalls) await post('/probe/report', { step: 'stall', ...stall });
    await post('/probe/beat?last=1');
    await post('/probe/report', { step: 'done', errors: errors.splice(0) });
  }

  run().catch((error) => post('/probe/report', { step: 'error', error: String(error?.stack ?? error), times, errors }));
})();
