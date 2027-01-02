// Next word for a well-used reader in the iPhone's own Safari (thread "Remove lag from Next and Previous word",
// 22 Dec 2026; Ane: Next word does not feel instant in her Spanish novel with a big vocabulary). The e2e well-used
// reader (fixtures/full-book.mjs: a full-size Spanish novel and about 4,000 saved words) is restored from its
// backup and the book opened where the reader left it. Each Next press is timed from the press to the frame drawn
// after (1) the highlight moved to the next word, (2) the panel shows it, (3) its definition shows. The book's words
// are made up, so Wiktionary is answered in the page as in e2e/step-lag-probe.e2e.mjs: a short entry for every word,
// after LATENCY_MS, as over a phone's network. Passes: at reading pace with definitions not yet on the device,
// back over the same words (now saved), on at reading pace over saved words, then quick presses on new words and
// back. Run with the iphone-probe workflow (probe next-word.js). Runs in the page.
(() => {
  const STEP_KEY = 'hilight-probe-next-word';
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
  const popup = () => document.querySelector('.hl-popup');
  const panelWord = () => popup()?.querySelector('.word-panel-low-word')?.textContent ?? null;
  const gloss = () => popup()?.querySelector('.word-panel-low-gloss:not(:has(.hl-wait-words))') != null;
  const pressedWord = () => e2e().root()?.querySelector('.hl-pressed') ?? null;
  const navButton = (dir) => [...document.querySelectorAll(dir === 1 ? '.panel-nav-next' : '.panel-nav-prev')].find((b) => b.getBoundingClientRect().width > 0);

  /**
   * Every frame: for each press waiting, whether the highlight moved off the word pressed before and whether the panel
   * shows another word, and when the definition shows. Each time is taken in a task posted from the frame that drew it.
   */
  const presses = [];
  const after = (fn) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => fn(performance.now());
    channel.port2.postMessage(0);
  };
  const watch = () => {
    const lit = pressedWord();
    const word = panelWord();
    const hasGloss = gloss();
    for (const p of presses) {
      if (p.lit === null && !p.litSeen && lit && lit !== p.was) {
        p.litSeen = true;
        after((now) => (p.lit = now - p.t));
      }
      if (p.panel === null && !p.panelSeen && word !== null && word !== p.before) {
        p.panelSeen = true;
        p.word = word;
        after((now) => (p.panel = now - p.t));
      }
      if (p.def === null && !p.defSeen && p.panelSeen && word === p.word && hasGloss) {
        p.defSeen = true;
        after((now) => (p.def = now - p.t));
      }
      // Moved on before the definition showed: it never showed for this word.
      if (p.panelSeen && word !== p.word) p.gone = true;
    }
    requestAnimationFrame(watch);
  };

  const press = (dir) => {
    const b = navButton(dir);
    if (!b) return false;
    presses.push({ t: performance.now(), was: pressedWord(), before: panelWord(), lit: null, panel: null, def: null });
    tap(b);
    return true;
  };

  const sorted = (list) => list.filter((v) => v !== null).sort((a, b) => a - b);
  const summary = (list) => {
    const done = sorted(list);
    return { middle: done.length ? Math.round(done[Math.floor(done.length / 2)]) : null, slowest: done.length ? Math.round(done[done.length - 1]) : null, n: list.length, missing: list.length - done.length };
  };

  async function pass(name, count, gap, dir = 1) {
    const from = presses.length;
    for (let i = 0; i < count; i++) {
      if (!press(dir)) break;
      await sleep(gap);
    }
    await sleep(3000);
    const mine = presses.slice(from);
    await post('/probe/report', {
      step: name,
      gapMs: gap,
      highlight: summary(mine.map((p) => p.lit)),
      panel: summary(mine.map((p) => p.panel)),
      definition: summary(mine.map((p) => p.def)),
      last: mine.length ? { highlight: Math.round(mine.at(-1).lit ?? -1), panel: Math.round(mine.at(-1).panel ?? -1), definition: Math.round(mine.at(-1).def ?? -1) } : null,
      each: mine.map((p) => `${Math.round(p.lit ?? -1)}/${Math.round(p.panel ?? -1)}/${Math.round(p.def ?? -1)}`).join(' '),
      errors: errors.splice(0),
    });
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
    (await until(() => button('Continue reading'), 'Continue reading', 20000)).click();
    await until(() => e2e()?.words().length > 0 && !e2e().busy(), 'the book open', 120000);
    await sleep(3000);
    document.querySelector('dialog.before-page .frame-close')?.click();
    // The chapter is marked and laid out for some seconds after it opens: measured once that is over.
    await sleep(20000);
    await post('/probe/report', { step: 'open', words: e2e().words().length, saved: e2e().root()?.querySelectorAll('.hl-word[data-level]').length ?? null });
    const word = e2e()
      .words()
      .filter((s) => e2e().inView(s) && s.dataset.word && s.getBoundingClientRect().top > 120)[2];
    if (!word) throw new Error('no word on screen');
    tap(word);
    await until(() => panelWord(), 'the word panel', 20000);
    await sleep(3000);
    requestAnimationFrame(watch);
    await pass('reading pace, not saved', 12, 700);
    await pass('back, saved', 12, 700, -1);
    await pass('reading pace, saved', 12, 700);
    await pass('quick presses, not saved', 10, 120);
    await pass('quick presses back, saved', 10, 120, -1);
    await post('/probe/report', { step: 'done', errors: errors.splice(0) });
  }

  run().catch((error) => post('/probe/report', { step: 'failed', error: String(error?.stack ?? error), errors }));
})();
