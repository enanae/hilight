// The places opened beside the book on an iPad (thread "Make HiLight smooth on less tested devices", 24 Dec 2026): in
// Safari's engine the text did not make room for them, so Vocabulary, Practice and Contents covered the ends of the
// lines. The e2e well-used reader is restored from its backup, the book opened, and each place opened beside it, with
// the iPad upright and on its side. Each report gives the left and right edge of the text and the left edge of the
// place: `covered` is how many pixels of the lines lie under it. Run with the iphone-probe workflow and
// "device": "iPad" (docs/iphone-probe.md). Runs in the app's page.
(() => {
  const STEP_KEY = 'hilight-probe-places-beside';
  const PLACES = [
    { name: 'vocabulary', key: 'v', panel: '#vocab-panel.open' },
    { name: 'practice', key: 'l', panel: '.practice-content[open]' },
    { name: 'contents', key: 't', panel: '#toc-panel.open' },
  ];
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
  const pressKey = (key) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const upright = () => innerHeight > innerWidth;

  function measured(panel) {
    const first = e2e().firstVisible();
    const lines = first.closest('p').getBoundingClientRect();
    const from = panel ? document.querySelector(panel).getBoundingClientRect().left : null;
    return {
      window: [innerWidth, innerHeight],
      text: [Math.round(lines.left), Math.round(lines.right)],
      placeFrom: from === null ? null : Math.round(from),
      covered: from === null ? 0 : Math.max(0, Math.round(lines.right - from)),
      word: e2e().words().indexOf(first),
    };
  }

  /** The numbers, then a picture: the simulator draws seconds behind the page. */
  async function report(step, panel) {
    await post('/probe/report', { step, ...measured(panel) });
    await sleep(5000);
    await post(`/probe/shot?name=${step}`);
  }

  async function openTheBook() {
    const input = await until(() => document.querySelector('.start-back .backup-open-input'), 'Restore from backup');
    const name = 'HiLight words, full reader.json';
    const blob = await (await fetch(`/probe/files/${encodeURIComponent(name)}`)).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], name, { type: 'application/json' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    (await until(() => e2e().button('Add from this backup'), 'Add from this backup')).click();
    await until(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), 'the backup added');
    pressKey('Escape');
    await sleep(1500);
    (await until(() => e2e().button('Continue reading'), 'Continue reading')).click();
    await until(() => e2e().words().length > 0 && !e2e().busy(), 'the book open', 120000);
    await sleep(3000);
    pressKey('Escape');
    await sleep(8000);
  }

  async function walkThePlaces(way) {
    await report(`${way}-alone`);
    for (const { name, key, panel } of PLACES) {
      pressKey(key);
      await until(() => document.querySelector(panel), name);
      await sleep(2500);
      await report(`${way}-${name}`, panel);
      await until(() => {
        if (!document.querySelector(panel)) return true;
        e2e().button('Close')?.click();
        return false;
      }, `${name} closed`, 10000);
      await sleep(1500);
    }
  }

  async function run() {
    if (localStorage.getItem(STEP_KEY)) return;
    localStorage.clear();
    localStorage.setItem('hilight-first-hint', 'seen');
    localStorage.setItem(STEP_KEY, 'started');
    await post('/probe/report', { step: 'start', ua: navigator.userAgent, window: [innerWidth, innerHeight] });
    await openTheBook();
    const before = upright();
    await walkThePlaces(before ? 'upright' : 'on-its-side');
    await post('/probe/turn');
    await until(() => upright() !== before, 'the iPad turned', 40000);
    await sleep(3000);
    await walkThePlaces(before ? 'on-its-side' : 'upright');
    await post('/probe/report', { step: 'done' });
  }

  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error?.stack ?? error) })));
})();
