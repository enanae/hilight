// Two quick taps on the word panel's buttons, with a real finger and the pause a person leaves between them: does Safari
// enlarge the page, and does the button get both presses? Every case starts on a page of normal size, since Safari keeps
// an enlarged page enlarged when it is loaded again. A report says how much the page was enlarged (`scale`), how many
// presses came, and when each touch and press did (`events`). `alone` leaves out what the app does about it
// (src/app/quick-taps.ts); the bare page has a button and nothing of HiLight's. Run with the iphone-probe workflow and
// `pack` es; ?case=3 starts at that case.
(() => {
  const { sleep, post, until, openTheBook, emptyTheDevice, answerForWiktionary } = window.walk;
  const { hand } = window;
  const query = new URLSearchParams(location.search);
  const listen = () => document.querySelector('.hl-popup .word-panel-low-listen');
  const next = () => document.querySelector('.panel-nav-next');
  const previous = () => window.__e2e.button('Previous word', '.hl-popup');
  const level = () => window.__e2e.button('Learning', '.hl-popup', true);
  const word = () => window.__e2e.words()[0];
  const bare = () => document.querySelector('#bare');

  const CASES = [
    { name: 'a bare page', button: bare, pause: 0.15, alone: true },
    ...[0.05, 0.1, 0.15, 0.25].flatMap((pause) => [
      { name: `Next word, Safari alone, ${pause} s`, button: next, pause, alone: true },
      { name: `Next word, ${pause} s`, button: next, pause },
    ]),
    { name: 'a level', button: level, pause: 0.15 },
    { name: 'Listen', button: listen, pause: 0.15 },
    { name: 'Previous word', button: previous, pause: 0.15 },
    { name: 'a word of the book', button: word, pause: 0.15 },
  ];

  const addressOf = (number) => `${location.pathname}?pack=es&case=${number}`;

  /** A page that is enlarged from its start goes on in a new tab, which begins at normal size. */
  async function goOnInANewTab(number) {
    const link = document.createElement('a');
    Object.assign(link, { href: addressOf(number), target: '_blank', textContent: 'go on' });
    link.style.cssText = 'position:fixed;inset:20% 20% 40%;z-index:99999;background:white';
    document.body.append(link);
    await hand.findThePage();
    await hand.tap(link);
  }

  function showABarePage() {
    const { content } = document.querySelector('meta[name="viewport"]');
    document.open();
    document.write(`<!doctype html><meta name="viewport" content="${content}"><button id="bare" style="touch-action:manipulation;margin:200px 100px;width:100px;height:50px">Press</button>`);
    document.close();
  }

  async function openAWord() {
    answerForWiktionary();
    await openTheBook('spanish');
    await hand.findThePage();
    // Not the first word, so that there is a word before it.
    await hand.tap(window.__e2e.words()[3]);
    await until(window.__e2e.popup, 'the word panel');
    await sleep(1500);
  }

  async function tapTwice({ name, button, pause, alone }) {
    if (button === bare) {
      showABarePage();
      await sleep(1000);
      await hand.findThePage();
    } else await openAWord();
    const target = await until(button, name);
    const events = [];
    const begun = performance.now();
    for (const kind of ['touchstart', 'touchend', 'pointerdown', 'click']) {
      addEventListener(kind, ({ timeStamp }) => events.push(`${kind} ${Math.round(timeStamp - begun)}`), { capture: true, passive: true });
    }
    // Heard before the app's own listener, which then never hears of it.
    if (alone) addEventListener('touchend', (event) => event.stopPropagation(), { capture: true });
    await hand.tapTwice(target, pause);
    await sleep(2000);
    const scale = Math.round(visualViewport.scale * 100) / 100;
    const presses = events.filter((event) => event.startsWith('click')).length;
    const faults = alone ? [] : [...(scale === 1 ? [] : [`the page is enlarged ${scale} times`]), ...(presses === 2 ? [] : [`${presses} presses of 2`])];
    await post('/probe/report', { step: name, scale, presses, events, faults });
  }

  async function run() {
    if (!query.has('case')) {
      await emptyTheDevice();
      localStorage.setItem('hilight-first-hint', 'seen');
      await hand.closeTips();
      return location.replace(addressOf(0));
    }
    const number = Number(query.get('case'));
    if (Math.abs(visualViewport.scale - 1) > 0.01) return goOnInANewTab(number);
    await tapTwice(CASES[number]).catch((error) => post('/probe/report', { step: `${CASES[number].name}: stopped`, faults: [`not reached: ${error.message}`] }));
    if (number + 1 < CASES.length) return location.assign(addressOf(number + 1));
    await hand.end();
    await post('/probe/report', { step: 'done' });
  }

  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: `${error} ${error?.stack ?? ''}` })), { once: true });
})();
