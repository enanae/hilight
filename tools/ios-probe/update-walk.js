// A reader's update to a new version in the iPhone's own Safari (24 Dec 2026, before version 2.4.0): the version that is
// live first (dist-before/, the run's `from`), then the new one (dist/). On the live version the long-book reader of
// e2e/fixtures/long-books.mjs is restored (a book of about a million characters and 30,000 saved words), the book is
// opened and scrolled on, and a word is given another level. The new version is put on the site and Safari is closed and
// opened again (the server does it). On the new version: the same place, the same levels and every saved word are looked
// for, Next word is pressed 20 times, a word is given another level, Vocabulary is opened. Safari is closed and opened
// once more, and everything is looked for again. Run with the iphone-probe workflow (probe update-walk.js, pack ar for
// an Arabic book). Runs in the page.
(() => {
  const STEP_KEY = 'hilight-probe-update-walk';
  const BEFORE_KEY = 'hilight-probe-before';
  const CLOSINGS_KEY = 'hilight-probe-closings';
  const LANGUAGE = (new URLSearchParams(location.search).get('pack') ?? 'ar').split('-')[0];
  const MOST_CLOSINGS = 4;
  const NEXT_WORDS = 20;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const until = async (test, what, ms = 60000) => {
    const start = Date.now();
    for (;;) {
      let value = null;
      try {
        value = await test();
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
  const t0 = performance.now();
  const build = () => document.querySelector('meta[name="build"]')?.content ?? null;
  const report = (step, extra = {}) =>
    post('/probe/report', {
      step,
      build: build(),
      seconds: Math.round((performance.now() - t0) / 1000),
      messages: [...document.querySelectorAll('.message-line-text')].map((m) => m.textContent.trim()),
      errors: errors.splice(0),
      ...extra,
    });
  const shot = async (name) => {
    // The simulator draws some seconds behind the page.
    await sleep(6000);
    await post(`/probe/shot?name=${name}`);
  };
  const tap = (el) => {
    const r = el.getClientRects()[0];
    const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerdown', at));
    el.dispatchEvent(new PointerEvent('pointerup', at));
    el.dispatchEvent(new MouseEvent('click', at));
  };
  const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text) && b.getClientRects().length > 0);

  // --- What the reader has -------------------------------------------------------------------------------------------

  /** Every saved word and its level, read from the device's own storage and not from the app. */
  const savedWords = async () => {
    const db = await new Promise((done, failed) => {
      const request = indexedDB.open('hilight-vocab');
      request.onsuccess = () => done(request.result);
      request.onerror = () => failed(request.error);
    });
    const store = db.transaction('words').objectStore('words');
    const read = (request) => new Promise((done) => (request.onsuccess = () => done(request.result)));
    const [keys, rows] = await Promise.all([read(store.getAllKeys()), read(store.getAll())]);
    db.close();
    return Object.fromEntries(keys.map((key, i) => [JSON.stringify(key), rows[i]?.level ?? rows[i]]));
  };
  const onScreen = () => e2e().words().filter((word) => e2e().inView(word));
  const levelOf = (word) => word.dataset.level ?? '0';
  const place = () => JSON.parse(localStorage.getItem('hilight-book-positions') ?? '[]').map((at) => `${at.sectionIndex}/${at.textOffset}`).join();
  const look = async () => ({ words: onScreen().map((word) => [word.textContent, levelOf(word)]), place: place(), saved: await savedWords() });

  /** What differs from the last look: the saved words lost or changed, the first words on screen, the levels shown. */
  const compared = (before, now) => {
    const names = Object.keys(before.saved);
    const lost = names.filter((name) => !(name in now.saved));
    const changed = names.filter((name) => name in now.saved && JSON.stringify(now.saved[name]) !== JSON.stringify(before.saved[name]));
    const shownNow = new Map(now.words);
    const otherLevels = before.words.filter(([word, level]) => shownNow.has(word) && shownNow.get(word) !== level);
    return {
      savedBefore: names.length,
      savedNow: Object.keys(now.saved).length,
      lost: lost.length,
      changed: changed.length,
      // Spellings saved apart are joined under their dictionary form once its page is read: gone here, but in `added`,
      // or `changed`, with the level the reader set last. A word is lost only when no word stands for it.
      lostWords: lost.slice(0, 12).map((name) => `${name} ${before.saved[name]}`),
      changedWords: changed.slice(0, 12).map((name) => `${name} ${before.saved[name]}>${now.saved[name]}`),
      added: Object.keys(now.saved).filter((name) => !(name in before.saved)).slice(0, 12).map((name) => `${name} ${now.saved[name]}`),
      samePlace: before.words.slice(0, 5).join() === now.words.slice(0, 5).join(),
      placeBefore: before.place,
      placeNow: now.place,
      firstWords: now.words.slice(0, 5).map(([word]) => word).join(' '),
      wordsCompared: before.words.filter(([word]) => shownNow.has(word)).length,
      otherLevels: otherLevels.map(([word, level]) => `${word} ${level}>${shownNow.get(word)}`),
    };
  };

  // --- What the reader does ------------------------------------------------------------------------------------------

  /** The book as the reader left it: opened by itself, or with Continue reading. */
  const openBook = async () => {
    const started = performance.now();
    await until(() => e2e()?.words?.().length > 0 || button('Continue reading'), 'the book or the start page', 120000);
    if (e2e().words().length === 0) button('Continue reading').click();
    await until(() => e2e().words().length > 0 && !e2e().busy(), 'the book open', 300000);
    await until(() => !document.querySelector('.hl-loading-overlay.first:not(.lifting), .language-pack-progress, [data-hl-finishing]'), 'the book ready', 300000);
    const seconds = Math.round((performance.now() - started) / 1000);
    await sleep(15000);
    return seconds;
  };
  const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const panelWord = () => e2e().popup()?.querySelector('.word-panel-low-word')?.textContent ?? null;
  /**
   * Presses the word on screen at this place in the list and gives it Known, or Learning when it is Known already. A name
   * or a grammar word gets no level (its level buttons are switched off): the word after it is taken, and `skipped` tells.
   */
  const giveLevel = async (index, skipped = []) => {
    const word = onScreen().filter((w) => w.textContent.length > 2 && w.getBoundingClientRect().top > 120)[index];
    const text = word.textContent;
    const was = levelOf(word);
    tap(word);
    await until(() => e2e().popup()?.querySelector('.level-band') && !e2e().popup().textContent.includes('Looking up'), 'the word panel', 30000);
    await sleep(1000);
    const known = e2e().button('Known', '.hl-popup .level-band', true);
    if (!known && e2e().popup().textContent.includes('don’t get a level')) {
      escape();
      await sleep(1500);
      return giveLevel(index + 1, [...skipped, text]);
    }
    if (!known) throw new Error(`no Known button for ${text}: ${e2e().popup().textContent.slice(0, 200)}`);
    const level = known.getAttribute('aria-pressed') === 'true' || known.getAttribute('aria-checked') === 'true' ? 'Learning' : 'Known';
    e2e().button(level, '.hl-popup .level-band', true).click();
    await sleep(2000);
    escape();
    await sleep(1500);
    return { word: text, skipped, level, was, now: e2e().words().filter((w) => w.textContent === text).map(levelOf)[0] };
  };
  const nextWords = async () => {
    tap(onScreen().filter((w) => w.textContent.length > 2 && w.getBoundingClientRect().top > 120)[0]);
    await until(() => panelWord(), 'the word panel', 30000);
    const seen = [panelWord()];
    const waits = [];
    for (let i = 0; i < NEXT_WORDS; i++) {
      const next = [...document.querySelectorAll('.panel-nav-next')].find((b) => b.getBoundingClientRect().width > 0);
      if (!next) break;
      const before = e2e().root().querySelector('.hl-pressed');
      const pressed = performance.now();
      tap(next);
      await until(() => e2e().root().querySelector('.hl-pressed') !== before, 'the next word', 10000);
      waits.push(Math.round(performance.now() - pressed));
      await sleep(1000);
      seen.push(panelWord());
    }
    await shot('next-word');
    escape();
    await sleep(1000);
    return { pressed: waits.length, words: seen.join(' '), slowestMs: Math.max(...waits) };
  };
  const openVocabulary = async () => {
    e2e().button('Menu', '#footline').click();
    await until(() => document.querySelector('#desk'), 'the menu', 15000);
    await sleep(800);
    const pressed = performance.now();
    e2e().button('Vocabulary', '#desk').click();
    await until(() => document.querySelector('#vocab-panel.open')?.querySelectorAll('button').length > 5, 'Vocabulary', 60000);
    const ms = Math.round(performance.now() - pressed);
    await shot('vocabulary');
    return { ms, text: document.querySelector('#vocab-panel').innerText.replace(/\s+/g, ' ').slice(0, 300) };
  };
  /** Keeps the look for the next page, lets the device write it, and has the server close and open Safari. */
  const closeSafari = async (step, look) => {
    if (look) localStorage.setItem(BEFORE_KEY, JSON.stringify(look));
    localStorage.setItem(STEP_KEY, step);
    await sleep(8000);
    await post(`/probe/close-safari?address=${encodeURIComponent(location.href)}`);
  };

  // --- The walk ------------------------------------------------------------------------------------------------------

  async function clearDevice() {
    localStorage.clear();
    for (const db of (await indexedDB.databases?.()) ?? []) {
      if (!db.name) continue;
      await new Promise((done) => {
        const request = indexedDB.deleteDatabase(db.name);
        request.onsuccess = request.onerror = request.onblocked = () => done();
      });
    }
    for (const key of await caches.keys()) await caches.delete(key);
    localStorage.setItem('hilight-sort-first-shown', JSON.stringify({ [LANGUAGE]: true }));
    if (['ko', 'ja', 'zh'].includes(LANGUAGE)) localStorage.setItem('hilight-analysers', JSON.stringify({ [LANGUAGE]: 'yes' }));
    localStorage.setItem(STEP_KEY, 'before');
    location.reload();
  }

  async function onTheVersionBefore() {
    await sleep(3000);
    await report('start-page', { ua: navigator.userAgent });
    const input = await until(() => document.querySelector('.start-back .backup-open-input'), 'Restore from backup');
    const blob = await (await fetch(`/probe/long-book.json?language=${LANGUAGE}&distinct=1`)).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], `long-${LANGUAGE}.json`, { type: 'application/json' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    (await until(() => button('Add from this backup'), 'the backup read', 300000)).click();
    await until(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), 'the backup added', 600000);
    escape();
    await sleep(1500);
    const openSeconds = await openBook();
    const scroller = document.querySelector('.epub-scroller');
    scroller.scrollTo(0, Math.round((scroller.scrollHeight - scroller.clientHeight) * 0.4));
    await sleep(4000);
    const marked = await giveLevel(3);
    await sleep(3000);
    const seen = await look();
    await report('before', { openSeconds, marked, saved: Object.keys(seen.saved).length, place: seen.place, firstWords: seen.words.slice(0, 5).map(([word]) => word).join(' ') });
    await shot('before');
    const { build: next } = await (await fetch('/probe/serve?version=now')).json();
    const registration = await until(() => navigator.serviceWorker.getRegistration(), 'the service worker', 120000);
    await until(() => navigator.serviceWorker.controller || registration.active, 'the service worker started', 120000);
    await registration.update();
    await until(() => registration.waiting, 'the new version downloaded', 300000);
    localStorage.setItem('hilight-probe-next-build', next);
    await report('new-version-downloaded', { next, controlled: Boolean(navigator.serviceWorker.controller) });
    await closeSafari('updated', seen);
  }

  /** A page that still runs the version before is closed again, as a reader closes it another day. */
  async function stillTheVersionBefore() {
    if (build() === localStorage.getItem('hilight-probe-next-build')) return false;
    const closings = Number(localStorage.getItem(CLOSINGS_KEY) ?? '1');
    await report('still-the-version-before', { closings });
    if (closings >= MOST_CLOSINGS) throw new Error('the new version never started');
    localStorage.setItem(CLOSINGS_KEY, String(closings + 1));
    await closeSafari('updated');
    return true;
  }

  async function onTheNewVersion() {
    if (await stillTheVersionBefore()) return;
    const openSeconds = await openBook();
    await report('updated', { openSeconds, ...compared(JSON.parse(localStorage.getItem(BEFORE_KEY)), await look()) });
    await shot('updated');
    await report('next-word', await nextWords());
    await report('level', await giveLevel(5));
    await report('vocabulary', await openVocabulary());
    escape();
    await sleep(1500);
    if (document.querySelector('#vocab-panel.open')) e2e().button('Close', '#footline')?.click();
    await sleep(3000);
    await closeSafari('reopened', await look());
  }

  async function openedAgain() {
    const openSeconds = await openBook();
    await report('reopened', { openSeconds, ...compared(JSON.parse(localStorage.getItem(BEFORE_KEY)), await look()) });
    await shot('reopened');
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'done' });
  }

  const WALK = { before: onTheVersionBefore, updated: onTheNewVersion, reopened: openedAgain, done: () => {} };
  const run = async () => {
    const step = localStorage.getItem(STEP_KEY);
    // A page that starts over in the middle of a step was closed by iOS or reloaded: said, never walked again.
    if (step?.endsWith(' started')) {
      localStorage.setItem(STEP_KEY, 'done');
      throw new Error(`the page started again during: ${step}`);
    }
    if (step === null) return clearDevice();
    if (step !== 'done') localStorage.setItem(STEP_KEY, `${step} started`);
    return WALK[step]();
  };
  addEventListener('load', () => run().catch((error) => report('error', { error: String(error), stack: error.stack })));
})();
