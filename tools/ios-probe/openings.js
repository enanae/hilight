// What a reader sees from the press on HiLight's icon on the Home Screen until the book is there (Ane, 29 Dec 2026: "glitchy
// looking loading sequence"). The hand puts HiLight on the Home Screen, a book is opened in it, and openings.mjs then opens
// it from its icon with each step held for a picture, and once more for a film. With `from`, HiLight is put on the Home
// Screen from that version and opened again after the update: iOS may keep the launch picture it was given then.
// `pack` ends in the colours: es-dark-nosw or es-light-nosw. Always -nosw: the service worker's copies cannot be held back.
(() => {
  const STEP_KEY = 'hilight-probe-openings';
  const ASKED_KEY = 'hilight-probe-asked';
  const { sleep, post, openTheBook } = window.walk;

  /** What the page itself says of its top: read from every opening. */
  const top = () => ({
    colours: [...document.querySelectorAll('meta[name="theme-color"]')].map((meta) => meta.content),
    top: document.documentElement.dataset.top ?? null,
    window: [innerWidth, innerHeight],
    screen: [screen.width, screen.height],
  });

  async function inTheHomeScreenApp() {
    if (localStorage.getItem(STEP_KEY)) {
      await sleep(5000);
      return post('/probe/report', { step: 'opened', ...top(), faults: [] });
    }
    const { pack } = await (await fetch('/probe/pack')).json();
    localStorage.setItem('hilight-theme', pack.includes('dark') ? 'dark' : 'light');
    localStorage.setItem('hilight-first-hint', 'seen');
    await openTheBook('spanish');
    localStorage.setItem(STEP_KEY, 'ready');
    await sleep(5000);
    await post('/probe/openings');
  }

  async function goToTheHomeScreen() {
    if (sessionStorage.getItem(ASKED_KEY)) return;
    sessionStorage.setItem(ASKED_KEY, 'asked');
    const { pack } = await (await fetch('/probe/pack')).json();
    await post(`/probe/appearance?look=${pack.includes('dark') ? 'dark' : 'light'}`);
    // Without a first report Safari is started again after some minutes (server.mjs), and this takes longer.
    await post('/probe/report', { step: 'asked', faults: [] });
    await window.hand.closeTips();
    await window.hand.openFromHomeScreen();
  }

  addEventListener('load', async () => {
    try {
      await (navigator.standalone ? inTheHomeScreenApp() : goToTheHomeScreen());
    } catch (error) {
      await post('/probe/shot?name=stopped');
      await post('/probe/report', { step: 'error', faults: [`not reached: ${error.message}`] });
    }
  });
})();
