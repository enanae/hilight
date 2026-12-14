// Walks the reader to the end of a short chapter and reports what it measures (server.mjs). Runs in the app's page.
(() => {
  const STEP_KEY = 'hilight-probe-step';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const shot = (name) => post(`/probe/shot?name=${name}`);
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
  const measure = (step) => {
    const root = e2e().root();
    const box = (sel) => {
      const el = root?.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { top: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width), display: cs.display, gridRows: cs.gridTemplateRows, minH: cs.minHeight };
    };
    const s = e2e().scroller();
    const go = root?.querySelector('.hl-end-banner');
    const host = e2e().host();
    return {
      step,
      ua: navigator.userAgent,
      viewport: [innerWidth, innerHeight, devicePixelRatio],
      toggle: box('.hl-end-toggle'),
      text: root?.querySelector('.hl-end-toggle')?.textContent,
      band: box('.hl-end-band'),
      lead: box('.hl-end-lead'),
      end: box('.hl-chapter-end'),
      row: box('.hl-chapter-end-row'),
      go: box('.hl-end-banner'),
      hostH: host ? Math.round(host.getBoundingClientRect().height) : null,
      belowGo: go && host ? Math.round(host.getBoundingClientRect().bottom - go.getBoundingClientRect().bottom) : null,
      scroller: s ? { h: s.clientHeight, sh: s.scrollHeight, top: Math.round(s.scrollTop) } : null,
      endText: root?.querySelector('.hl-chapter-end')?.innerText.replace(/\s*\n+\s*/g, ' | ').slice(0, 400),
    };
  };
  // The simulator on a hosted Mac draws seconds behind the page: the picture waits for it.
  const report = async (step) => {
    await post('/probe/report', measure(step));
    await sleep(6000);
    await shot(step);
  };
  const toBottom = async () => {
    const s = e2e().scroller();
    s.scrollTop = s.scrollHeight;
    await sleep(1200);
  };
  const tap = (el) => {
    const r = el.getBoundingClientRect();
    const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerdown', at));
    el.dispatchEvent(new PointerEvent('pointerup', at));
    el.dispatchEvent(new MouseEvent('click', at));
  };

  async function run() {
    const step = localStorage.getItem(STEP_KEY);
    if (step === 'done') return;
    if (step === null) {
      localStorage.clear();
      localStorage.setItem('hilight-chapter-end-seen', 'elsewhere');
      localStorage.setItem('hilight-theme', 'dark');
      localStorage.setItem('hilight-title-page', 'off');
      localStorage.setItem('hilight-first-hint', 'seen');
      localStorage.setItem('hilight-touch-gestures', 'hold-menu');
      localStorage.setItem(STEP_KEY, 'started');
      location.reload();
      return;
    }
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'start', ua: navigator.userAgent });
    const input = await until(() => document.querySelector('input[type="file"][accept*=".epub"]'), 'the file input');
    const blob = await (await fetch('/hilight/starters/es.epub')).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'es.epub', { type: 'application/epub+zip' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await until(() => e2e()?.root() && !e2e().busy() && e2e().words().length > 0, 'the book');
    await sleep(1000);
    document.querySelector('dialog.before-page .frame-close')?.click();
    await until(() => document.querySelector('.book-strip i'), 'the top strip', 90000);
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1) }; };
    const strip = () => ({
      viewport: [innerWidth, innerHeight, devicePixelRatio],
      standalone: matchMedia('(display-mode: standalone)').matches,
      safeTop: getComputedStyle(document.documentElement).getPropertyValue('--top-blur'),
      head: box(document.querySelector('.running-head-title')),
      name: box(document.querySelector('#book-title')),
      strip: box(document.querySelector('.book-strip')),
      parts: [...document.querySelectorAll('.book-strip i')].map((i) => [i.dataset.level, i.style.width]),
    });
    await post('/probe/report', { step: 'strip-before', ...strip() });
    await sleep(6000);
    await shot('strip-before');
    const counts = new Map();
    for (const w of e2e().words()) if (w.dataset.level === '0') counts.set(w.dataset.word, (counts.get(w.dataset.word) ?? 0) + 1);
    const best = [...counts].sort((a, b) => b[1] - a[1]).map(([w]) => w).find((w) => e2e().words().some((x) => x.dataset.word === w && e2e().inView(x)));
    tap(e2e().words().find((x) => x.dataset.word === best && e2e().inView(x)));
    await until(() => e2e().popup(), 'the word panel', 8000);
    const known = [...document.querySelectorAll('.hl-popup button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent).trim() === 'Known');
    known?.click();
    await sleep(1500);
    await post('/probe/report', { step: 'strip-after', word: best, ...strip() });
    await sleep(6000);
    await shot('strip-after');
    await post('/probe/report', { step: 'done' });
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack })));
})();
