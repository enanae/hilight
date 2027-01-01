// The word panel put together by the reader, its editor and Sort, on the iPhone, in dark: after each press a picture at
// rest, and where the panel's edge was in every frame on the way, which should go one way only (Ane, 29 Dec 2026: "still
// quite glitchy"). Run with the iphone-probe workflow, pack es-panel or es-sort.
(() => {
  const STEP_KEY = 'hilight-probe-film-walk';
  const { sleep, post, until, report, openTheBook, take, emptyTheDevice, answerForWiktionary } = window.walk;
  const as = (look, ...ids) => ids.map((id) => ({ id, look }));
  /** As Ane's own panel on 29 Dec 2026. */
  const PANEL = {
    letters: 2,
    line: [...as('line', 'word'), ...as('icon', 'listen'), ...as('line', 'definition'), { id: 'times', look: 'icon', side: 'end' }, { id: 'more', look: 'icon', side: 'end' }],
    shown: [],
    rows: [as('name', 'levels'), [...as('icon', 'previous'), ...as('name', 'next'), ...as('icon', 'ignore')]],
    more: { line: [], shown: ['family', 'sentence', 'wordParts', 'definitions', 'forms'], rows: [[...as('both', 'edit'), ...as('icon', 'fix', 'lists', 'vocabulary')]] },
  };
  /** A step back of less than this, in px, is no turn. */
  const TURN_PX = 3;
  /** The simulator draws seconds behind the page. */
  const DRAWN_MS = navigator.userAgent.includes('iPhone') ? 4000 : 0;
  answerForWiktionary();

  const find = (selector) => [...document.querySelectorAll(selector)].find((one) => one.getClientRects().length > 0) ?? null;
  const part = (id) => () => {
    const frame = document.querySelector(`.hl-popup [data-panel-part="${id}"]`);
    return frame && (frame.classList.contains('own-line-part') ? frame.firstElementChild : frame);
  };
  const button = (name, within = 'body') => () => window.__e2e.button(name, within, true);
  const top = (selector) => {
    const box = find(selector)?.getBoundingClientRect();
    return box ? Math.round(box.top) : null;
  };

  /** The panel has its new height at once; its paper is what is seen to move (use-top-edge.ts). */
  function edge() {
    const panel = find('.hl-popup');
    if (!panel) return null;
    const moved = getComputedStyle(panel, '::before').transform;
    return Math.round(panel.getBoundingClientRect().top + (moved === 'none' ? 0 : new DOMMatrix(moved).m42));
  }

  /** Where the panel and the settings' or Sort's sheet are in every frame that differs from the one before. */
  function watch() {
    const frames = [];
    const began = performance.now();
    let going = true;
    const look = () => {
      if (!going) return;
      const now = { panel: edge(), word: top('.hl-popup .word-panel-low-word'), settings: top('.part-settings'), sort: top('.sort'), card: top('.sort-card:not(.under) .sort-word') };
      if (JSON.stringify(now) !== JSON.stringify(frames.at(-1)?.now)) frames.push({ ms: Math.round(performance.now() - began), now });
      // Once the picture is drawn: what is put right before that is never seen.
      requestAnimationFrame(() => setTimeout(look));
    };
    look();
    return () => {
      going = false;
      return frames;
    };
  }

  /** What turned round on its way: it went one way and then the other. */
  function turns(frames) {
    return Object.keys(frames[0].now).flatMap((name) => {
      const places = frames.map(({ now }) => now[name]).filter((place) => place !== null);
      const steps = places.slice(1).map((place, i) => place - places[i]).filter((step) => Math.abs(step) >= TURN_PX);
      const isTurned = steps.some((step) => step > 0) && steps.some((step) => step < 0);
      return isTurned ? [`${name} went both ways: ${places.join(' ')}`] : [];
    });
  }

  let count = 0;
  async function step(name, target) {
    const element = await until(target, name);
    const stop = watch();
    await window.hand.tap(element);
    await sleep(2500);
    const frames = stop();
    await report(name, { faults: turns(frames), frames: frames.slice(0, 40).map(({ ms, now }) => [ms, ...Object.values(now)]) });
    await sleep(DRAWN_MS);
    await post(`/probe/shot?name=${String(++count).padStart(2, '0')}-${name.replaceAll(' ', '-')}`);
  }

  const EDITOR = [
    ['a word', () => window.__e2e.words('casa')[0]],
    ['next', part('next')],
    ['next again', part('next')],
    ['more', part('more')],
    ['edit panel', part('edit')],
    ['settings of edit', part('edit')],
    ['settings of next', part('next')],
    ['back', button('Back', '.edit-panel-bar')],
    ['add', button('Add', '.edit-panel-bar')],
    ['back from add', button('Back', '.edit-panel-bar')],
    ['done', button('Done', '.edit-panel-bar')],
    ['next at the end', part('next')],
  ];
  const SORT = [
    ['sort start', button('Sort ', '.sort')],
    ['show', button('Show the definition', '.sort')],
    ['known', button('Known', '.sort')],
    ['show again', button('Show the definition', '.sort')],
    ['learning', button('Learning', '.sort')],
  ];

  async function run() {
    const stage = localStorage.getItem(STEP_KEY);
    if (stage === 'done') return;
    if (stage === null) {
      await emptyTheDevice();
      localStorage.setItem('hilight-first-hint', 'seen');
      localStorage.setItem('hilight-theme', 'dark');
      localStorage.setItem('hilight-word-panel', JSON.stringify({ all: { now: PANEL } }));
      localStorage.setItem(STEP_KEY, 'walk');
      return location.reload();
    }
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'start', ua: navigator.userAgent, screen: [screen.width, screen.height] });
    await window.hand.closeTips();
    await openTheBook('spanish');
    await window.hand.findThePage();
    const isSort = new URLSearchParams(location.search).get('pack')?.endsWith('sort');
    if (isSort) await take({ place: 'Sort words' });
    for (const [name, target] of isSort ? SORT : EDITOR) await step(name, target);
    await window.hand.end();
    await post('/probe/report', { step: 'done' });
  }

  addEventListener('load', () => run().catch(async (error) => {
    await post('/probe/report', { step: 'error', error: `${error} ${error?.stack ?? ''}` });
    await post('/probe/shot?name=error');
  }));
})();
