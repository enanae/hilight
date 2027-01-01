// HiLight left while thousands of words are being saved, in the iPhone's own Safari (release thread, 26 Dec 2026): all of
// a backup's words must be stored or none, and those of a page shown again by Back must all be. A new reader adds a
// backup of WORDS words and leaves some milliseconds after the press, for each of LEFT_AFTER_MS; then HiLight is opened
// anew, or gone back to. A `saved` report says how many words are stored (null: the database did not answer).
// Run with the iphone-probe workflow (probe leave-while-saving.js, pack es-turns) and a version in `from`: that version
// makes its visits first. Runs in the page.
(() => {
  const STEP_KEY = 'probe-saving-step';
  const FIRST_PORT = 4173;
  const WORDS = 4000;
  const LEFT_AFTER_MS = [20, 60, 120, 200, 300, 450, 700, 1000, 1500];
  const WAYS = LEFT_AFTER_MS.flatMap((after) => [{ after }, { after, back: true }]);
  const DATABASES = { 'hilight-vocab': ['words'], 'hilight-library': ['books'], 'hilight-changes': ['changes'] };
  const inTurns = new URLSearchParams(location.search).get('pack')?.endsWith('-turns') ?? false;
  const isEarlierVersion = inTurns && Number(location.port) === FIRST_PORT;
  const version = isEarlierVersion ? 'earlier' : 'now';

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: JSON.stringify(data) }).catch(() => {});
  const until = async (test, what, ms = 30000) => {
    const start = Date.now();
    for (;;) {
      const value = test();
      if (value) return value;
      if (Date.now() - start > ms) throw new Error(`timed out waiting for ${what}`);
      await sleep(20);
    }
  };
  const errors = [];
  addEventListener('error', (event) => errors.push(String(event.message)));
  addEventListener('unhandledrejection', (event) => errors.push(`rejected: ${event.reason?.message ?? event.reason}`));
  const messages = () => [...document.querySelectorAll('.message-line-text, .action-toast, .data-row-message')].map((m) => m.textContent.trim().slice(0, 160));
  const report = (step, data) => post('/probe/report', { step, version, ...data, messages: messages(), errors: errors.splice(0) });

  /** What `work` finds in a transaction of a database; null when it does not answer within some seconds. */
  const inDatabase = (name, stores, mode, work) =>
    Promise.race([
      sleep(8000).then(() => null),
      indexedDB.databases().then((known) => known.some((database) => database.name === name) && new Promise((done) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const present = stores.filter((store) => open.result.objectStoreNames.contains(store));
          if (present.length === 0) return done(open.result.close());
          const transaction = open.result.transaction(present, mode);
          const requests = present.map((store) => work(transaction.objectStore(store)));
          transaction.oncomplete = () => {
            open.result.close();
            done(requests[0].result ?? 0);
          };
        };
      })),
    ]);
  const wordsStored = () => inDatabase('hilight-vocab', ['words'], 'readonly', (store) => store.count());

  /** The device as a new reader's again; false when a page left behind holds a database. */
  async function startAfresh(step) {
    let held = false;
    for (const [name, stores] of Object.entries(DATABASES)) held = (await inDatabase(name, stores, 'readwrite', (store) => store.clear())) === null || held;
    localStorage.clear();
    localStorage.setItem('hilight-first-hint', 'seen');
    localStorage.setItem(STEP_KEY, String(step));
    return !held;
  }

  function backup() {
    const words = Array.from({ length: WORDS }, (_, i) => ({ language: 'es', word: `palabra${i.toString(36)}`, level: 1 + (i % 4) }));
    return new File([JSON.stringify({ app: 'hilight', backup: 1, created: new Date().toISOString(), words, phrases: [], settings: {} })], 'words.json', { type: 'application/json' });
  }

  async function addAndLeave(step) {
    const { after, back } = WAYS[step];
    const input = await until(() => document.querySelector('.start-back .backup-open-input'), 'Restore from backup');
    const transfer = new DataTransfer();
    transfer.items.add(backup());
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const add = await until(() => window.__e2e.button('Add from this backup'), 'Add from this backup');
    await sleep(1000);
    const away = new URL('/probe/away', location.origin);
    if (back) away.searchParams.set('back', '1');
    else away.searchParams.set('next', location.href);
    localStorage.setItem(STEP_KEY, `${step} left`);
    if (back) addEventListener('pageshow', (event) => void shownAgain(step, event.persisted), { once: true });
    add.click();
    await sleep(after);
    location.href = away.href;
    // The app takes its dialog out of the history meanwhile, which can call the leaving off.
    const again = setInterval(() => (location.href = away.href), 250);
    addEventListener('pagehide', () => clearInterval(again), { once: true });
  }

  async function shownAgain(step, frozen) {
    await sleep(6000);
    await tell(step, { frozen });
  }

  async function tell(step, data) {
    await report('saved', { ...WAYS[step], ...data, stored: await wordsStored(), of: WORDS });
    await next(step + 1);
  }

  async function next(step) {
    if (step < WAYS.length) {
      if (await startAfresh(step)) return location.reload();
      await report('held', { step: 'held', before: WAYS[step] });
    }
    if (isEarlierVersion) return void (location.port = String(FIRST_PORT + 1));
    localStorage.setItem(STEP_KEY, 'done');
    await report('done', {});
  }

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (step === null) return next(0);
    if (step.endsWith('left')) return tell(Number.parseInt(step, 10), { openedAnew: true });
    await addAndLeave(Number(step));
  }
  addEventListener('load', () => run().catch((error) => report('error', { error: String(error?.stack ?? error).slice(0, 400) })));
})();
