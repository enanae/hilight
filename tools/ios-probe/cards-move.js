// Cards that move over a background that stays still (style guide 2.13; Ane, 27 Dec 2026), in the iPhone's own Safari:
// Practice, Vocabulary and Settings opened and closed, Home and a book opened. Each is done twice. First at its own
// speed, with where the title, the page's paper and the book are in every frame drawn. Then held still partway, for a
// picture: the simulator draws seconds behind the page. Last, Practice is recorded, ten times slower.
// With pack es-home, HiLight is first put on the Home Screen and opened from there, as an app without Safari's bars.
// Run with the iphone-probe workflow (docs/iphone-probe.md). Runs in the app's page.
(() => {
  const STEP_KEY = 'hilight-probe-cards-move';
  const HELD_AT = 0.3;
  const SLOWER = 10;
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const post = (path, data) => fetch(path, { method: 'POST', body: data === undefined ? '' : JSON.stringify(data) }).catch(() => {});
  const report = (step, extra = {}) => post('/probe/report', { step, ...extra });
  const until = async (test, what, ms = 60000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
      const value = test();
      if (value) return value;
    }
    throw new Error(`timed out waiting for ${what}`);
  };
  const e2e = () => window.__e2e;
  const find = (selector) => document.querySelector(selector);
  const pressKey = (key) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const onHomeScreen = () => navigator.standalone === true;

  /** What the app's moves are given as they start: held at a share of their way, or played slower. */
  let asked = null;
  const moves = [];
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...given) {
    const move = animate.apply(this, given);
    if (asked?.heldAt !== undefined) {
      move.pause();
      move.currentTime = asked.heldAt * Number(move.effect.getTiming().duration);
      moves.push(move);
    } else if (asked?.rate) move.playbackRate = asked.rate;
    return move;
  };

  const top = (selector) => {
    const box = find(selector)?.getBoundingClientRect();
    return box && box.height > 0 ? Math.round(box.top) : null;
  };
  const BOOK = '.reader-area.open > .reader-content-area';

  /** Everything at rest: no move of the app's is running. */
  const atRest = () => until(() => !find('.card-moving, .leaving, [data-book-card]'), 'everything at rest', 20000).then(() => sleep(400));

  /** Vocabulary's own title is in the part that slides; the one seen meanwhile is its copy, which stays (page-card.ts). */
  async function framesOf(place, act) {
    const frames = [];
    let going = true;
    const each = () => {
      if (!going) return;
      frames.push({ title: place && (top(`${place} .card-band .frame-title`) ?? top(`${place} .frame-title`)), paper: place && top(`${place} .card-edge`), book: top(BOOK), start: top('#upload-area:not(.hidden) .start-back, [data-book-card] #upload-area') });
      requestAnimationFrame(each);
    };
    requestAnimationFrame(each);
    act();
    await sleep(700);
    going = false;
    await atRest();
    return frames;
  }

  /** What the frames say is wrong, in words (faults-found.mjs). */
  function faultsOf(name, place, frames) {
    const moving = place ? frames.filter(({ paper }) => paper !== null) : frames.filter(({ book }) => book !== null);
    const travelled = moving.map(({ paper, book }) => (place ? paper : book));
    const found = [];
    if (new Set(travelled).size < 3) found.push(`${name}: its card is not seen moving`);
    if (place && new Set(moving.map(({ title }) => title)).size > 1) found.push(`${name}: its title moves`);
    if (find('.card-edge, .card-band, .card-moving')) found.push(`${name}: something of the move is left`);
    return found;
  }

  async function shownHeld(name, act) {
    asked = { heldAt: HELD_AT };
    act();
    await until(() => moves.length > 0, `${name} moving`, 10000);
    await sleep(6000);
    await post(`/probe/shot?name=${name}`);
    asked = null;
    moves.splice(0).forEach((move) => move.play());
    await atRest();
  }

  const openPlace = (key) => () => pressKey(key);
  const close = () => pressKey('Escape');
  const MOVES = [
    ['practice-opens', '.practice-content', openPlace('l')],
    ['practice-closes', '.practice-content', close],
    ['vocabulary-opens', '#vocab-panel', openPlace('v')],
    ['vocabulary-closes', '#vocab-panel', close],
    ['settings-opens', '.settings-book', openPlace(',')],
    ['settings-closes', '.settings-book', close],
    ['home', null, () => e2e().button('Home', '#desk').click()],
    ['book-opens', null, () => [...document.querySelectorAll('button')].find((b) => /Continue reading/.test(b.textContent) && b.getClientRects().length > 0).click()],
  ];
  /** Home is in the menu, which is opened before the move is looked at. */
  async function ready(name) {
    if (name !== 'home') return;
    e2e().button('Menu', '#footline').click();
    await until(() => e2e().button('Home', '#desk'), 'the menu');
    await sleep(800);
  }

  async function openTheBook() {
    const input = await until(() => find('input[type="file"][accept*=".epub"]'), 'the start page');
    const blob = await (await fetch('/probe/book/spanish')).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'spanish.epub', { type: 'application/epub+zip' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await until(() => e2e().words().length > 0 && !e2e().busy(), 'the book open', 120000);
    await sleep(8000);
    // Each place's code is there before its move is measured.
    for (const [name, place, act] of MOVES.filter(([, place]) => place)) {
      act();
      await until(() => (name.endsWith('opens') ? find(`${place}:is(.open, [open]) .frame-title`) : !find(`${place}:is(.open, [open])`)), name);
      await sleep(1500);
    }
  }

  async function run() {
    if (localStorage.getItem(STEP_KEY)) return;
    localStorage.setItem(STEP_KEY, 'started');
    localStorage.setItem('hilight-first-hint', 'seen');
    await report('start', { ua: navigator.userAgent, onHomeScreen: onHomeScreen(), window: [innerWidth, innerHeight], reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
    if (new URLSearchParams(location.search).get('pack') === 'es-home' && !onHomeScreen()) {
      await until(() => find('#upload-area:not(.hidden)'), 'the start page');
      await window.hand.closeTips();
      await window.hand.openFromHomeScreen();
      return;
    }
    await openTheBook();
    for (const [name, place, act] of MOVES) {
      await ready(name);
      const frames = await framesOf(place, act);
      await report(name, { faults: faultsOf(name, place, frames), frames });
    }
    for (const [name, , act] of MOVES) {
      await ready(name);
      await shownHeld(name, act);
    }
    asked = { rate: 1 / SLOWER };
    await post('/probe/record?name=practice');
    await sleep(2000);
    MOVES[0][2]();
    await sleep(4500);
    MOVES[1][2]();
    await sleep(4500);
    await post('/probe/record');
    await report('done');
  }

  addEventListener('load', () => run().catch((error) => report('error', { error: String(error?.stack ?? error) })));
})();
