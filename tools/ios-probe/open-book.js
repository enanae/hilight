// What the time between "Continue reading" and a page to read is made of, in the iPhone's own Safari, with the well-used
// reader's book and words (thread "Make every button respond at once", 25 Dec 2026: 4 s on a calm Mac, with no long
// frame in them). Three ways to open the book: the first time after the app is loaded, again after Home, and by loading
// the app with the book open. For each, when these were first so, in ms from the press (or from the page's start):
//   opening  the page that names the steps shows          words   a word of the text is on screen
//   marked   a word on screen wears a level               done    the app says it is no longer marking words
// and what was waited for meanwhile: files fetched, answers of the database, and gaps between frames.
// Run with the iphone-probe workflow (probe open-book.js, pack es). Runs in the page.
// With pack es-turns and a version in `from`, that version and the one measured take turns on the same Mac, page load by
// page load, because two Macs, or one Mac an hour later, differ more than two versions do. `version` says which it was.
(() => {
  const STEP_KEY = 'hilight-probe-open-book';
  const OPENED_AGAIN = 4;
  const LOADED_AGAIN = 3;
  /** In turns: how many times each version is loaded, and how many times its book is opened again after each. */
  const TURNS = 6;
  const OPENED_AGAIN_EACH_TURN = 3;
  const REST_IN_TURNS_MS = 5000;
  const FIRST_PORT = 4173;
  const inTurns = new URLSearchParams(location.search).get('pack')?.endsWith('-turns') ?? false;
  const isEarlierVersion = Number(location.port) === FIRST_PORT;
  const version = !inTurns ? undefined : isEarlierVersion ? 'earlier' : 'now';
  const restMs = inTurns ? REST_IN_TURNS_MS : 12000;
  const LONG_WAIT_MS = 40;
  const LONG_FRAME_MS = 60;
  const LISTED = 25;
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
  const button = (name) => e2e().button(name);
  const errors = [];
  addEventListener('error', (event) => errors.push(String(event.message)));

  /** Every answer of the database that took long, by its store and question. */
  const answers = [];
  /** What the database has been asked and has not answered: what a book that does not open waits for. */
  const unanswered = new Set();
  const awaited = (request, what) => {
    const question = { from: performance.now(), what };
    unanswered.add(question);
    for (const answer of ['success', 'error']) request.addEventListener(answer, () => unanswered.delete(question), { once: true });
  };
  const openDatabase = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (...given) {
    const request = openDatabase.apply(this, given);
    awaited(request, `open ${given[0]}`);
    return request;
  };
  for (const name of ['get', 'getAll', 'getAllKeys', 'count', 'put', 'openCursor']) {
    const asked = IDBObjectStore.prototype[name];
    IDBObjectStore.prototype[name] = function (...given) {
      const from = performance.now();
      const request = asked.apply(this, given);
      const store = this.name;
      awaited(request, `${store}.${name}`);
      request.addEventListener('success', () => answers.push({ from, ms: performance.now() - from, what: `${store}.${name}` }), { once: true });
      return request;
    };
  }

  const inViewWords = () => e2e()?.words().filter((word) => e2e().inView(word)) ?? [];
  const MARKS = {
    opening: () => document.querySelector('.hl-opening-steps') !== null,
    words: () => inViewWords().length > 0,
    marked: () => inViewWords().some((word) => (word.dataset.level ?? '0') !== '0'),
    done: () => e2e()?.words().length > 0 && !e2e().busy(),
  };

  /** Notes when each mark is first so, looking once a frame, until the book is done. */
  function watchOpening(from) {
    const seen = {};
    const frames = [];
    let last = performance.now();
    return new Promise((resolve) => {
      const look = () => {
        const now = performance.now();
        if (now - last > LONG_FRAME_MS) frames.push({ at: Math.round(last - from), ms: Math.round(now - last) });
        last = now;
        for (const [name, isSo] of Object.entries(MARKS)) if (!(name in seen) && isSo()) seen[name] = Math.round(now - from);
        if ('done' in seen || now - from > 40000) resolve({ seen, frames });
        else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
  }

  const during = (list, from, to) =>
    list
      .filter((wait) => wait.from >= from - 1 && wait.from < to && wait.ms > LONG_WAIT_MS)
      .sort((a, b) => a.from - b.from)
      .slice(0, LISTED)
      .map((wait) => `${wait.what} ${Math.round(wait.from - from)}+${Math.round(wait.ms)}`);

  /** A book that did not open: what is on screen and what is still waited for. */
  async function reportStuck(from) {
    const waitingFor = [...unanswered].map(({ from: at, what }) => `${what} ${Math.round(at - from)}`);
    const steps = document.querySelector('.hl-opening-steps')?.textContent ?? null;
    await post('/probe/report', { step: 'stuck', version, waitingFor, steps, visible: document.visibilityState, onScreen: document.body.innerText.slice(0, 300) });
  }

  async function reportOpening(way, from, { seen, frames }) {
    if (!('done' in seen)) await reportStuck(from);
    const to = from + (seen.done ?? 40000);
    const files = performance.getEntriesByType('resource').map((file) => ({ from: file.startTime, ms: file.duration, what: file.name.split('/').pop().slice(0, 50) }));
    await post('/probe/report', { step: 'opened', version, way, ...seen, frames, files: during(files, from, to), database: during(answers, from, to) });
    performance.clearResourceTimings();
    answers.length = 0;
  }

  async function pressContinue(way) {
    const press = await until(() => button('Continue reading'), 'Continue reading', 20000);
    const from = performance.now();
    const watched = watchOpening(from);
    press.click();
    await reportOpening(way, from, await watched);
    document.querySelector('dialog.before-page .frame-close')?.click();
    await sleep(restMs);
  }

  async function restoreReader() {
    const input = await until(() => document.querySelector('.start-back .backup-open-input'), 'Restore from backup');
    const name = 'HiLight words, full reader.json';
    const blob = await (await fetch(`/probe/files/${encodeURIComponent(name)}`)).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], name, { type: 'application/json' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    (await until(() => button('Add from this backup'), 'Add from this backup', 20000)).click();
    await until(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), 'the backup added');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    // As soon as a quick reader presses Continue reading: what the backup and the app's first visit started still goes on.
    await sleep(1500);
  }

  const goHome = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true, cancelable: true }));

  async function loadAgain(visit) {
    localStorage.setItem(STEP_KEY, String(visit));
    await sleep(1500);
    location.reload();
  }

  async function openAgain(times) {
    for (let time = 0; time < times; time++) {
      goHome();
      await sleep(3000);
      await pressContinue('again');
    }
  }

  /** The other version's page, which goes on where it stopped; its storage is its own, as its port is another. */
  function otherVersionsTurn(visit) {
    localStorage.setItem(STEP_KEY, String(visit));
    const address = new URL(location.href);
    address.port = String(FIRST_PORT + (isEarlierVersion ? 1 : 0));
    location.href = address.href;
  }

  async function takeTurns(visit) {
    if (visit === 0) {
      await restoreReader();
      await pressContinue('first');
    } else {
      const watched = await watchOpening(0);
      await reportOpening('loaded', 0, watched);
      // A book that did not open says so, and the other version still has its turn.
      if (!('done' in watched.seen)) return nextTurn(visit);
      await sleep(restMs);
    }
    await openAgain(OPENED_AGAIN_EACH_TURN);
    return nextTurn(visit);
  }

  async function nextTurn(visit) {
    if (visit < TURNS || isEarlierVersion) return otherVersionsTurn(visit + 1);
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'done', errors });
  }

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (step === null) {
      localStorage.clear();
      localStorage.setItem('hilight-first-hint', 'seen');
      return loadAgain(0);
    }
    const visit = Number(step);
    if (inTurns) return takeTurns(visit);
    if (visit === 0) {
      setInterval(() => post('/probe/beat'), 300);
      await restoreReader();
      await pressContinue('first');
      await openAgain(OPENED_AGAIN);
      return loadAgain(1);
    }
    await reportOpening('loaded', 0, await watchOpening(0));
    await sleep(12000);
    if (visit < LOADED_AGAIN) return loadAgain(visit + 1);
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'done', errors });
  }

  run().catch((error) => {
    localStorage.setItem(STEP_KEY, 'done');
    void post('/probe/report', { step: 'error', error: String(error?.stack ?? error), errors });
  });
})();
