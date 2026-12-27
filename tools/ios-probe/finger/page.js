// What a probe uses to act as a reader's hand on the iPhone, and to look at the page afterwards (Finger.swift). In the
// page: `await hand.tap(element)`, `hand.type('text')`, `hand.keyboardDone()`, `hand.turn('side')`, `hand.faults()`.
(() => {
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  /** Where the page's left top corner is on the screen, in points; found by a tap (findThePage). */
  let corner = null;
  let keyboard = null;

  async function order(action, details = {}) {
    const response = await fetch('/probe/finger', { method: 'POST', body: JSON.stringify({ action, ...details }) });
    const answer = await response.json();
    if (!answer.ok) throw new Error(`hand, ${action}: ${answer.error} ${(answer.found ?? []).join(', ')}`);
    keyboard = answer.keyboard ?? null;
    return answer;
  }

  /** A place in the page as a place on the screen, also while Safari has the page enlarged or moved. */
  function onScreen(x, y) {
    const view = visualViewport;
    return { x: corner.x + (x - view.offsetLeft) * view.scale, y: corner.y + (y - view.offsetTop) * view.scale };
  }

  /** One tap that the app does not get tells where the page is on the screen. Again after a turn. */
  async function findThePage() {
    let touched = null;
    const taken = (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const touch = event.touches?.[0];
      if (touch) touched ??= { x: touch.clientX, y: touch.clientY };
    };
    const KINDS = ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'];
    for (const kind of KINDS) addEventListener(kind, taken, { capture: true, passive: false });
    const at = { x: Math.round(innerWidth / 2), y: Math.round(innerHeight / 2) };
    await order('tap', at);
    for (let i = 0; i < 100 && !touched; i++) await sleep(50);
    await sleep(500);
    for (const kind of KINDS) removeEventListener(kind, taken, { capture: true });
    if (!touched) throw new Error('hand: the tap did not reach the page');
    const view = visualViewport;
    corner = { x: at.x - (touched.x - view.offsetLeft) * view.scale, y: at.y - (touched.y - view.offsetTop) * view.scale };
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
    return hit && (el.contains(hit) || hit.contains(el)) ? null : `${hit?.tagName}.${hit?.className}`;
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
    const at = await reach(el);
    const covered = coveredBy(el);
    if (covered) throw new Error(`a finger there touches ${covered}, not ${el.tagName}.${el.className}`);
    return order(action, { ...onScreen(at.x, at.y), ...details });
  }

  /** Close the keyboard as a reader does, with Safari's own button over it. */
  async function keyboardDone() {
    if (!keyboard) return 'was closed';
    for (const text of ['Done', 'Fertig', 'selected']) {
      try {
        await order('press', { text });
        return text;
      } catch {}
    }
    document.activeElement?.blur();
    return 'blur';
  }

  /** What is on screen as Safari has it. */
  const view = () => ({
    scale: Math.round(visualViewport.scale * 1000) / 1000,
    seen: [visualViewport.offsetLeft, visualViewport.offsetTop, visualViewport.width, visualViewport.height].map(Math.round),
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
    if (v.scrolled[0] !== 0 || v.app[0] !== 0) found.push(`the page is moved sideways by ${v.scrolled[0] || -v.app[0]} px`);
    if (!v.keyboard && (v.scrolled[1] !== 0 || v.seen[1] !== 0 || v.app[1] !== 0)) found.push(`the page is moved up by ${Math.max(v.scrolled[1], v.seen[1], -v.app[1])} px with the keyboard closed`);
    if (!v.keyboard && Math.abs(v.app[3] - v.window[1]) > 1) found.push(`the app is ${v.app[3]} px high in a window of ${v.window[1]}`);
    return [...found, ...widerThanItsBox()];
  }

  window.hand = {
    findThePage,
    faults,
    view,
    keyboardDone,
    onScreen,
    tap: (el) => onElement('tap', el),
    doubleTap: (el) => onElement('double-tap', el),
    hold: (el, seconds = 0.8) => onElement('hold', el, { seconds }),
    drag: (from, to, seconds) => order('drag', { ...onScreen(from.x, from.y), toX: onScreen(to.x, to.y).x, toY: onScreen(to.x, to.y).y, seconds }),
    type: (text) => order('type', { text }),
    leave: () => order('leave'),
    comeBack: () => order('come-back'),
    look: () => order('look'),
    end: () => order('end'),
    async turn(way) {
      await order('turn', { text: way });
      await sleep(3000);
      return findThePage();
    },
  };
})();
