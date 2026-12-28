// The top of HiLight in an app opened from the iPhone's Home Screen, which iOS 27 blurs unless a fixed strip in one colour
// lies at the top of the page (base.css, .blur-stopper). The hand puts HiLight on the Home Screen from Safari and opens it
// there; then the reading screen and what opens over it are pictured, cut out at full size (top-*.png), and once more
// without the strip, to see that iOS still blurs there and the strip is what stops it. `pack` ends in the colour scheme:
// es-light or es-dark. Run with the iphone-probe workflow, on the Mac with iOS 27 ("mac": "xcode-27").
(() => {
  const STEP_KEY = 'hilight-probe-home-screen-top';
  const PACK_KEY = 'hilight-probe-pack';
  const { sleep, post, until, openTheBook, answerForWiktionary } = window.walk;
  /** The simulator draws some seconds behind the page. */
  const DRAWN_MS = 5000;

  const e2e = () => window.__e2e;
  const press = async (label, within) => (await until(() => e2e().button(label, within), label)).click();
  const openPlace = async (name) => {
    await press('Menu', '#footline');
    await press(name, '#desk');
  };

  answerForWiktionary();

  async function picture(name) {
    await sleep(DRAWN_MS);
    const house = document.querySelector('.house-mark')?.getBoundingClientRect();
    await post('/probe/report', { step: name, house: house && [house.top, house.bottom], faults: [] });
    await post(`/probe/shot?name=top-${name}`);
  }

  async function walkTheHomeScreenApp() {
    if (localStorage.getItem(STEP_KEY) !== 'walk') {
      const { pack } = await (await fetch('/probe/pack')).json();
      localStorage.setItem(STEP_KEY, 'walk');
      localStorage.setItem('hilight-theme', pack.endsWith('dark') ? 'dark' : 'light');
      localStorage.setItem('hilight-first-hint', 'seen');
      return location.reload();
    }
    await picture('start');
    await openTheBook('spanish');
    await until(() => document.querySelector('.house-mark'), 'the house');
    await picture('reading');
    // Vocabulary's Close is in the bottom bar, which stays under it.
    for (const [place, selector, closeIn] of [['Vocabulary', '#vocab-panel.open', '#footline'], ['Settings', 'dialog.frame-page', 'dialog.frame-page']]) {
      await openPlace(place);
      await until(() => document.querySelector(selector), place);
      await picture(place.toLowerCase());
      await press('Close', closeIn);
    }
    await picture('reading-again');
    document.querySelector('.blur-stopper').remove();
    await picture('without-the-strip');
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
