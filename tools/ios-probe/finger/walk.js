// What the walks through the app share (typing.js, safari-walk.js): waiting, reports, opening a book and taking a step
// by its description (e2e/lib/text-fields.mjs says what a step may be), each with the hand of page.js. In the page.
(() => {
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const realFetch = window.fetch.bind(window);
  const post = (path, data) => realFetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const e2e = () => window.__e2e;
  /** A Mac under load stands still for up to half a minute, and shows a backup's page after more than 20 seconds (26 Dec 2026). */
  const A_SLOW_MAC_MS = 60000;
  const TURN_MS = 100;

  /**
   * The value of `test` once it has one; a test that fails meanwhile has none yet. The time is counted in turns that the
   * page got: the Mac stood still for 47 s of a book's 60, which was then taken for a fault (28 Dec 2026).
   */
  async function until(test, what, ms = A_SLOW_MAC_MS) {
    const now = () => {
      try {
        return test();
      } catch {
        return null;
      }
    };
    for (let turns = ms / TURN_MS; turns > 0; turns--, await sleep(TURN_MS)) {
      const value = now();
      if (value) return value;
    }
    throw new Error(`timed out waiting for ${what}`);
  }

  // Wiktionary answers with the browser tests' own entries (e2e/fixtures/wiktionary.json), so every run is the same.
  function answerForWiktionary() {
    window.fetch = (input, init) => {
      const url = new URL(typeof input === 'string' ? input : (input.url ?? String(input)), location.href);
      return url.hostname.endsWith('wiktionary.org') ? realFetch(`/probe/wiktionary?url=${encodeURIComponent(url.href)}`, { signal: init?.signal }) : realFetch(input, init);
    };
  }

  /** What Safari has on screen after a step, with what is wrong with it (`faults`), which `more` can add to. */
  const report = (step, { faults = [], ...more } = {}) => post('/probe/report', { step, ...window.hand.view(), ...more, faults: [...window.hand.faults(), ...faults] });

  /** Hand a file to one of the app's file inputs, as the reader's choice in the system's own window does. */
  async function giveFile(input, address, name, type) {
    const transfer = new DataTransfer();
    transfer.items.add(new File([await (await realFetch(address)).blob()], name, { type }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function openTheBook(name) {
    const input = await until(() => document.querySelector('input[type="file"][accept*=".epub"]'), 'the start page');
    await giveFile(input, `/probe/book/${name}`, `${name}.epub`, 'application/epub+zip');
    await until(() => e2e().words().length > 0 && !e2e().busy(), 'the book', 60000);
    await sleep(1500);
  }

  async function openPlace(name) {
    // A word's panel can come back a moment after Vocabulary has closed over it.
    for (let quiet = false; !quiet; quiet = !e2e().popup()) {
      if (e2e().popup()) await window.hand.tap(await until(() => e2e().button('Close', '.hl-popup'), 'Close'));
      await until(() => !e2e().popup(), 'the panel closed');
      await sleep(1500);
    }
    await window.hand.tap(await until(() => e2e().button('Menu', '#footline'), 'Menu'));
    await window.hand.tap(await until(() => e2e().button(name, '#desk'), name));
  }

  /** "What's new" comes up by itself in a moment of rest, over what the next step presses. */
  async function closeWhatsNew() {
    for (let i = 0; i < 10 && document.querySelector('.what-changed'); i++) {
      dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await sleep(500);
    }
  }

  async function take(step) {
    await closeWhatsNew();
    if (step.word) {
      await window.hand.tap(await until(() => e2e().words(step.word)[0], step.word));
      await until(() => e2e().popup(), `the panel of ${step.word}`);
    } else if (step.place) await openPlace(step.place);
    else if (step.press) await window.hand.tap(await until(() => e2e().button(step.press, step.within ?? document, step.partial), step.press));
    else {
      const scope = () => (step.inBook ? e2e().root().querySelector('.hl-chapter-start-row').shadowRoot : document);
      await window.hand.tap(await until(() => [...scope().querySelectorAll(step.tap ?? step.inBook)].find(e2e().visible), step.tap ?? step.inBook));
    }
    await sleep(700);
  }

  async function emptyTheDevice() {
    localStorage.clear();
    for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name);
    for (const key of await caches.keys()) await caches.delete(key);
  }

  // Now and then Safari waits for a file of the page for ever, and the walk, which starts at `load`, never does.
  setTimeout(() => document.readyState !== 'complete' && location.reload(), 3 * A_SLOW_MAC_MS);

  window.walk = { sleep, post, until, report, giveFile, openTheBook, take, closeWhatsNew, emptyTheDevice, answerForWiktionary };
})();
