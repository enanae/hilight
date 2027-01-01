// Two HiLight tabs in the iPhone's own Safari, each with a long book and its language pack (Ane, 25 Dec 2026: "how do
// multiple tabs work with memory, especially if one tab is running korean and the other another heavy language pack?").
// The pack input names both languages and what the first tab does when the second is opened: ko-ja-busy (still
// splitting its book), ko-ja-idle (its book just split, the pack not ended yet). With -closed, the first tab's page
// process is killed while it is hidden, as iOS does with a tab out of sight when memory runs short.
// With -nosw, the server refuses the service worker, to tell its memory from the page's; with -nofetch it answers no
// requests, and with -nokeep it makes no copies for offline use when the page asks.
// With -later, the first tab stays in sight for 30 s once its book is split. With -still, the probe does nothing in the
// first tab while it is hidden, so that any growth there is not the probe's own; the second tab reports its footprint.
// The second tab splits its book, then closes itself, and Safari shows the first again.
// Every report has the footprint of each page process (`pages`), and which tab is telling. Runs in the page.
(() => {
  const TAB_KEY = 'hilight-probe-tab';
  const params = new URLSearchParams(location.search);
  const [firstLanguage, secondLanguage, ...how] = (params.get('pack') ?? 'ko-ja-busy').split('-');
  const tab = params.get('tab') ?? '1';
  const language = tab === '1' ? firstLanguage : secondLanguage;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const t0 = performance.now();
  const errors = [];
  for (const level of ['error', 'warn']) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      errors.push(`${level}: ${args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : String(a))).join(' ')}`.slice(0, 300));
      original(...args);
    };
  }
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data), keepalive: true }).catch(() => {});
  const until = async (test, what, ms = 60_000) => {
    const start = Date.now();
    for (;;) {
      const value = await Promise.resolve().then(test).catch(() => null);
      if (value) return value;
      if (Date.now() - start > ms) throw new Error(`timed out waiting for ${what}`);
      await sleep(200);
    }
  };
  /** The parts of each language's splits kept on the device. */
  async function kept() {
    const parts = {};
    const cache = await caches.open('hilight-book-splits');
    for (const { url } of await cache.keys()) {
      const [, found] = /\/(ko|ja|zh)\/[^/]+\/[^/]+\/\d+$/.exec(url) ?? [];
      if (found) parts[found] = (parts[found] ?? 0) + 1;
    }
    return parts;
  }
  /** The big worker each tab holds, as crash-guard.ts keeps it. */
  const holders = () => Object.values(JSON.parse(localStorage.getItem('hilight-in-use') ?? '{"tabs":{}}').tabs).map((t) => `${t.open ? 'shown' : 'hidden'} ${t.holder?.language ?? '-'}`);
  const packBusy = () => [...document.querySelectorAll('.language-pack-progress, [data-hl-finishing], .hl-opening-steps')].some((element) => element.getClientRects().length > 0);
  const report = async (step, extra = {}) =>
    post('/probe/report', {
      step,
      tab,
      at: new Date().toISOString().slice(11, 19),
      seconds: Math.round((performance.now() - t0) / 1000),
      visible: document.visibilityState,
      title: document.querySelector('#footline')?.textContent?.slice(0, 60) ?? null,
      words: window.__e2e?.words?.().length ?? 0,
      waiting: packBusy(),
      holders: holders(),
      kept: await kept().catch(() => null),
      messages: [...document.querySelectorAll('.message-line-text, .action-toast')].map((m) => m.textContent.trim().slice(0, 160)),
      errors: errors.splice(0),
      ...extra,
    });
  const heaviest = async () => {
    const { processes } = await (await fetch('/probe/processes')).json();
    return Object.entries(processes).sort(([, a], [, b]) => (b.footprintMb ?? b.mb) - (a.footprintMb ?? a.mb))[0]?.[0];
  };

  async function openLongBook() {
    const input = await until(() => document.querySelector('input[type="file"][accept*=".epub"]'), 'the start page');
    const transfer = new DataTransfer();
    transfer.items.add(new File([await (await fetch(`/probe/long-book.epub?language=${language}`)).blob()], `long-${language}.epub`, { type: 'application/epub+zip' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const packHeld = () => holders().includes(`shown ${language}`);
  const bookSplit = () => window.__e2e?.words?.().length > 0 && !packBusy();

  async function firstTab() {
    // In localStorage, on a simulator that has never opened the site: Safari empties sessionStorage when it ends the process.
    const step = localStorage.getItem(TAB_KEY);
    if (step === null) {
      localStorage.clear();
      for (const key of await caches.keys()) await caches.delete(key);
      localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes', ja: 'yes', zh: 'yes' }));
      localStorage.setItem('hilight-title-page', 'off');
      localStorage.setItem(TAB_KEY, 'start');
      sessionStorage.setItem(TAB_KEY, 'start');
      location.reload();
      return;
    }
    if (step !== 'start') {
      // Safari loaded this tab again: its page had been closed.
      await report('first-tab-loaded-again', { during: step, sessionStorageKept: sessionStorage.getItem(TAB_KEY) !== null, historyState: history.state, bootTitle: document.querySelector('.boot-title')?.textContent });
      await until(bookSplit, 'a book after the page was loaded again', 600_000).catch(() => null);
      await sleep(5_000);
      await report('first-tab-after-loading-again');
      await post('/probe/shot?name=loaded-again');
      await post('/probe/report', { step: 'done' });
      return;
    }
    await sleep(2_000);
    await openLongBook();
    await until(packHeld, 'the pack started', 300_000);
    if (how.includes('idle')) await until(bookSplit, 'the book split', 900_000);
    else await until(async () => ((await kept())[language] ?? 0) >= 2, 'two parts of the book kept', 600_000);
    const pid = await heaviest();
    localStorage.setItem('hilight-probe-first-pid', pid);
    await report('first-tab-ready', { pid });
    if (how.includes('later')) await sleep(30_000);
    localStorage.setItem(TAB_KEY, 'second tab open');
    document.addEventListener('visibilitychange', () => void report('visibility'));
    addEventListener('pagehide', () => void post('/probe/report', { step: 'pagehide', tab }));
    const address = new URL(location.href);
    address.searchParams.set('tab', '2');
    await post(`/probe/open-tab?address=${encodeURIComponent(address.href)}`);
    await until(() => document.visibilityState === 'hidden', 'the second tab in front', 120_000);
    await until(() => document.visibilityState === 'visible', 'the first tab shown again', 1_800_000);
    await report('first-tab-again');
    await until(bookSplit, 'the book split', 900_000);
    await sleep(3_000);
    await report('first-tab-split');
    await post('/probe/report', { step: 'done' });
  }

  async function secondTab() {
    if (sessionStorage.getItem(TAB_KEY) === null) {
      sessionStorage.setItem(TAB_KEY, 'start');
    } else {
      await report('second-tab-loaded-again');
    }
    await sleep(1_500);
    // A returning reader's tab opens the last book, which is the first tab's: go to the start page as a reader does.
    await report('second-tab-opened');
    await openLongBook();
    await until(packHeld, 'the pack started', 300_000);
    await report('second-tab-splitting');
    await sleep(10_000);
    await until(bookSplit, 'the second book split', 900_000);
    await report('second-tab-split');
    await sleep(25_000);
    await report('second-tab-idle');
    if (how.includes('closed')) {
      await post(`/probe/kill-process?pid=${localStorage.getItem('hilight-probe-first-pid')}`);
      await sleep(4_000);
    }
    await report('second-tab-closes');
    window.close();
    await sleep(15_000);
    await report('second-tab-still-here');
    await post('/probe/report', { step: 'done' });
  }

  addEventListener('load', () => {
    if (tab !== '1' || localStorage.getItem(TAB_KEY) !== null) {
      setInterval(() => {
        if (!(how.includes('still') && document.visibilityState === 'hidden')) void report('tick');
      }, 3_000);
    }
    (tab === '1' ? firstTab() : secondTab()).catch((error) => post('/probe/report', { step: 'error', tab, error: String(error), errors }));
  });
})();
