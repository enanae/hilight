// What the actions readers use most cost in a short chapter and in a long one of the same book, in the iPhone's own
// Safari (thread "Remove lag from Next and Previous word", 22 Dec 2026): the e2e book large.epub, whose first chapter
// ("Uno") is short and whose second ("La parte larga") holds about 30,000 words. In each chapter, once it has been
// open for a while: tap a word, mark a level, close the panel, and Next word. Each time runs from the press to the
// frame drawn after the answer shows. Reports the middle and the slowest time of each, per chapter.
// Run with the iphone-probe workflow (probe chapter-cost.js). Runs in the page.
(() => {
  const STEP_KEY = 'hilight-probe-chapter-cost';
  const REPEATS = 6;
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

  /** From the press to the frame drawn after `check` comes true (a task posted from that frame runs after it is drawn). */
  const timeIt = (act, check, ms = 10000) =>
    new Promise((resolve) => {
      const t = performance.now();
      act();
      const frame = () => {
        let ok = false;
        try {
          ok = check();
        } catch {}
        if (ok) {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => resolve(Math.round(performance.now() - t));
          channel.port2.postMessage(0);
          return;
        }
        if (performance.now() - t > ms) return resolve(null);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });

  const wordsOnScreen = () => e2e().words().filter((s) => e2e().inView(s) && s.textContent.length > 2 && s.getBoundingClientRect().top > 80 && s.getBoundingClientRect().bottom < innerHeight * 0.55);
  const popupOpen = () => e2e().popup()?.querySelector('.word-panel-low-word, .hl-card-word, [class*="word"]') != null;
  const panelWord = () => e2e().popup()?.querySelector('.word-panel-low-word')?.textContent ?? null;

  async function closePanel() {
    if (!e2e().popup()) return;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await until(() => !e2e().popup(), 'the panel closed', 5000).catch(() => {});
    await sleep(500);
  }

  async function measure(chapter) {
    const times = { tap: [], mark: [], close: [], next: [] };
    for (let k = 0; k < REPEATS; k++) {
      let words = wordsOnScreen();
      if (words.length < 4) {
        e2e().scroller().scrollBy(0, -innerHeight * 0.4);
        await sleep(1500);
        words = wordsOnScreen();
      }
      const word = words[(k * 5) % Math.max(1, words.length)];
      if (!word) break;
      times.tap.push(await timeIt(() => tap(word), popupOpen));
      await sleep(1200);
      const pressed = e2e().root()?.querySelector('.hl-pressed');
      const level = pressed?.dataset.level;
      const levelButton = [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => b.getAttribute('aria-pressed') !== 'true' && b.getBoundingClientRect().width > 0);
      if (pressed && levelButton) {
        times.mark.push(await timeIt(() => tap(levelButton), () => pressed.dataset.level !== level));
        await sleep(1200);
      }
      // Marking moves on to the next word: the panel stays open.
      for (let i = 0; i < 3 && e2e().popup(); i++) {
        const next = document.querySelector('.panel-nav-next');
        if (!next) break;
        const before = panelWord();
        times.next.push(await timeIt(() => tap(next), () => panelWord() !== before));
        await sleep(900);
      }
      const close = [...document.querySelectorAll('button')].find((b) => /^close$/i.test((b.getAttribute('aria-label') || b.textContent || '').trim()) && b.getBoundingClientRect().width > 0);
      if (close && e2e().popup()) times.close.push(await timeIt(() => tap(close), () => e2e().popup() === null));
      await sleep(900);
      await closePanel();
    }
    const middle = (list) => {
      const done = list.filter((v) => v !== null).sort((a, b) => a - b);
      return { middle: done[Math.floor(done.length / 2)] ?? null, slowest: done[done.length - 1] ?? null, n: done.length, all: list };
    };
    await post('/probe/report', {
      step: `cost-${chapter}`,
      words: e2e().words().length,
      elements: e2e().root()?.querySelectorAll('*').length,
      tap: middle(times.tap),
      mark: middle(times.mark),
      next: middle(times.next),
      close: middle(times.close),
      errors: errors.splice(0),
    });
  }

  function stretch(screens) {
    const scroller = e2e().scroller();
    const box = scroller.getBoundingClientRect();
    const reach = screens * box.height;
    const far = [...e2e().root().querySelectorAll('p')].filter((p) => {
      const r = p.getBoundingClientRect();
      return r.bottom < box.top - reach || r.top > box.bottom + reach;
    });
    const heights = new Map(far.map((p) => [p, p.getBoundingClientRect().height + parseFloat(getComputedStyle(p).marginTop) + parseFloat(getComputedStyle(p).marginBottom)]));
    const top = scroller.scrollTop;
    let runs = 0;
    for (let i = 0; i < far.length; ) {
      const first = far[i];
      let height = 0;
      let j = i;
      while (j < far.length && (j === i || far[j].previousElementSibling === far[j - 1])) height += heights.get(far[j++]);
      const spacer = document.createElement('div');
      spacer.style.height = `${height}px`;
      spacer.dataset.hlStretch = '';
      first.before(spacer);
      for (let k = i; k < j; k++) far[k].setAttribute('data-hl-later', '');
      runs++;
      i = j;
    }
    const moved = scroller.scrollTop - top;
    return { held: far.length, of: e2e().root().querySelectorAll('p').length, runs, moved };
  }

  async function goTo(chapter) {
    (await until(() => button('Menu', '#footline'), 'the Menu button')).click();
    await until(() => document.querySelector('#desk'), 'the desk');
    (await until(() => button('Contents', '#desk'), 'Contents')).click();
    await until(() => document.querySelector('#toc-panel.open'), 'Contents open');
    (await until(() => button(chapter, '#toc-panel'), chapter)).click();
    await until(() => !e2e().busy() && !document.querySelector('#toc-panel.open'), `${chapter} shown`, 60000).catch(async () => {
      button('Close', '#footline')?.click();
      await sleep(1000);
    });
  }

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (step === null) {
      localStorage.clear();
      localStorage.setItem('hilight-first-hint', 'seen');
      localStorage.setItem('hilight-title-page', 'off');
      localStorage.setItem(STEP_KEY, 'started');
      location.reload();
      return;
    }
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'start', ua: navigator.userAgent });
    const input = await until(() => document.querySelector('input[type="file"][accept*=".epub"]'), 'the file input');
    const blob = await (await fetch('/probe/files/large.epub')).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'large.epub'));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await until(() => e2e()?.words().length > 0 && !e2e().busy(), 'the book open', 120000);
    // The page that comes before a first book (its setup) is closed: the reading screen is what is measured.
    await sleep(3000);
    document.querySelector('dialog.before-page .frame-close')?.click();
    await sleep(6000);
    await measure('short');
    await goTo('La parte larga');
    await post('/probe/report', { step: 'in-long', words: e2e().words().length });
    // The chapter's first visit draws it for several seconds: measured once that is over, as on a later visit.
    await sleep(30000);
    await measure('long');
    // A test of the design in the report (part 3): the paragraphs more than STRETCH_SCREENS screens from the one on
    // screen are taken out of the layout, each run of them standing in as one empty block of its height. The text
    // stays in the page, so nothing else changes: what is left is what layout alone costs.
    await post('/probe/report', { step: 'stretch', ...stretch(12) });
    await sleep(5000);
    await measure('long-stretch');
    await post('/probe/report', { step: 'done' });
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack, errors })));
})();
