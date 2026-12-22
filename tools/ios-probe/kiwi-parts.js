// The Korean pack's memory in the iPhone's own Safari, taken apart (22 Dec 2026). Kiwi took about 650 MB of the page's
// memory in Safari against about 280 MB in Chrome. kiwi-parts.worker.js builds it one step at a time and reports
// Kiwi's own WebAssembly memory after each; this page adds the Safari page's memory, so each step's cost splits into
// Kiwi's memory and the rest (code compiled for it, the compiler, copies of files). Steps: the file compiled, Kiwi
// started, the model written into it, Kiwi built, the model files removed, short texts split, then texts of a book's
// length, then one long text, then the worker ended.
// ?pack=ko; ko-nojson leaves Kiwi's answers unread (their length only), to tell the answers' JavaScript objects from
// the rest; ko-twice builds Kiwi in a second worker after the first ended, as the app does when the pack wakes after
// sleeping. Runs in the page.
(() => {
  const STEP_KEY = 'hilight-probe-kiwi-parts';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const json = async (path) => (await fetch(path)).json();
  const t0 = performance.now();
  const report = async (step, extra = {}) => {
    await sleep(4000);
    const { now, peak } = await json('/probe/memory?reset=1');
    await post('/probe/report', { step, seconds: Math.round((performance.now() - t0) / 1000), memoryNowMb: now, memoryPeakMb: peak, ...extra });
  };
  let worker;
  const ask = (type, data = {}, transfer = []) =>
    new Promise((resolve, reject) => {
      worker.onmessage = (event) => (event.data.did === 'failed' ? reject(new Error(event.data.error)) : resolve(event.data));
      worker.postMessage({ type, ...data }, transfer);
    });
  const sentence = '옛날 옛적에 한 마을에 착한 소년이 살고 있었습니다. 소년은 매일 아침 일찍 일어나 책을 읽었어요. ';
  const pack = new URLSearchParams(location.search).get('pack') ?? 'ko';
  const keepText = pack !== 'ko-nojson';

  /** A worker with Kiwi built in it, each step reported with `label` before its name. */
  async function buildKiwi(label) {
    worker = new Worker('/probe/kiwi-parts.worker.js', { type: 'module' });
    worker.onerror = (event) => post('/probe/report', { step: 'error', error: `worker: ${event.message}` });
    await sleep(2000);
    await report(`${label}worker-started`);
    const [wasmFile] = await json('/probe/assets?match=kiwi-wasm');
    const wasm = await (await fetch(`/hilight/assets/${wasmFile}`)).arrayBuffer();
    await report(`${label}compiled`, await ask('compile', { wasm }, [wasm]));
    await report(`${label}instantiated`, await ask('instantiate'));
    const names = ['sj.knlm', 'sj.morph', 'default.dict', 'extract.mdl', 'combiningRule.txt'];
    const files = {};
    for (const name of names) files[name] = await (await fetch(`/hilight/kiwi/0.21.0/${name}`)).arrayBuffer();
    await report(`${label}model-downloaded`);
    await report(`${label}model-written`, await ask('write', { files }, Object.values(files)));
    await report(`${label}built`, await ask('build'));
    await report(`${label}model-removed`, await ask('removeFiles'));
  }

  /** Short texts three times, then texts of a book's length three times. */
  async function split(label) {
    for (const round of [1, 2, 3]) {
      await report(`${label}short-texts-${round}`, await ask('split', { keepText, texts: Array.from({ length: 200 }, () => sentence.repeat(3)) }));
    }
    for (const round of [1, 2, 3]) {
      await report(`${label}book-texts-${round}`, await ask('split', { keepText, texts: Array.from({ length: 400 }, () => sentence.repeat(20)) }));
    }
  }

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (step === 'started') {
      localStorage.setItem(STEP_KEY, 'done');
      await report('page-started-again');
      await post('/probe/report', { step: 'done' });
      return;
    }
    await sleep(8000);
    await report('start-page', { pack });
    localStorage.setItem(STEP_KEY, 'started');
    await buildKiwi('');
    await split('');
    await report('one-long-text', await ask('split', { keepText, texts: [sentence.repeat(2000)] }));
    await sleep(20000);
    await report('idle-20s');
    worker.terminate();
    await report('worker-ended');
    await sleep(30000);
    await report('worker-ended-30s');
    if (pack === 'ko-twice') {
      await sleep(60000);
      await report('worker-ended-90s');
      await buildKiwi('again-');
      await split('again-');
      worker.terminate();
      await report('again-worker-ended');
    }
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'done' });
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack })));
})();
