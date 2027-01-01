// What a probe uses to act as a reader's hand on the iPhone, and to look at the page afterwards (Finger.swift). In the
// page: `await hand.tap(element)`, `hand.type('text')`, `hand.keyboardDone()`, `hand.turn('side')`, `hand.faults()`.
(() => {
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const ON_ITS_WAY_IN_MS = 20000;
  /** Turns of 50 ms: a tap was given up after 5 s while the Mac stood still for 28 s at a time (28 Dec 2026). */
  const TURNS_FOR_A_TAP = 1200;
  /** Where the page's left top corner is on the screen, in points; found by a tap (findThePage). */
  let corner = null;
  let keyboard = null;

  /** Asked for again and again: Safari gives up a request that waits for a minute, and a slow Mac can take that long. */
  async function answerTo(number) {
    for (;;) {
      const response = await fetch(`/probe/finger?answer=${number}`).catch(() => null);
      if (response?.status === 200) return response.json();
      await sleep(100);
    }
  }

  const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);

  /** One order done; where the keyboard is afterwards is asked only when there can be one, as that takes seconds. */
  async function order(action, details = {}) {
    const answer = await done(action, details);
    if (keyboard || typing()) keyboard = (await done('keyboard')).keyboard ?? null;
    return answer;
  }

  async function done(action, details = {}) {
    const { number } = await (await fetch('/probe/finger', { method: 'POST', body: JSON.stringify({ action, ...details }) })).json();
    const answer = await answerTo(number);
    if (!answer.ok) throw new Error(`hand, ${action}: ${answer.error} ${(answer.found ?? []).join(', ')}`);
    return answer;
  }

  /**
   * Where the part of the page on screen begins, as getBoundingClientRect counts. Not visualViewport.offsetTop: when
   * Safari has scrolled the page for a field, that says 337 while the boxes on screen begin at 0 (iOS 26.2, 26 Dec 2026).
   */
  const seenFrom = () => ({ x: visualViewport.pageLeft - scrollX, y: visualViewport.pageTop - scrollY });

  /** A place in the page as a place on the screen, also while Safari has the page enlarged or moved. */
  function onScreen(x, y) {
    const from = seenFrom();
    return { x: corner.x + (x - from.x) * visualViewport.scale, y: corner.y + (y - from.y) * visualViewport.scale };
  }

  /**
   * The tap that finds the page, kept from the app while it is under way. Listened for from the start, before the app
   * does: an open word panel listens on the window too, and closed when the tap was between two words (27 Dec 2026).
   */
  let finding = null;
  function keepFromTheApp(event) {
    if (!finding) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const touch = event.touches?.[0];
    if (touch) finding.touched ??= { x: touch.clientX, y: touch.clientY };
  }
  for (const kind of ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) {
    addEventListener(kind, keepFromTheApp, { capture: true, passive: false });
  }

  /** One tap that the app does not get tells where the page is on the screen. Again after a turn. */
  async function findThePage() {
    const tap = { touched: null };
    finding = tap;
    const at = { x: Math.round(innerWidth / 2), y: Math.round(innerHeight / 2) };
    try {
      await order('tap', at);
      for (let i = 0; i < TURNS_FOR_A_TAP && !tap.touched; i++) await sleep(50);
      await sleep(500);
    } finally {
      finding = null;
    }
    const { touched } = tap;
    if (!touched) throw new Error('hand: the tap did not reach the page');
    const from = seenFrom();
    corner = { x: at.x - (touched.x - from.x) * visualViewport.scale, y: at.y - (touched.y - from.y) * visualViewport.scale };
    return corner;
  }

  const middle = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  /** What a finger at the middle of the element would touch, when that is not the element. */
  function coveredBy(el) {
    const { x, y } = middle(el);
    const hit = el.getRootNode().elementFromPoint?.(x, y) ?? document.elementFromPoint(x, y);
    // Any box around it but its own button says that it is scrolled out of sight there.
    const touched = el.contains(hit) || hit?.closest('button, a, label')?.contains(el);
    return touched ? null : `${hit?.tagName}.${hit?.className}`;
  }

  async function atRest(el) {
    for (let last = null, i = 0; i < 40; i++) {
      const now = middle(el);
      if (last && now.x === last.x && now.y === last.y) return now;
      last = now;
      await sleep(80);
    }
    return middle(el);
  }

  /** The middle of the element once it has stopped moving, scrolled to first when it is off screen or under something. */
  async function reach(el) {
    const at = await atRest(el);
    if (coveredBy(el) === null) return at;
    el.scrollIntoView({ block: 'center' });
    return atRest(el);
  }

  async function onElement(action, el, details = {}) {
    let at = await reach(el);
    // A place that is still on its way in is off the screen, or under what it comes over (26 Dec 2026, Vocabulary's search).
    for (const end = Date.now() + ON_ITS_WAY_IN_MS; coveredBy(el) && Date.now() < end; at = await reach(el)) await sleep(500);
    const covered = coveredBy(el);
    if (covered) throw new Error(`a finger there touches ${covered}, not ${el.tagName}.${el.className}`);
    return order(action, { ...onScreen(at.x, at.y), ...details });
  }

  /** Close the keyboard as a reader does, with Safari's own button over it. */
  async function keyboardDone() {
    if (!keyboard) return 'was closed';
    try {
      await order('close-keyboard');
      return 'its tick';
    } catch (error) {
      document.activeElement?.blur();
      await sleep(2000);
      keyboard = (await done('keyboard')).keyboard ?? null;
      return `blur: ${error.message}`;
    }
  }

  /** Where a box with `position: fixed; top: 0` is, as getBoundingClientRect counts. */
  function topOfAFixedBox() {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;visibility:hidden';
    document.body.append(box);
    const { top } = box.getBoundingClientRect();
    box.remove();
    return Math.round(top);
  }

  /** What is on screen as Safari has it. */
  const view = () => ({
    scale: Math.round(visualViewport.scale * 1000) / 1000,
    seen: [visualViewport.offsetLeft, visualViewport.offsetTop, visualViewport.width, visualViewport.height].map(Math.round),
    seenFrom: Object.values(seenFrom()).map(Math.round),
    fixedAt: topOfAFixedBox(),
    window: [innerWidth, innerHeight],
    scrolled: [Math.round(scrollX), Math.round(scrollY)],
    contentWidth: document.documentElement.scrollWidth,
    app: (({ left, top, width, height }) => [left, top, width, height].map(Math.round))(document.querySelector('#app').getBoundingClientRect()),
    keyboard: keyboard?.map(Math.round) ?? null,
  });

  /** Open boxes that a reader can drag sideways though nothing in them is meant to go sideways. */
  function widerThanItsBox() {
    return [...document.querySelectorAll('.modal, .modal-body, .text-sheet, .toc-panel, .vocab-panel, .hl-popup, .diary-content, .practice-content, dialog[open], #app')]
      .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && /auto|scroll/.test(getComputedStyle(el).overflowX))
      .map((el) => `${el.tagName}.${el.className} ${el.scrollWidth} in ${el.clientWidth}`);
  }

  /** What is wrong with the page itself, in words; none of it may be true after any press or typing. */
  function faults() {
    const v = view();
    const found = [];
    if (Math.abs(v.scale - 1) > 0.005) found.push(`the page is enlarged ${v.scale} times`);
    if (v.contentWidth > v.window[0]) found.push(`the page is ${v.contentWidth} px wide in a window of ${v.window[0]}`);
    // On its side the phone's notch takes a strip at each side, which the page keeps clear of (base.css).
    const besideNotch = Math.round(parseFloat(getComputedStyle(document.body).paddingLeft) || 0);
    if (v.scrolled[0] !== 0 || v.app[0] !== besideNotch) found.push(`the page is moved sideways by ${v.scrolled[0] || besideNotch - v.app[0]} px`);
    if (!v.keyboard && (v.scrolled[1] !== 0 || v.seen[1] !== 0 || v.app[1] !== 0)) found.push(`the page is moved up by ${Math.max(v.scrolled[1], v.seen[1], -v.app[1])} px with the keyboard closed`);
    if (!v.keyboard && Math.abs(v.app[3] - v.window[1]) > 1) found.push(`the app is ${v.app[3]} px high in a window of ${v.window[1]}`);
    return [...found, ...widerThanItsBox()];
  }

  window.hand = {
    findThePage,
    faults,
    view,
    keyboardDone,
    seenFrom,
    onScreen,
    tap: (el) => onElement('tap', el),
    hold: (el, seconds = 0.8) => onElement('hold', el, { seconds }),
    drag: (from, to, seconds) => order('drag', { ...onScreen(from.x, from.y), toX: onScreen(to.x, to.y).x, toY: onScreen(to.x, to.y).y, seconds }),
    type: (text) => order('type', { text }),
    /** Before a book is opened: on a long page Safari's own list of what is on it took two minutes to read (26 Dec 2026). */
    closeTips: () => order('close-tips'),
    /** Closes the tab on screen as a reader does: from the menu of the address bar (`menu`) or among all tabs (`overview`). */
    closeTab: (way) => order('close-tab', { text: way }),
    leave: () => order('leave'),
    comeBack: () => order('come-back'),
    /** Another app for some seconds, and Safari again: also for a page that iOS puts to sleep meanwhile. */
    leaveAndComeBack: (seconds = 4) => order('leave-and-come-back', { seconds }),
    /** HiLight as an app of its own: Safari's share menu, "Add to Home Screen", and then the icon. The page left behind in Safari gets no answer. */
    openFromHomeScreen: () => order('open-from-home-screen'),
    look: () => order('look'),
    /** Not through order(): nothing answers after this, not even where the keyboard is. */
    end: () => done('end'),
    async turn(way) {
      await order('turn', { text: way });
      await sleep(3000);
      return findThePage();
    },
  };
})();
