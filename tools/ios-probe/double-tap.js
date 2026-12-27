// Two quick taps on the word panel's buttons, with a real finger: Safari enlarged the page 1.6 times at the second tap on
// Listen (27 Dec 2026), though every button has `touch-action: manipulation` (base.css). Says for each button whether the
// page was enlarged and how many presses it got; then tries Listen again with one thing changed at a time. Run with the
// iphone-probe workflow and `pack` es.
(() => {
  const STEP_KEY = 'hilight-probe-double-tap';
  const { sleep, post, until, openTheBook, emptyTheDevice, answerForWiktionary } = window.walk;
  const { hand } = window;
  const listen = () => document.querySelector('.hl-popup .word-panel-low-listen');
  const rule = (css) => () => {
    const sheet = document.createElement('style');
    sheet.textContent = css;
    document.head.append(sheet);
    return () => sheet.remove();
  };
  const listener = (kind, act) => () => {
    document.addEventListener(kind, act, { capture: true, passive: false });
    return () => document.removeEventListener(kind, act, { capture: true });
  };
  const nothing = () => () => {};

  const CASES = [
    { name: 'Listen', button: listen },
    { name: 'Next word', button: () => document.querySelector('.panel-nav-next') },
    { name: 'a level', button: () => window.__e2e.button('Learning', '.hl-popup', true) },
    { name: 'Listen, its line without touch-action none', button: listen, change: rule('.word-panel-low { touch-action: manipulation !important; }') },
    { name: 'Listen, all of the panel with touch-action manipulation', button: listen, change: rule('.hl-popup, .hl-popup * { touch-action: manipulation !important; }') },
    { name: 'Listen, its drawing not touched', button: listen, change: rule('.word-panel-low-listen * { pointer-events: none !important; }') },
    { name: 'Listen, with a listener for dblclick', button: listen, change: listener('dblclick', (event) => event.preventDefault()) },
    { name: 'Listen, with a listener for touchstart', button: listen, change: listener('touchstart', () => {}) },
    { name: 'Listen, as at first', button: listen },
  ];

  /** Back to the page's own size: Safari keeps an enlarged page enlarged, also when it is loaded again. */
  async function shrink() {
    const meta = document.querySelector('meta[name="viewport"]');
    const { content } = meta;
    meta.content = `${content}, maximum-scale=1`;
    await sleep(1500);
    meta.content = content;
    await sleep(1500);
    return visualViewport.scale;
  }

  async function tapTwice({ name, button, change = nothing }) {
    const undo = change();
    const target = await until(button, name);
    let presses = 0;
    const count = () => presses++;
    target.addEventListener('click', count);
    const { left, width } = target.getBoundingClientRect();
    await hand.doubleTap(target);
    await sleep(2000);
    const scale = Math.round(visualViewport.scale * 100) / 100;
    target.removeEventListener('click', count);
    undo();
    const shrunkTo = scale === 1 ? 1 : await shrink();
    await post('/probe/report', { step: name, scale, presses, at: [Math.round(left), Math.round(width)], touchAction: getComputedStyle(target).touchAction, shrunkTo });
  }

  async function run() {
    const stage = localStorage.getItem(STEP_KEY);
    if (stage === 'done') return;
    if (stage === null) {
      await emptyTheDevice();
      localStorage.setItem('hilight-first-hint', 'seen');
      localStorage.setItem(STEP_KEY, 'walk');
      return location.reload();
    }
    localStorage.setItem(STEP_KEY, 'done');
    answerForWiktionary();
    await hand.closeTips();
    await openTheBook('spanish');
    await hand.findThePage();
    await hand.tap(window.__e2e.words()[0]);
    await until(window.__e2e.popup, 'the word panel');
    await sleep(1500);
    for (const one of CASES) await tapTwice(one).catch((error) => post('/probe/report', { step: `${one.name}: stopped`, faults: [`not reached: ${error.message}`] }));
    await hand.end();
    await post('/probe/report', { step: 'done' });
  }

  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: `${error} ${error?.stack ?? ''}` })));
})();
