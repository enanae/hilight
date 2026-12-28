// The top of the reading screen in an app opened from the iPhone's Home Screen, where iOS draws a blur of its own over
// the page (base.css, --top-blur). The hand puts HiLight on the Home Screen from Safari and opens it there; then the
// reading screen is pictured with each way of placing its top in LOOKS, cut out at full size (top-*.png). `pack` ends
// in the colour scheme: es-light or es-dark. Run with the iphone-probe workflow.
(() => {
  const STEP_KEY = 'hilight-probe-home-screen-top';
  const PACK_KEY = 'hilight-probe-pack';
  const { sleep, post, until, openTheBook, answerForWiktionary } = window.walk;
  /** The simulator draws some seconds behind the page. */
  const DRAWN_MS = 5000;

  const band = (px) => `:root { --top-blur: ${px}px !important; }`;
  const STRIP = '#probe-strip { position: fixed; inset: 0 0 auto; height: 12px; background: var(--desk); pointer-events: none; }';
  const FIXED_HEAD = '.running-head-title { position: fixed; inset: 0 0 auto; }';
  const LOOKS = {
    'as-built': '',
    'band-24': band(24),
    'band-12': band(12),
    'band-0': band(0),
    'strip-band-24': band(24) + STRIP,
    'strip-band-12': band(12) + STRIP,
    'strip-over-band-0': band(0) + STRIP + '#probe-strip { z-index: 1; }',
    'strip-under-band-0': band(0) + STRIP + '#probe-strip { z-index: -1; }',
    'fixed-head-band-0': band(0) + FIXED_HEAD,
  };

  answerForWiktionary();

  async function pictureEachLook() {
    const strip = Object.assign(document.createElement('div'), { id: 'probe-strip' });
    const style = document.createElement('style');
    document.head.append(style);
    document.body.prepend(strip);
    for (const [name, css] of Object.entries(LOOKS)) {
      style.textContent = css;
      await sleep(DRAWN_MS);
      const house = document.querySelector('.house-mark')?.getBoundingClientRect();
      await post('/probe/report', { step: name, house: house && [house.top, house.bottom], safeTop: screen.height - innerHeight, scrolls: document.scrollingElement.scrollHeight > innerHeight, faults: [] });
      await post(`/probe/shot?name=top-${name}`);
    }
  }

  async function walkTheHomeScreenApp() {
    if (localStorage.getItem(STEP_KEY) !== 'walk') {
      const { pack } = await (await fetch('/probe/pack')).json();
      localStorage.setItem(STEP_KEY, 'walk');
      localStorage.setItem('hilight-theme', pack.endsWith('dark') ? 'dark' : 'light');
      localStorage.setItem('hilight-first-hint', 'seen');
      return location.reload();
    }
    await openTheBook('spanish');
    await until(() => document.querySelector('.house-mark'), 'the house');
    await pictureEachLook();
    await post('/probe/report', { step: 'done', faults: [] });
    await window.hand.end();
  }

  async function goToTheHomeScreen() {
    if (sessionStorage.getItem(PACK_KEY)) return;
    sessionStorage.setItem(PACK_KEY, 'asked');
    await window.hand.closeTips();
    await window.hand.addToHomeScreen();
    await window.hand.openFromHomeScreen('HiLight');
  }

  async function run() {
    try {
      await (navigator.standalone ? walkTheHomeScreenApp() : goToTheHomeScreen());
    } catch (error) {
      await post('/probe/shot?name=stopped');
      await post('/probe/report', { step: 'error', faults: [`not reached: ${error.message}`] });
      await window.hand.end();
    }
  }
  addEventListener('load', () => void run());
})();
