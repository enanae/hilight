// A brand-new reader's first session in the iPhone's own Safari (break test, 17 Dec 2026): an empty device, the start
// page, the free Spanish book, Before you start, the title page, a word tapped and marked, Next word, a reload, and
// the book again. Run with the iphone-probe workflow: -f inputs[probe]=first-session.js. Runs in the app's page.
(() => {
  const STEP_KEY = 'hilight-probe-first-session';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const until = async (test, what, ms = 30000) => {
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
  const state = (step) => ({
    step,
    viewport: [innerWidth, innerHeight, devicePixelRatio],
    scrollW: document.documentElement.scrollWidth,
    messages: [...document.querySelectorAll('.message-line-text')].map((m) => m.textContent.trim()),
    dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.className),
    words: e2e()?.words?.().length ?? null,
    popup: e2e()?.popup?.() ? e2e().popup().textContent.slice(0, 80) : null,
    errors: errors.splice(0),
  });
  // The simulator on a hosted Mac draws seconds behind the page: the picture waits for it.
  const report = async (step, extra = {}) => {
    await post('/probe/report', { ...state(step), ...extra });
    await sleep(6000);
    await post(`/probe/shot?name=${step}`);
  };
  const tap = (el) => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    // What a finger at the middle would touch: a message lying over the button takes the tap, as on a phone.
    const hit = (el.getRootNode().elementFromPoint?.(x, y) ?? document.elementFromPoint(x, y)) || el;
    const at = { clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true };
    hit.dispatchEvent(new PointerEvent('pointerdown', at));
    hit.dispatchEvent(new PointerEvent('pointerup', at));
    hit.dispatchEvent(new MouseEvent('click', at));
    return hit === el || el.contains(hit);
  };
  const button = (text, root = document) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text) && b.getClientRects().length > 0);

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (step === null) {
      // An empty device: nothing stored, nothing kept by the service worker.
      localStorage.clear();
      for (const db of (await indexedDB.databases?.()) ?? []) if (db.name) indexedDB.deleteDatabase(db.name);
      for (const key of await caches.keys()) await caches.delete(key);
      localStorage.setItem(STEP_KEY, 'start');
      location.reload();
      return;
    }
    if (step === 'reload') {
      localStorage.setItem(STEP_KEY, 'done');
      const t0 = performance.now();
      await until(() => e2e()?.words?.().length > 0 && !e2e().busy(), 'the book after the reload');
      await report('after-reload', { ms: Math.round(performance.now() - t0), ua: navigator.userAgent });
      await post('/probe/report', { step: 'done' });
      return;
    }
    localStorage.setItem(STEP_KEY, 'reload');
    await post('/probe/report', { step: 'start', ua: navigator.userAgent });
    const pill = await until(() => document.querySelector('[aria-label^="Language you are learning"]'), 'the start page');
    await report('start-page');
    pill.click();
    const spanish = await until(() => [...document.querySelectorAll('.ink-menu button, .ink-menu [role^=menuitem]')].find((x) => x.textContent.trim().startsWith('Spanish')), 'the language menu');
    await report('language-menu');
    spanish.click();
    await until(() => pill.textContent.includes('Spanish'), 'Spanish chosen');
    const start = await until(() => button('Start with this book'), 'Start with this book');
    // Twice, fast, as an impatient first tap does.
    const reached = tap(start);
    tap(start);
    await post('/probe/report', { step: 'start-tapped', reached });
    await until(() => document.querySelector('dialog.before-page[open]'), 'Before you start');
    await report('before-you-start');
    tap(await until(() => button('New to', document.querySelector('dialog.before-page[open]')), 'New to Spanish'));
    await sleep(500);
    tap(await until(() => { const b = document.querySelector('dialog.before-page .before-open'); return b && !b.disabled && b; }, 'Open the book'));
    const title = () => e2e().root()?.querySelector('.hl-lead-row')?.shadowRoot?.querySelector('.hl-title-page-start');
    await until(title, 'the title page');
    await report('title-page');
    tap(title());
    await until(() => !title() && e2e().words().length > 0 && !e2e().busy(), 'the first chapter');
    await report('first-chapter');
    const word = e2e().words().find((w) => e2e().inView(w) && w.textContent.length > 3);
    tap(word);
    await until(() => e2e().popup(), 'the word panel', 8000).catch(() => null);
    await sleep(1500);
    await report('word-panel', { word: word.textContent });
    const learning = [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => /Learning/.test(b.getAttribute('aria-label') ?? b.textContent));
    if (learning) tap(learning);
    await sleep(1500);
    await report('after-a-mark', { counts: e2e().counts?.() });
    const next = document.querySelector('.panel-nav-next');
    if (next) for (let i = 0; i < 4; i++) {
      tap(next);
      await sleep(120);
    }
    await sleep(1500);
    await report('after-next-word');
    // Turned sideways mid-step is not possible from the page; a reload is.
    await sleep(1500);
    location.reload();
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack, ...state('error') })));
})();
