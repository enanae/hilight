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
    const blob = await (await fetch('/hilight/starters/nb.epub')).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'nb.epub', { type: 'application/epub+zip' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await until(() => e2e()?.root() && !e2e().busy() && e2e().words().length > 0, 'the book');
    await sleep(1000);
    document.querySelector('dialog.before-page .frame-close')?.click();
    await sleep(600);
    document.querySelector('#btn-desk').click();
    await sleep(800);
    const contents = await until(() => [...document.querySelectorAll('#desk button')].find((b) => b.textContent.trim().startsWith('Contents')), 'Contents');
    contents.click();
    const link = await until(() => [...document.querySelectorAll('#toc-panel .toc-link')].find((b) => b.textContent.includes('telle dyr')), 'the chapter in Contents');
    await sleep(600);
    link.click();
    await sleep(2500);
    await toBottom();
    await report('closed');

    // Words marked with the word panel, from the chapter's first word to past its last, as Ane reads.
    const s = e2e().scroller();
    s.scrollTop = 0;
    await sleep(800);
    const first = e2e().words().find((w) => e2e().inView(w) && w.textContent.length > 2);
    tap(first);
    await until(() => e2e().popup(), 'the word panel', 8000).catch(() => null);
    await post('/probe/report', { step: 'panel', open: !!e2e().popup(), label: e2e().popupLabel?.() });
    for (let i = 0; i < 150 && e2e().popup(); i++) {
      const buttons = [...document.querySelectorAll('.hl-popup button, .panel-nav-sheet button')];
      const levels = buttons.filter((b) => /Learning|Known|Recognised|Familiar|Unknown|level/i.test(b.getAttribute('aria-label') ?? b.textContent));
      if (i % 2 === 0 && levels.length) levels[i % Math.min(levels.length, 3)].click();
      else (document.querySelector('.panel-nav-next') ?? buttons.find((b) => /Next/.test(b.textContent)))?.click();
      await sleep(350);
    }
    await sleep(2000);
    await report('after-word-mode');
    await toBottom();
    await report('after-word-mode-bottom');

    const toggle = async (step) => {
      const t = e2e().root().querySelector('.hl-end-toggle');
      if (!t) return post('/probe/report', { step, missing: 'toggle' });
      t.scrollIntoView({ block: 'center' });
      await sleep(500);
      t.click();
      await sleep(1500);
      await report(step);
    };
    await toggle('opened');
    await toggle('hidden-again');
    await toBottom();
    await report('hidden-again-bottom');
    await post('/probe/report', { step: 'done' });
  }
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: String(error), stack: error.stack })));
})();
