// Opens one file of every kind the start page names, in the iPhone's own Safari (thread "Test every supported file
// type", 15 Dec 2026), and reports what each became: a book (its title, words, furigana) or the failure screen's
// heading. Runs in the app's page (server.mjs --probe file-types.js); the files come from /probe/files/.
(() => {
  const STEP_KEY = 'hilight-probe-step';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const until = async (test, what, ms = 60000) => {
    const start = Date.now();
    for (;;) {
      let value = null;
      try { value = test(); } catch {}
      if (value) return value;
      if (Date.now() - start > ms) throw new Error(`timed out waiting for ${what}`);
      await sleep(150);
    }
  };
  const e2e = () => window.__e2e;

  // Each file, and a piece of its text that shows it opened (null: it should not open).
  const FILES = [
    // Two files with the same text never follow each other: a book counts as opened once the text has changed.
    ['la-casa-del-rio.txt', 'desayunaba'],
    ['el-reloj-de-la-montana.mobi', 'Marta'],
    ['eki-no-asa.txt', '歩いた'],
    ['el-reloj-de-la-montana.azw3', 'Marta'],
    ['bolshoy-dom.txt', 'Большой'],
    ['la-casa-del-rio.srt', 'Madrid'],
    ['la-casa-del-rio.vtt', 'mercado'],
    ['la-casa-del-rio.pdf', 'tranquila'],
    // The Russian file again: slow both times means reading the file; slow only the first time means a new language.
    ['bolshoy-dom.txt', 'Большой'],
    ['con-clave.pdf', null],
    ['cortado.pdf', null],
    ['escaneado.pdf', null],
    ['empty.txt', null],
  ];

  const bookText = () => [...(e2e().root()?.querySelectorAll('p, h1, h2, h3, h4') ?? [])].map((e) => e.textContent).join('\n');

  async function open(name, wanted) {
    const input = await until(() => document.querySelector('input[type="file"][accept*=".epub"]'), 'the file input');
    const blob = await (await fetch(`/probe/files/${encodeURIComponent(name)}`)).blob();
    const before = bookText();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], name));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const started = Date.now();
    const startedAt = performance.now();
    // When each thing first showed, and the longest gap between two looks (a long gap: the page was busy working).
    const phases = {};
    let lastLook = started;
    let longestGap = 0;
    const saw = (what) => { if (!(what in phases)) phases[what] = Date.now() - started; };
    const outcome = await until(() => {
      const now = Date.now();
      longestGap = Math.max(longestGap, now - lastLook);
      lastLook = now;
      if (document.querySelector('.word-list-question')) saw('question');
      if (document.querySelector('[data-hl-busy]')) saw('busy');
      if (e2e()?.words().length && bookText() !== before) saw('words');
      if (wanted && bookText().includes(wanted)) saw('text');
      if (document.querySelector('dialog.before-page[open]')) saw('setup page');
      if (document.querySelector('.hl-marking')) saw('marking');
      if ('words' in phases && !document.querySelector('[data-hl-busy]')) saw('not busy');
      const failure = document.querySelector('.open-failure h2')?.textContent;
      if (failure) return { failure };
      const ask = document.querySelector('.word-list-question');
      if (ask) {
        const yes = [...ask.querySelectorAll('button')].find((b) => /Download and start reading|Start reading with it/.test(b.textContent));
        yes?.click();
        return null;
      }
      if (wanted && e2e()?.words().length && bookText() !== before && bookText().includes(wanted) && !e2e().busy()) return { book: true };
      return null;
    }, name, 60000).catch((error) => ({ error: String(error) }));
    const slow = performance.getEntriesByType('resource').filter((r) => r.startTime >= startedAt && r.duration > 300)
      .map((r) => `${Math.round(r.startTime - startedAt)}+${Math.round(r.duration)} ms ${r.name.replace(location.origin, '').slice(0, 80)}`);
    const report = { step: name, ms: Date.now() - started, ...outcome, phases, longestGap, slow };
    if (outcome.book) {
      report.title = document.querySelector('#book-title')?.textContent;
      report.words = e2e().words().length;
      report.readings = [...e2e().root().querySelectorAll('ruby rt')].map((rt) => rt.textContent).slice(0, 8);
      report.marks = ['《', '［＃', '-->', 'WEBVTT', '<i>', '&amp;'].filter((sign) => bookText().includes(sign));
      report.sample = bookText().slice(0, 160);
    }
    await post('/probe/report', report);
    await sleep(5000);
    await post(`/probe/shot?name=${name.replace(/[^\w-]/g, '-')}`);
    if (outcome.failure) {
      [...document.querySelectorAll('.open-failure-actions button')].find((b) => /Back/.test(b.textContent))?.click();
      await sleep(1500);
    }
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
    for (const [name, wanted] of FILES) {
      await open(name, wanted).catch((error) => post('/probe/report', { step: name, error: String(error) }));
      document.querySelector('dialog.before-page .frame-close')?.click();
      await sleep(800);
    }
    await post('/probe/report', { step: 'done' });
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack })));
})();
