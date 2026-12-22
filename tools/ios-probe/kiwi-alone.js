// Kiwi, the Korean pack, alone in the iPhone's own Safari (22 Dec 2026): in Safari it took about 600 MB of the page's
// memory against about 280 MB in Chrome. This starts Kiwi's worker straight from the built app, without the app's
// book or words, and reports the page memory after each step: the worker started, the files downloaded, the files
// handed over, Kiwi built, a long text split, the worker ended. ?pack=ko (the pack name is not used). Runs in the page.
(() => {
  const STEP_KEY = 'hilight-probe-kiwi-alone';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const json = async (path) => (await fetch(path)).json();
  const t0 = performance.now();
  const report = async (step, extra = {}) => {
    await sleep(4000);
    const { now, peak } = await json('/probe/memory?reset=1');
    await post('/probe/report', { step, seconds: Math.round((performance.now() - t0) / 1000), memoryNowMb: now, memoryPeakMb: peak, ...extra });
  };
  const answer = (worker, type) => new Promise((resolve, reject) => {
    worker.addEventListener('message', function listen(event) {
      if (event.data?.type === 'failed') reject(new Error(event.data.message));
      if (event.data?.type !== type) return;
      worker.removeEventListener('message', listen);
      resolve(event.data);
    });
  });

  // ?pack=ko-padded: Kiwi's largest function padded past Safari's optimising-compiler limit (tools/pad-wasm.mjs).
  document.cookie = `probe-pad-kiwi=${new URLSearchParams(location.search).get('pack')?.includes('-padded') ? 1 : 0}; path=/`;

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (step === 'started') {
      // The page started again in the middle: iOS closed it.
      localStorage.setItem(STEP_KEY, 'done');
      await report('page-started-again');
      await post('/probe/report', { step: 'done' });
      return;
    }
    // The app is left on its start page; its own memory is the baseline.
    await sleep(8000);
    await report('start-page');
    localStorage.setItem(STEP_KEY, 'started');
    const [workerFile] = await json('/probe/assets?match=kiwi.worker');
    const [wasmFile] = await json('/probe/assets?match=kiwi-wasm');
    const worker = new Worker(`/hilight/assets/${workerFile}`, { type: 'module' });
    await report('worker-started', { workerFile, wasmFile });
    const names = ['sj.knlm', 'sj.morph', 'default.dict', 'extract.mdl', 'combiningRule.txt'];
    const wasm = await (await fetch(`/hilight/assets/${wasmFile}`)).arrayBuffer();
    const files = {};
    for (const name of names) files[name] = await (await fetch(`/hilight/kiwi/0.21.0/${name}`)).arrayBuffer();
    await report('files-downloaded', { bytes: wasm.byteLength + Object.values(files).reduce((sum, b) => sum + b.byteLength, 0) });
    const built = answer(worker, 'built');
    worker.postMessage({ type: 'build', wasm, files }, [wasm, ...Object.values(files)]);
    await report('files-handed-over');
    await built;
    await report('kiwi-built');
    const text = '옛날 옛적에 한 마을에 착한 소년이 살고 있었습니다. 소년은 매일 아침 일찍 일어나 책을 읽었어요. ';
    for (let i = 0; i < 20; i++) {
      const analysed = answer(worker, 'analysed');
      worker.postMessage({ type: 'analyse', id: i, texts: Array.from({ length: 40 }, () => text.repeat(20)) });
      await analysed;
    }
    await report('text-split');
    await sleep(20000);
    await report('idle-20s');
    worker.terminate();
    await report('worker-ended');
    await sleep(20000);
    await report('worker-ended-20s');
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'done' });
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack })));
})();
