// HiLight left for another page in the same tab and opened anew, in the iPhone's own Safari (thread "Make every button
// respond at once", 26 Dec 2026: the book stayed on "Opening the book", waiting for a save in the page Safari had kept
// frozen). At each visit a word is marked, or a note typed, and the page is scrolled on; HiLight is left at once, in one
// of the ways of WAYS, and opened anew. Every report says whether the book opened, and whether what was done just before
// leaving is there.
// Run with the iphone-probe workflow (probe leave-and-return.js, pack es-turns) and a version in `from`: that version
// makes all its visits first, then the one measured makes the same, on the same Mac. Runs in the page.
(() => {
  const STEP_KEY = 'hilight-probe-leave';
  const LEFT_KEY = 'hilight-probe-left';
  const FIRST_PORT = 4173;
  const OPENS_WITHIN_MS = 25000;
  const params = new URLSearchParams(location.search);
  const inTurns = params.get('pack')?.endsWith('-turns') ?? false;
  const isEarlierVersion = inTurns && Number(location.port) === FIRST_PORT;
  const version = isEarlierVersion ? 'earlier' : 'now';
  const isSecondTab = params.get('tab') === '2';
  /** What is done, then the way HiLight is left: for a page of another site or of its own, by Back, for another app (Safari is then closed), or in a second tab beside the first. */
  const ROUND = [
    ['word', 'other-site'],
    ['note', 'other-site'],
    ['word', 'own-site'],
    // Nothing is done before this one if the book stayed on "Opening the book" (run).
    ['word', 'other-site'],
    ['word', 'back'],
    ['note', 'other-site'],
    ['note', 'own-site'],
    ['word', 'other-site'],
    ['note', 'back'],
  ];
  /** Pack es-notes(-turns): only notes, each left at once for another site's page, where every version opens the book again. */
  const onlyNotes = params.get('pack')?.includes('-notes') ?? false;
  /** Pack es-notes-turns: the two versions take turns at every visit, and a note is left this long after its last key. */
  const LEFT_AFTER_MS = [0, 150, 300, 380, 400, 420, 450, 600];
  /** Pack es-notes-typing-turns: a key every so many ms until the page goes, so that no note is ever saved before. A busy Mac takes a second or more to go to the next page. */
  const typesUntilGone = params.get('pack')?.includes('-typing') ?? false;
  const KEY_EVERY_MS = 60;
  const everyOther = onlyNotes && inTurns;
  const OTHER_PORT = isEarlierVersion ? FIRST_PORT + 1 : FIRST_PORT;
  const RESULTS_KEY = 'hilight-probe-results';
  const WAYS = onlyNotes ? Array(40).fill(['note', 'other-site']) : [...ROUND, ...ROUND, ['word', 'app'], ['note', 'app'], ['word', 'tab'], ['word', 'other-site']];

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const until = async (test, what, ms = 20000) => {
    const start = Date.now();
    for (;;) {
      let value = null;
      try {
        value = await test();
      } catch {}
      if (value) return value;
      if (Date.now() - start > ms) throw new Error(`timed out waiting for ${what}`);
      await sleep(50);
    }
  };
  const e2e = () => window.__e2e;
  const errors = [];
  addEventListener('error', (event) => errors.push(String(event.message)));
  addEventListener('unhandledrejection', (event) => errors.push(`rejected: ${event.reason?.message ?? event.reason}`));
  const messages = () => [...document.querySelectorAll('.message-line-text, .action-toast')].map((m) => m.textContent.trim().slice(0, 160));
  const report = (step, data) => post('/probe/report', { step, version, ...data, messages: messages(), errors: errors.splice(0) });

  const tap = (el) => {
    const r = el.getBoundingClientRect();
    const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerdown', at));
    el.dispatchEvent(new PointerEvent('pointerup', at));
    el.dispatchEvent(new MouseEvent('click', at));
  };
  /** What the page that is left still did with the note, in order, for the next page's report. */
  const TRACE_KEY = 'hilight-probe-trace';
  let typedAt = 0;
  const trace = (what) => localStorage.setItem(TRACE_KEY, `${localStorage.getItem(TRACE_KEY) ?? ''} ${what}@${Math.round(performance.now() - typedAt)}`.trim());
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...given) {
    if (this.name === 'notes') {
      trace('put');
      for (const end of ['complete', 'abort']) this.transaction.addEventListener(end, () => trace(end));
    }
    return put.apply(this, given);
  };
  addEventListener('pagehide', (event) => trace(event.persisted ? 'pagehide-kept' : 'pagehide'));

  const popup = () => e2e().popup();
  const inView = () => e2e().words().filter((word) => e2e().inView(word));
  const opened = () => e2e()?.words().length > 0 && !e2e().busy() && inView().length > 0;

  /** Every row of a database's store; null when it does not answer within some seconds. */
  const rows = (name, store) =>
    Promise.race([
      sleep(8000).then(() => null),
      new Promise((done) => {
        const open = indexedDB.open(name);
        open.onerror = () => done(null);
        open.onsuccess = () => {
          const all = open.result.transaction(store).objectStore(store).getAll();
          const end = (found) => {
            open.result.close();
            done(found);
          };
          all.onsuccess = () => end(all.result);
          all.onerror = () => end(null);
        };
      }),
    ]);

  async function tapAWord() {
    // On one line: the middle of a word broken over two lines is another word.
    const word = await until(() => inView().find((s) => s.getClientRects().length === 1 && s.dataset.level === '0' && s.textContent.length > 3 && s.getBoundingClientRect().bottom < innerHeight * 0.5), 'an unknown word on screen');
    tap(word);
    await until(() => popup() && [...popup().querySelectorAll('.level-band-row > button')].some(e2e().visible), 'the word panel');
    // Past the moment in which a press on a new panel is taken for a slip (press-guard.ts).
    await sleep(900);
    return word;
  }

  /** Give a word a level and scroll on. */
  async function markAWord() {
    const word = await tapAWord();
    // Never the first, Unknown: a form whose dictionary form has a level already wears that level once the panel knows it.
    const level = [...popup().querySelectorAll('.level-band-row > button')].filter(e2e().visible).slice(1).find((b) => b.getAttribute('aria-pressed') !== 'true');
    tap(level);
    await until(() => word.dataset.level !== '0', 'the level on the word');
    e2e().scroller().scrollTop += innerHeight * 0.4;
    await new Promise((r) => requestAnimationFrame(r));
    return { word: word.dataset.word, level: word.dataset.level, at: e2e().words().indexOf(inView()[0]) };
  }

  /** Type a note on a word, on its page in Vocabulary. */
  async function typeANote(visit) {
    await tapAWord();
    tap(e2e().button('Open in Vocabulary', popup(), true));
    const field = () => document.querySelector('#vocab-panel .note-tab-field');
    await until(() => field() ?? e2e().button('Add a note', '#vocab-panel'), 'the note');
    await sleep(900);
    if (!field()) tap(e2e().button('Add a note', '#vocab-panel'));
    await until(field, 'the field of the note');
    await sleep(500);
    const note = `note of visit ${visit}`;
    field().focus();
    typeInto(field(), note);
    if (typesUntilGone) typeOn(field(), note);
    else if (everyOther) await sleep(LEFT_AFTER_MS[visit % LEFT_AFTER_MS.length]);
    return { note };
  }

  function typeInto(field, text) {
    localStorage.removeItem(TRACE_KEY);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, text);
    typedAt = performance.now();
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** Another letter every moment until the page is gone; the note to be found is the last one typed. */
  function typeOn(field, start) {
    let note = `${start} `;
    setInterval(() => {
      note += 'a';
      typeInto(field, note);
      localStorage.setItem(LEFT_KEY, JSON.stringify({ note }));
    }, KEY_EVERY_MS);
  }

  const act = (what, visit) => (what === 'note' ? typeANote(visit) : markAWord());

  /** Whether what was done just before leaving is there: the level on the word, the page, the note. */
  async function kept({ word, level, at, note }) {
    if (note) return { noteKept: (await rows('hilight-notes', 'notes'))?.some((row) => JSON.stringify(row).includes(note)) ?? null, trace: localStorage.getItem(TRACE_KEY) };
    const now = e2e().words().indexOf(inView()[0]);
    return { wordKept: e2e().levelsOf(word).every((l) => l === level) && e2e().levelsOf(word).length > 0, wordsAway: Math.abs(now - at) };
  }

  /** A page to leave for. It opens HiLight anew after a moment, or goes back to it. */
  function leaveFor(way) {
    const away = new URL('/probe/away', way === 'own-site' ? location.origin : `http://127.0.0.1:${location.port}`);
    if (way === 'back') away.searchParams.set('back', '1');
    const next = new URL(location.href);
    if (everyOther) next.port = String(OTHER_PORT);
    away.searchParams.set('next', next.href);
    location.href = away.href;
  }

  /** Safari shows the frozen page again: what was done before is saved, and marking a word is saved too. */
  function whenShownAgain(visit, left) {
    addEventListener(
      'pageshow',
      async (event) => {
        await sleep(1500);
        try {
          const before = await kept(left);
          document.querySelector('#vocab-panel.open') && tap(e2e().button('Close vocabulary', '#vocab-panel', true));
          await sleep(1000);
          if (popup()) tap(e2e().button('Close', popup()));
          await sleep(1000);
          const words = (await rows('hilight-vocab', 'words'))?.length;
          const again = await markAWord();
          await sleep(1500);
          await report('back', { visit, frozen: event.persisted, ...before, savedAfter: ((await rows('hilight-vocab', 'words'))?.length ?? 0) > words, marked: again.word });
          localStorage.setItem(LEFT_KEY, JSON.stringify(again));
        } catch (error) {
          await report('back', { visit, frozen: event.persisted, failed: String(error) });
        }
        location.reload();
      },
      { once: true },
    );
  }

  async function leave(visit) {
    const [what, way] = WAYS[visit];
    if (way === 'tab') return goOnInASecondTab();
    localStorage.setItem(STEP_KEY, String(visit + 1));
    const left = await act(what, visit);
    localStorage.setItem(LEFT_KEY, JSON.stringify(left));
    if (way === 'back') whenShownAgain(visit, left);
    if (way === 'app') return post(`/probe/close-safari?address=${encodeURIComponent(location.href)}`);
    leaveFor(way);
  }

  /** The book is opened in a second tab, which goes on with the visits while this one stays open behind it. */
  async function goOnInASecondTab() {
    const address = new URL(location.href);
    address.searchParams.set('tab', '2');
    localStorage.removeItem(LEFT_KEY);
    await post(`/probe/open-tab?address=${encodeURIComponent(address.href)}`);
    await until(() => localStorage.getItem(LEFT_KEY), 'the second tab', 90000);
  }

  async function secondTab(visit) {
    await until(opened, 'the book in the second tab', OPENS_WITHIN_MS);
    await sleep(2500);
    const left = await markAWord();
    localStorage.setItem(STEP_KEY, String(visit + 1));
    localStorage.setItem(LEFT_KEY, JSON.stringify(left));
    await report('second-tab', { marked: left.word });
    const own = new URL(location.href);
    own.searchParams.delete('tab');
    history.replaceState(history.state, '', own);
    leaveFor('own-site');
  }

  async function restoreReader() {
    const input = await until(() => document.querySelector('.start-back .backup-open-input'), 'Restore from backup');
    const name = 'HiLight words, full reader.json';
    const blob = await (await fetch(`/probe/files/${encodeURIComponent(name)}`)).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], name, { type: 'application/json' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    (await until(() => e2e().button('Add from this backup'), 'Add from this backup')).click();
    await until(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), 'the backup added', 90000);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(1500);
    (await until(() => e2e().button('Continue reading'), 'Continue reading')).click();
    await until(opened, 'the book', 60000);
    document.querySelector('dialog.before-page .frame-close')?.click();
    await sleep(8000);
  }

  /** The book opens anew: whether it does, how soon, and what is there of what was done before HiLight was left. */
  async function arrive(visit) {
    const [what, way] = WAYS[visit - 1];
    const start = performance.now();
    const isOpen = await until(opened, 'the book', OPENS_WITHIN_MS).catch(() => false);
    if (!isOpen) {
      const { note } = JSON.parse(localStorage.getItem(LEFT_KEY) ?? '{}');
      await report('visit', { visit, what, way, opened: false, ...(note && (await kept({ note }))), steps: document.querySelector('.hl-opening-steps')?.textContent ?? null, onScreen: document.body.innerText.slice(0, 200) });
      localStorage.setItem(STEP_KEY, String(visit + 1));
      return false;
    }
    const openedMs = Math.round(performance.now() - start);
    await sleep(1000);
    const left = localStorage.getItem(LEFT_KEY);
    if (everyOther) {
      await reportInLots(visit, await kept(JSON.parse(left)));
      return true;
    }
    await report('visit', { visit, what, way, opened: true, openedMs, ...(left && (await kept(JSON.parse(left)))) });
    return true;
  }

  /** Eight visits to a line: the log of a job loses lines after about fifty. Each: asked delay, kept or lost, and when what happened. */
  async function reportInLots(visit, { noteKept, trace: happened }) {
    const results = [...JSON.parse(localStorage.getItem(RESULTS_KEY) ?? '[]'), `${LEFT_AFTER_MS[(visit - 1) % LEFT_AFTER_MS.length]} ${noteKept ? 'kept' : 'LOST'} ${happened}`];
    const isFull = results.length === LEFT_AFTER_MS.length;
    localStorage.setItem(RESULTS_KEY, JSON.stringify(isFull ? [] : results));
    if (isFull) await report('lot', { visit, results });
  }

  async function goOnTo(visit) {
    if (visit < WAYS.length) return leave(visit);
    if (isEarlierVersion) {
      const other = new URL(location.href);
      other.port = String(FIRST_PORT + 1);
      location.href = other.href;
      return;
    }
    localStorage.setItem(STEP_KEY, 'done');
    await report('done', {});
  }

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (isSecondTab) return secondTab(Number(step));
    if (step === 'done') return;
    if (step === null) {
      localStorage.clear();
      localStorage.setItem('hilight-first-hint', 'seen');
      localStorage.setItem(STEP_KEY, '0');
      location.reload();
      return;
    }
    const visit = Number(step);
    if (visit === 0) await restoreReader();
    else if (!(await arrive(visit))) {
      // The next visit begins as this one should have.
      localStorage.removeItem(LEFT_KEY);
      return visit + 1 > WAYS.length ? goOnTo(visit + 1) : leaveFor('other-site');
    }
    await goOnTo(visit);
  }

  run().catch(async (error) => {
    await report('failed', { step: 'failed', at: localStorage.getItem(STEP_KEY), panel: popup()?.innerText.slice(0, 160) ?? null, error: String(error?.stack ?? error).slice(0, 600), onScreen: document.body.innerText.slice(0, 200) });
    if (isSecondTab) return;
    const failures = Number(localStorage.getItem('hilight-probe-failures') ?? 0) + 1;
    localStorage.setItem('hilight-probe-failures', String(failures));
    if (failures > 4) return post('/probe/report', { step: 'error', version });
    localStorage.removeItem(LEFT_KEY);
    location.reload();
  });
})();
