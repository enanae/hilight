// "Show the definition" in Sort, filmed in the iPhone's own Safari at its own speed (Ane, 29 Dec 2026: "glitchy"): on the
// first card of the Spanish test book that is no little grammar word, on a dark phone. Every place on the card is reported each time one moves.
// The pack says when the answers come: es (at once), es-slow (after 0.7 s, so that the wait is in the film) or es-long
// (at once, a definition of several lines).
// Run with the iphone-probe workflow (docs/iphone-probe.md). Runs in the app's page.
(() => {
  const PACK = new URLSearchParams(location.search).get('pack');
  const WAIT = PACK === 'es-slow' ? 700 : 30;
  const DEFINITIONS = PACK === 'es-long' ? ['to carry a thing from one place to another over a long distance', 'to manage', 'to wear something'] : ['house'];
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) });
  const report = (step, extra = {}) => post('/probe/report', { step, ...extra });
  const until = async (test, what, ms = 60000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
      const value = test();
      if (value) return value;
    }
    throw new Error(`timed out waiting for ${what}`);
  };
  const find = (selector) => document.querySelector(selector);
  const button = (name) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(name) && b.getClientRects().length > 0);
  const press = async (name) => (await until(() => button(name), name)).click();
  const pressKey = (key) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

  localStorage.setItem('hilight-theme', 'dark');
  localStorage.setItem('hilight-first-hint', 'seen');
  Object.defineProperty(globalThis, 'Translator', {
    configurable: true,
    value: {
      availability: async () => 'available',
      create: async () => ({ translate: async (text) => (await sleep(WAIT), `In English: ${text}`), destroy() {} }),
    },
  });
  const realFetch = window.fetch;
  window.fetch = async (asked, options) => {
    const url = new URL(asked.url ?? asked, location.href);
    if (url.hostname !== 'en.wiktionary.org') return realFetch(asked, options);
    if (!url.pathname.includes('/page/definition/')) return new Response('{}', { status: 404 });
    return Response.json({ es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: DEFINITIONS.map((definition) => ({ definition })) }] });
  };

  const CARD = '.sort-card:not(.under)';
  const PLACES = { sheet: '.modal[open]', word: `${CARD} .sort-word`, times: `${CARD} .sort-times-ahead`, sentence: `${CARD} .sort-sentence`, another: `${CARD} .sort-another`, levels: '.sort-band .level-band' };
  const word = () => find(`${CARD} .sort-word`)?.textContent;

  /** Where everything is, each time something moved, for `ms`. */
  async function movesFor(ms) {
    const start = performance.now();
    const moves = [];
    while (performance.now() - start < ms) {
      await new Promise(requestAnimationFrame);
      const places = Object.fromEntries(Object.entries(PLACES).map(([name, selector]) => [name, Math.round(find(selector)?.getBoundingClientRect().top ?? -1)]));
      if (JSON.stringify(moves.at(-1)?.places) !== JSON.stringify(places)) moves.push({ ms: Math.round(performance.now() - start), places });
    }
    return moves;
  }

  async function openTheBook() {
    const input = await until(() => find('input[type="file"][accept*=".epub"]'), 'the start page');
    const blob = await (await realFetch('/probe/book/spanish')).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'spanish.epub', { type: 'application/epub+zip' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await until(() => window.__e2e.words().length > 0 && !window.__e2e.busy(), 'the book open', 120000);
    await sleep(5000);
  }

  async function cardOfALongerWord() {
    pressKey('s');
    await press('In the next pages');
    await press('12');
    await press('Sort 12 words');
    for (let now = await until(word, 'the first card'); now.length < 4; now = word()) {
      // A press, not the key 3: Safari on an iPhone leaves no focus in the sort, where its keys are heard.
      [...document.querySelectorAll('.sort-band .level-band button')].at(-1).click();
      await until(() => word() !== now, 'the next card');
    }
  }

  async function run() {
    await openTheBook();
    await cardOfALongerWord();
    // The simulator draws seconds behind the page: it is let catch up before and after the press.
    await sleep(10000);
    await post('/probe/film?start');
    await sleep(2000);
    const moves = movesFor(3000);
    await press('Show the definition');
    await report('shown', { word: word(), moves: await moves, definition: find('.sort-definition')?.textContent });
    await sleep(6000);
    await post('/probe/film?name=shown');
    await report('done');
  }

  addEventListener('load', () => run().catch(async (error) => {
    await report('error', { error: `${error}\n${error?.stack ?? ''}` });
    await post('/probe/shot?name=error');
  }));
})();
