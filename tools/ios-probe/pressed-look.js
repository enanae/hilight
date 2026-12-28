// Presses the bottom bar's buttons with a real finger and looks whether they still look pressed afterwards (Ane, 28 Dec
// 2026: on her iPhone a square of the pressed button's tint stayed behind ⋯). After each press every button of the page
// is asked, at once and for some seconds, and a picture shows what Safari has drawn, which can differ. `faults` must be
// empty: the workflow fails otherwise. Run with the iphone-probe workflow; `pack` ends in the colour scheme: es-light or es-dark.
(() => {
  const STEP_KEY = 'hilight-probe-pressed-look';
  const theme = new URLSearchParams(location.search).get('pack')?.endsWith('dark') ? 'dark' : 'light';
  const { sleep, post, until, report, openTheBook, emptyTheDevice, answerForWiktionary } = window.walk;
  /** A press fades in 0.15 s; what still looks pressed after this stays so. */
  const FADED_MS = 1200;

  answerForWiktionary();

  const nameOf = (el) => el.id || el.getAttribute('aria-label') || el.className;
  const allButtons = () => [document, document.querySelector('.book-host')?.shadowRoot].flatMap((root) => [...(root?.querySelectorAll('button, a[href]') ?? [])]);

  /** Every button that is pressed as far as the page knows, with why. */
  function pressed() {
    return allButtons()
      .map((el) => ({ name: nameOf(el), active: el.matches(':active'), hover: el.matches(':hover'), underFinger: el.classList.contains('under-finger'), busy: el.getAttribute('aria-busy') === 'true' }))
      .filter(({ active, underFinger, busy }) => active || underFinger || busy);
  }

  /** The fills in the bottom bar, as the page has them. */
  const fills = () =>
    Object.fromEntries(
      [...document.querySelectorAll('#footline button, .footline-end, .footline-levels-face')].map((el) => {
        const { backgroundImage, backgroundColor } = getComputedStyle(el);
        return [nameOf(el), `${backgroundColor} ${backgroundImage.replace('linear-gradient', '')} wash ${getComputedStyle(el).getPropertyValue('--hover-wash')} hover ${el.matches(':hover')}`];
      }),
    );

  async function look(step) {
    const soon = pressed();
    await sleep(FADED_MS);
    const later = pressed();
    await sleep(1500);
    await report(step, { soon, later, fills: fills(), hovers: matchMedia('(hover: hover)').matches, faults: later.map(({ name }) => `${name} still looks pressed`) });
    // The simulator draws some seconds behind the page.
    await sleep(3000);
    await post(`/probe/shot?name=${theme}-${step.replace(/\W+/g, '-')}`);
  }

  const button = (id) => until(() => document.getElementById(id), id);
  const pressAndLook = async (id, step) => {
    await window.hand.tap(await button(id));
    await look(step);
  };

  async function walk() {
    await window.hand.closeTips();
    await openTheBook('spanish');
    await window.hand.findThePage();
    await look('before any press');
    await pressAndLook('btn-desk', 'menu opened');
    await pressAndLook('btn-desk', 'menu closed');
    await pressAndLook('btn-desk', 'menu opened again');
    await pressAndLook('btn-contents', 'menu closed by the book');
    await pressAndLook('btn-contents', 'contents opened');
    // The list of chapters lies over the bar on a phone, with a Close of its own.
    await window.hand.tap(await until(() => [...document.querySelectorAll('.frame-close')].find((el) => el.checkVisibility()), 'Close'));
    await look('contents closed');
    // A finger held, and one that slides off the button upwards, as at the start of the way Home.
    await window.hand.hold(await button('btn-desk'), 1.2);
    await look('menu held');
    if (document.getElementById('btn-desk').getAttribute('aria-expanded') === 'true') await pressAndLook('btn-desk', 'menu closed after the hold');
    const box = (await button('btn-desk')).getBoundingClientRect();
    const from = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    await window.hand.drag(from, { x: from.x, y: from.y - 200 }, 0.2);
    await look('slid up from the menu button');
    // Another app while the menu is open, and back.
    await window.hand.tap(await button('btn-desk'));
    await window.hand.leaveAndComeBack(4);
    await look('back from another app');
  }

  async function run() {
    const stage = localStorage.getItem(STEP_KEY) ?? 'empty';
    if (stage === 'done') return;
    if (stage === 'empty') {
      await emptyTheDevice();
      localStorage.setItem(STEP_KEY, 'walk');
      localStorage.setItem('hilight-theme', theme);
      localStorage.setItem('hilight-first-hint', 'seen');
      return location.reload();
    }
    localStorage.setItem(STEP_KEY, 'done');
    try {
      await walk();
      await post('/probe/report', { step: 'done', faults: [] });
    } catch (error) {
      await post('/probe/shot?name=stopped');
      await post('/probe/report', { step: 'error', faults: [`not reached: ${error.message}`] });
    }
    await window.hand.end();
  }
  addEventListener('load', () => void run());
})();
