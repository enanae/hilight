// A reader's steps in Chrome on an Android phone or tablet (thread "Make HiLight smooth on less tested devices",
// 24 Dec 2026), with real taps, swipes, typing and the Back button (android.mjs). The e2e well-used reader's book is
// opened, then: flings through the text, a tap on a word, Next word, Back to close the panel, a word held to select a
// phrase, Vocabulary searched with the keyboard up, Back out of it, and the device turned with a word open and back.
// Run with the iphone-probe workflow and "device": "AndroidPhone" or "AndroidTablet" (docs/iphone-probe.md).
(() => {
  const STEP_KEY = 'hilight-probe-android-walk';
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
      await sleep(100);
    }
  };
  const e2e = () => window.__e2e;
  const errors = [];
  addEventListener('error', (event) => errors.push(String(event.message)));
  addEventListener('unhandledrejection', (event) => errors.push(String(event.reason?.message ?? event.reason)));

  /** The sheet findThePage lays over the page, while it is there: its tap is kept from the app, which would close an open panel. */
  let sheet = null;
  for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click'])
    addEventListener(type, (event) => {
      if (!sheet) return;
      event.stopImmediatePropagation();
      if (type === 'pointerdown') sheet.dispatchEvent(new CustomEvent('found', { detail: { x: event.clientX, y: event.clientY } }));
    }, { capture: true });

  /** Where the page stands on the device's screen, in the screen's pixels: found with one tap on a sheet laid over everything. */
  let origin = { x: 0, y: 0 };
  async function findThePage() {
    sheet = Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;z-index:99999;background:#fff' });
    document.documentElement.append(sheet);
    const at = { x: Math.round(screen.width * devicePixelRatio * 0.5), y: Math.round(screen.height * devicePixelRatio * 0.5) };
    const touched = new Promise((r) => sheet.addEventListener('found', (event) => r(event.detail), { once: true }));
    // A window of Android or Chrome over the page takes the first tap: its picture is kept, and the tap made again.
    let page = null;
    for (let i = 1; i <= 4 && !page; i++) {
      await input({ do: 'tap', ...at });
      page = await Promise.race([touched, sleep(6000).then(() => null)]);
      if (!page) await post(`/probe/shot?name=tap-missed-${i}`);
    }
    await sleep(500);
    sheet.remove();
    sheet = null;
    if (!page) throw new Error('the tap never reached the page');
    origin = { x: at.x - page.x * devicePixelRatio, y: at.y - page.y * devicePixelRatio };
  }
  const input = (what) => post(`/probe/input?${new URLSearchParams(what)}`);
  const onScreen = ({ x, y }) => ({ x: origin.x + x * devicePixelRatio, y: origin.y + y * devicePixelRatio });
  const middle = (el) => {
    const box = el.getBoundingClientRect();
    return onScreen({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  };
  const tap = (el) => input({ do: 'tap', ...middle(el) });
  const key = (name) => input({ do: 'key', key: name });
  const popup = () => document.querySelector('.hl-popup');
  const panelWord = () => popup()?.querySelector('.word-panel-low-word')?.textContent ?? null;
  const place = () => e2e().words().indexOf(e2e().firstVisible());

  async function report(step, more = {}) {
    const view = window.visualViewport;
    await post('/probe/report', { step, window: [innerWidth, innerHeight], seen: [Math.round(view.width), Math.round(view.height)], firstWord: place(), panelWord: panelWord(), ...more, errors: errors.splice(0) });
    await sleep(1500);
    await post(`/probe/shot?name=${step}`);
  }

  /** The time from the finger's press to what it brings, by the frame that shows it. */
  async function pressed(el, shows, what) {
    let at = null;
    addEventListener('pointerdown', () => (at ??= performance.now()), { once: true, capture: true });
    await tap(el);
    await until(shows, what, 20000);
    await new Promise(requestAnimationFrame);
    return at === null ? null : Math.round(performance.now() - at);
  }

  async function fling() {
    const gaps = [];
    let last = performance.now();
    let on = true;
    const frame = (now) => {
      gaps.push(now - last);
      last = now;
      if (on) requestAnimationFrame(frame);
    };
    const from = onScreen({ x: innerWidth / 2, y: innerHeight * 0.75 });
    const to = onScreen({ x: innerWidth / 2, y: innerHeight * 0.25 });
    requestAnimationFrame(frame);
    for (let i = 0; i < 4; i++) {
      await input({ do: 'swipe', x: from.x, y: from.y, x2: to.x, y2: to.y, ms: 120 });
      await sleep(900);
    }
    on = false;
    gaps.sort((a, b) => a - b);
    return { frames: gaps.length, middleMs: Math.round(gaps[gaps.length >> 1]), slowestMs: Math.round(gaps.at(-1)), over100ms: gaps.filter((ms) => ms > 100).length };
  }

  async function openTheBook() {
    const file = await until(() => document.querySelector('.start-back .backup-open-input'), 'Restore from backup');
    const name = 'HiLight words, full reader.json';
    const blob = await (await fetch(`/probe/files/${encodeURIComponent(name)}`)).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], name, { type: 'application/json' }));
    file.files = transfer.files;
    file.dispatchEvent(new Event('change', { bubbles: true }));
    (await until(() => e2e().button('Add from this backup'), 'Add from this backup')).click();
    await until(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), 'the backup added');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(1500);
    (await until(() => e2e().button('Continue reading'), 'Continue reading')).click();
    await until(() => e2e().words().length > 0 && !e2e().busy(), 'the book open', 120000);
    await sleep(10000);
    for (let i = 0; i < 3; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(1000);
  }

  /** An Unknown word around the middle of the page. */
  const aWord = () => {
    const words = e2e().words().filter((word) => e2e().inView(word) && word.dataset.level === '0' && word.textContent.length > 4 && word.getClientRects().length === 1);
    return words[words.length >> 1];
  };

  async function run() {
    if (localStorage.getItem(STEP_KEY)) return;
    localStorage.clear();
    localStorage.setItem('hilight-first-hint', 'seen');
    localStorage.setItem(STEP_KEY, 'started');
    await post('/probe/report', { step: 'start', ua: navigator.userAgent, window: [innerWidth, innerHeight], screen: [screen.width, screen.height, devicePixelRatio] });
    await openTheBook();
    await findThePage();
    await report('reading', { origin });
    await report('after-flings', await fling());

    await report('word', { ms: await pressed(aWord(), popup, 'the word panel') });
    const was = panelWord();
    await report('next-word', { ms: await pressed(document.querySelector('.panel-nav-next'), () => panelWord() !== was, 'the next word') });
    const before = place();
    await post('/probe/turn');
    await sleep(6000);
    await findThePage();
    await report('word-turned', { wasFirst: before, panelOpen: popup() !== null });
    await post('/probe/turn');
    await sleep(6000);
    await findThePage();
    await report('word-turned-back', { wasFirst: before });
    // With nothing open, Back leaves Chrome, and the walk would end there.
    if (!popup()) throw new Error('the word panel is closed after the turns');
    await key('back');
    await sleep(2500);
    await report('back-closes-the-panel', { panelOpen: popup() !== null, stillReading: e2e().words().length > 0 });

    await input({ do: 'hold', ...middle(aWord()), ms: 900 });
    await sleep(2500);
    await report('word-held', { browserSelection: String(getSelection()), panelOpen: popup() !== null });
    if (popup()) await key('back');
    await sleep(2500);

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true }));
    const search = await until(() => document.querySelector('#vocab-panel.open input[type="search"], #vocab-panel.open input[type="text"], #vocab-panel.open input:not([type])'), 'the search in Vocabulary', 15000);
    await sleep(1500);
    const tall = visualViewport.height;
    await tap(search);
    await sleep(4000);
    const box = () => search.getBoundingClientRect();
    await report('vocabulary-keyboard', { keyboardTook: Math.round(tall - visualViewport.height), searchBox: [Math.round(box().top), Math.round(box().bottom)], searchInView: box().top >= 0 && box().bottom <= visualViewport.height + visualViewport.offsetTop });
    await input({ do: 'text', text: 'ca' });
    await sleep(2500);
    await report('vocabulary-typed', { value: search.value, searchInView: box().top >= 0 && box().bottom <= visualViewport.height + visualViewport.offsetTop });
    for (let i = 1; i <= 3; i++) {
      await key('back');
      await sleep(2500);
      await report(`back-from-vocabulary-${i}`, { open: document.querySelector('#vocab-panel.open') !== null, stillReading: e2e().words().length > 0 });
      if (!document.querySelector('#vocab-panel.open')) break;
    }
    await post('/probe/report', { step: 'done' });
  }

  addEventListener('load', () => run().catch((error) => post('/probe/shot?name=error').then(() => post('/probe/report', { step: 'error', error: String(error?.stack ?? error), errors }))));
})();
