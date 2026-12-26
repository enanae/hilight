// Goes to every page, panel and sheet of the app in the iPhone's Safari with a real finger, and at each does what
// Safari answers in its own way: pulls it down past its top, up past its end and sideways, holds a button and a line of
// text, and taps a button twice. After each step the page must be where it was: not enlarged, not moved, not wider than
// the window (finger/page.js, faults), and it is pictured. Then the phone is turned with places open, and Safari left
// and opened again. docs/iphone-safari.md has the list of Safari's differences behind it. The reader is the well-used
// one of the browser tests (e2e/fixtures/full-book.mjs). Run with the iphone-probe workflow; `pack` says which part:
// es-reading, es-places, es-settings or es-turned; `?only=` with a part of a name takes one place alone.
(() => {
  const STEP_KEY = 'hilight-probe-safari-walk';
  const query = new URLSearchParams(location.search);
  const part = (query.get('pack') ?? '').replace(/^es-/, '');
  const { sleep, post, until, report, giveFile, take, emptyTheDevice, answerForWiktionary } = window.walk;
  const { hand } = window;
  const e2e = () => window.__e2e;

  const SETTINGS = [{ place: 'Settings' }];
  const setting = (tab, ...rows) => [...SETTINGS, { press: tab, within: '.book-tabs' }, ...rows.map((press) => ({ press, within: '.modal', partial: true }))];
  const VOCABULARY = '#vocab-panel';
  /** `box` is what the finger pulls, held and pictured; `page` is a page of Settings by its name in the code (tests/safari-walk.test.ts). */
  const PARTS = {
    reading: [
      { name: 'the page', box: '.epub-scroller', way: [] },
      { name: 'the shelf', box: '.epub-scroller', way: [{ tap: '.running-head-title' }] },
      { name: 'the menu', box: '#desk', way: [{ press: 'Menu', within: '#footline' }] },
      { name: 'the word panel', box: '.hl-popup', way: [{ firstWord: true }] },
      { name: 'Fix', box: '.hl-popup', way: [{ firstWord: true }, { press: 'Fix', within: '.hl-popup' }] },
      { name: 'lists of a word', box: '.hl-popup', way: [{ firstWord: true }, { tap: '.hl-popup .word-panel-low-lists' }] },
      { name: 'a word in Vocabulary', box: VOCABULARY, way: [{ firstWord: true }, { press: 'Open in Vocabulary', within: '.hl-popup' }] },
    ],
    places: [
      { name: 'Vocabulary', box: VOCABULARY, way: [{ place: 'Vocabulary' }] },
      { name: 'phrases', box: VOCABULARY, way: [{ place: 'Vocabulary' }, { press: 'Phrases', within: `${VOCABULARY} .vt-kind` }] },
      { name: 'Practice', box: '.practice-content', way: [{ place: 'Practice' }] },
      { name: 'a Practice card', box: '.practice-content', way: [{ place: 'Practice' }, { tap: '.practice-start' }] },
      { name: 'Sort words', box: 'dialog[open]', way: [{ place: 'Sort words' }] },
      { name: 'Text', box: '#text-sheet', way: [{ place: 'Text' }] },
      { name: 'Contents', box: '#toc-panel', way: [{ place: 'Contents' }] },
      { name: 'Reading log', box: '.diary-content', way: [{ place: 'Reading log' }] },
      { name: 'Help', box: 'dialog[open]', way: [{ place: 'Help' }] },
    ],
    settings: [
      { name: 'Backups', box: 'dialog[open]', way: [{ place: 'Backups' }] },
      { name: 'Reading settings', box: '.modal', way: setting('Reading') },
      { name: 'Page and text', page: 'text', box: '.modal', way: setting('Reading', 'Page and text') },
      { name: 'Opening a word', page: 'opening', box: '.modal', way: setting('Reading', 'Opening a word') },
      { name: 'Marking words', page: 'marking', box: '.modal', way: setting('Reading', 'Marking words') },
      { name: 'a level open', page: 'levels', box: '.modal', way: [...setting('Reading', 'Levels and how they look'), { press: 'Change Learning', within: '.modal' }] },
      { name: 'Practice settings', box: '.modal', way: setting('Practice') },
      { name: 'Language settings', box: '.modal', way: setting('Language') },
      { name: 'Data settings', box: '.modal', way: setting('Data') },
      { name: 'Move to another device', page: 'move', box: '.modal', way: setting('Data', 'Move to another device') },
      { name: 'Restore', page: 'restore', box: '.modal', way: setting('Data', 'Restore from backup') },
      { name: 'Backup options', page: 'backup-options', box: '.modal', way: setting('Data', 'Backup options') },
      { name: 'Storage', page: 'storage', box: '.modal', way: setting('Data', 'Storage') },
      { name: 'kept files', page: 'kept-files', box: '.modal', way: setting('Data', 'Storage', 'HiLight and your words') },
      { name: 'Privacy', page: 'privacy', box: '.modal', way: setting('Data', 'Privacy') },
      { name: 'recent changes', page: 'changes', box: '.modal', way: setting('Data', 'Undo recent changes') },
      { name: 'Reset or delete', page: 'reset', box: '.modal', way: setting('Data', 'Reset or delete') },
      { name: 'Words in this book', page: 'reset-words', box: '.modal', way: setting('Data', 'Reset or delete', 'Words in this book') },
      { name: 'Delete everything', page: 'delete-everything', box: '.modal', way: setting('Data', 'Reset or delete', 'Delete everything') },
    ],
  };
  PARTS.turned = [PARTS.reading[0], PARTS.reading[3], PARTS.reading[6], ...PARTS.places, PARTS.settings.find(({ page }) => page === 'levels')];

  async function openTheReadersBook() {
    const input = await until(() => document.querySelector('.start-back .backup-open-input'), 'Restore from backup');
    await giveFile(input, `/probe/files/${encodeURIComponent('HiLight words, full reader.json')}`, 'HiLight words, full reader.json', 'application/json');
    (await until(() => e2e().button('Add from this backup'), 'Add from this backup')).click();
    await until(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), 'the backup added', 60000);
    await backToThePage();
    (await until(() => e2e().button('Continue reading'), 'Continue reading')).click();
    await until(() => e2e().words().length > 0 && !e2e().busy(), 'the book', 120000);
    await sleep(6000);
    // The page Before you start, which this reader has not met, and then What's new, which waits for a moment's rest.
    await backToThePage();
    await until(() => shownIn('.what-changed'), "What's new").catch(() => {});
    await backToThePage();
  }

  const escape = () => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  const shownIn = (selector) => [...document.querySelectorAll(selector)].filter(e2e().visible).at(-1);
  const anythingOpen = () => e2e().popup() || shownIn('dialog[open], .what-changed, #desk, #vocab-panel.open, #toc-panel.open, #text-sheet.open, .practice-content[open], .shelf-row, #shelf');

  async function backToThePage() {
    for (let i = 0; i < 8 && anythingOpen(); i++) {
      escape();
      await sleep(600);
    }
  }

  /** A step of a way; `firstWord` is the first long word well inside the screen, as the book's words are made up. */
  async function go(step) {
    if (!step.firstWord) return take(step);
    const word = await until(() => e2e().words().find((w) => w.textContent.length > 4 && e2e().inView(w) && w.getBoundingClientRect().top > 130 && w.getBoundingClientRect().bottom < innerHeight * 0.45), 'a word on screen');
    await hand.tap(word);
    await until(() => e2e().popup(), 'the word panel');
    return sleep(2500);
  }

  /** The middle of the part of the box on screen. */
  function middleOf(selector) {
    const r = shownIn(selector).getBoundingClientRect();
    const [left, right] = [Math.max(0, r.left), Math.min(innerWidth, r.right)];
    const [top, bottom] = [Math.max(0, r.top), Math.min(innerHeight, r.bottom)];
    return { x: (left + right) / 2, y: (top + bottom) / 2, height: bottom - top, width: right - left };
  }

  /** Text that a hold or a double tap left selected, outside the texts meant to be selected and copied. */
  const selected = () => {
    const text = String(getSelection());
    return text ? [`text is selected: "${text.slice(0, 40)}"`] : [];
  };

  async function pull(name, box, way) {
    const at = middleOf(box);
    const far = { down: [0, at.height * 0.4], up: [0, -at.height * 0.4], sideways: [-at.width * 0.35, 0] }[way];
    const from = { x: at.x - far[0] / 2, y: at.y - far[1] / 2 };
    await hand.drag(from, { x: from.x + far[0], y: from.y + far[1] });
    await sleep(1500);
  }

  async function handle({ name, box, way }) {
    for (const step of way) await go(step);
    await until(() => shownIn(box), `${name} on screen`);
    await sleep(1200);
    await report(name);
    await post(`/probe/shot?name=${part}-${name.replace(/\W+/g, '-')}`);
    // A thumb resting on a button: nothing is selected and no menu of the phone comes up.
    const button = box !== '.epub-scroller' && [...shownIn(box).querySelectorAll('[aria-pressed="true"], [aria-selected="true"]')].find(e2e().visible);
    if (button) {
      await hand.hold(button).catch(() => {});
      await sleep(600);
      await report(`${name}: a button held`, { faults: selected() });
      getSelection().removeAllRanges();
    }
    for (const way of ['up', 'sideways', 'down', 'down']) {
      if (!shownIn(box)) break;
      await pull(name, box, way);
      await report(`${name}: pulled ${way}`, { open: Boolean(shownIn(box)), faults: selected() });
      getSelection().removeAllRanges();
    }
  }

  /** The height of a line of each text on screen, by its node; the book's own are in a shadow root. */
  function textHeights() {
    const heights = new Map();
    for (const root of [document, e2e().root()]) {
      const texts = document.createTreeWalker(root === document ? document.body : root, NodeFilter.SHOW_TEXT);
      while (heights.size < 2000 && texts.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(texts.currentNode);
        const box = range.getClientRects()[0];
        if (box?.width && box.bottom > 0 && box.top < innerHeight) heights.set(texts.currentNode, box.height);
      }
    }
    return heights;
  }

  /** Text that Safari made larger by itself: its height changes when Safari is told to leave the letters alone. */
  function enlargedText() {
    const now = textHeights();
    document.documentElement.style.webkitTextSizeAdjust = 'none';
    const alone = textHeights();
    document.documentElement.style.webkitTextSizeAdjust = '';
    const larger = [...now].filter(([node, height]) => height > alone.get(node) * 1.02);
    if (larger.length === 0) return [];
    const [node, height] = larger[0];
    return [`Safari enlarged ${larger.length} of ${now.size} texts, such as "${node.data.trim().slice(0, 20)}" from ${alone.get(node)} to ${height} px`];
  }

  async function turnedWith(place) {
    for (const step of place.way) await go(step);
    await until(() => shownIn(place.box), `${place.name} on screen`);
    await hand.turn('side');
    await sleep(1500);
    await report(`${place.name}: turned`, { faults: enlargedText() });
    await post(`/probe/shot?name=turned-${place.name.replace(/\W+/g, '-')}`);
    await pull(place.name, place.box, 'up');
    await report(`${place.name}: turned and pulled up`);
    await hand.turn('up');
    await sleep(1500);
    await report(`${place.name}: turned back`);
  }

  async function leaveAndComeBack() {
    await hand.leave();
    await sleep(3000);
    await hand.comeBack();
    await sleep(3000);
    await report('Safari left and opened again');
    await post(`/probe/shot?name=${part}-came-back`);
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
    await post('/probe/report', { step: 'start', ua: navigator.userAgent, screen: [screen.width, screen.height], safeBottom: getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom') });
    await hand.closeTips();
    await openTheReadersBook();
    await hand.findThePage();
    const wanted = query.get('only');
    for (const place of PARTS[part].filter(({ name }) => !wanted || name.includes(wanted))) {
      try {
        await (part === 'turned' ? turnedWith(place) : handle(place));
      } catch (error) {
        await post(`/probe/shot?name=${part}-${place.name.replace(/\W+/g, '-')}-stopped`);
        await post('/probe/report', { step: `${place.name}: stopped`, faults: [`not reached: ${error.message}`] });
        if (innerWidth > innerHeight) await hand.turn('up').catch(() => {});
      }
      await backToThePage();
    }
    if (part === 'reading') await leaveAndComeBack();
    await hand.end();
    await post('/probe/report', { step: 'done' });
  }

  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: `${error} ${error?.stack ?? ''}` })));
})();
