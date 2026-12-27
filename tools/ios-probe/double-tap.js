// Two quick taps on the word panel's buttons, with a real finger: Safari enlarged the page 1.6 times at the second tap on
// Listen (27 Dec 2026), though every button has `touch-action: manipulation` (base.css). Every case starts on a page of
// normal size, since Safari keeps an enlarged page enlarged when it is loaded again. A report says how much the page was
// enlarged (`scale`), how many presses the button got, and how long after the first tap the second came (`gapMs`). The
// bare page has a button and nothing of HiLight's: it was enlarged too, so this is Safari's own doing. Of 15 tries, 8 were
// enlarged, and none of the 4 where the page took the second tap itself. Run with the iphone-probe workflow and `pack`
// es; ?case=3 starts at that case.
(() => {
  const { sleep, post, until, openTheBook, emptyTheDevice, answerForWiktionary } = window.walk;
  const { hand } = window;
  const query = new URLSearchParams(location.search);
  const QUICK_MS = 350;
  const NEAR_PX = 40;

  const listen = () => document.querySelector('.hl-popup .word-panel-low-listen');
  const next = () => document.querySelector('.panel-nav-next');
  const previous = () => window.__e2e.button('Previous word', '.hl-popup');
  const level = () => window.__e2e.button('Learning', '.hl-popup', true);
  const bare = () => document.querySelector('#bare');

  /** The page asks not to be enlarged; Safari still lets a reader enlarge it with two fingers. */
  function askForNoMore() {
    document.querySelector('meta[name="viewport"]').content += ', maximum-scale=1';
  }

  /** The second of two quick taps on a button is taken as a press before Safari makes anything else of it. */
  function takeTheSecondTap() {
    let last = null;
    const onEnd = (event) => {
      const touch = event.changedTouches[0];
      const now = { at: event.timeStamp, x: touch.clientX, y: touch.clientY };
      const second = last !== null && now.at - last.at < QUICK_MS && Math.hypot(now.x - last.x, now.y - last.y) < NEAR_PX;
      last = now;
      const button = event.target.closest?.('button');
      if (!second || !button || !event.cancelable) return;
      event.preventDefault();
      button.click();
    };
    document.addEventListener('touchend', onEnd, { capture: true, passive: false });
  }

  const CASES = [
    { name: 'a bare page', button: bare },
    { name: 'Listen', button: listen },
    { name: 'Next word', button: next },
    { name: 'Previous word', button: previous },
    { name: 'a level', button: level },
    { name: 'Listen, the page asking for no more than its own size', button: listen, change: askForNoMore },
    { name: 'Listen, the second tap taken', button: listen, change: takeTheSecondTap },
    { name: 'Next word, the second tap taken', button: next, change: takeTheSecondTap },
    { name: 'a bare page again', button: bare },
    { name: 'Next word again', button: next },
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

  async function tapTwice({ name, button, change }) {
    if (button === bare) {
      showABarePage();
      await sleep(1000);
      await hand.findThePage();
    } else await openAWord();
    change?.();
    const target = await until(button, name);
    let presses = 0;
    const downs = [];
    document.addEventListener('click', () => presses++, { capture: true });
    // Not pointerdown: Safari sends the page none for the second of two quick taps.
    document.addEventListener('touchstart', ({ timeStamp }) => downs.push(timeStamp), { capture: true, passive: true });
    const startedAt = visualViewport.scale;
    await hand.doubleTap(target);
    await sleep(2000);
    await post('/probe/report', { step: name, startedAt, scale: Math.round(visualViewport.scale * 100) / 100, presses, gapMs: downs.slice(1).map((at, i) => Math.round(at - downs[i])) });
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
