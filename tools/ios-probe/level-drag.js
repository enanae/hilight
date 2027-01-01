// Drags the cards in Settings, Levels and how they look, with a real finger, and looks whether each settles in the list
// when the finger lifts (Ane, 27 Dec 2026: a card stayed lifted, half over the next one; Chrome never does this). Run
// with the iphone-probe workflow; `pack` is not used.
(() => {
  const STEP_KEY = 'hilight-probe-level-drag';
  const { sleep, post, until, report, openTheBook, take, emptyTheDevice, answerForWiktionary } = window.walk;
  const level = (id, name, style, color) => ({ id, name, style, color });
  const LEVELS = [
    level(0, 'Unknown', 'underline', 'violet'),
    level(1, 'Hard', 'highlight', 'red'),
    level(3, 'Learning', 'highlight', 'amber'),
    level(4, 'Almost', 'highlight', 'green'),
    level(2, 'Known', 'none', 'grey'),
  ];
  const DRAGS = [
    { name: 'Hard', places: 1, then: ['Unknown', 'Learning', 'Hard', 'Almost', 'Known'] },
    { name: 'Hard', places: -1, then: ['Unknown', 'Hard', 'Learning', 'Almost', 'Known'] },
    { name: 'Almost', places: -2, then: ['Unknown', 'Almost', 'Hard', 'Learning', 'Known'] },
  ];

  answerForWiktionary();
  const cards = () => [...document.querySelectorAll('.level-card')];
  const nameOf = (card) => card.getAttribute('aria-label');
  const cardNamed = (name) => cards().find((card) => nameOf(card) === name);

  async function drag({ name, places, then }) {
    const card = cardNamed(name);
    const step = card.getBoundingClientRect().height + 8;
    const box = card.querySelector('.level-handle').getBoundingClientRect();
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    // A little past the place, as a finger stops; and beside the handle.
    await window.hand.drag(from, { x: from.x + 40, y: from.y + places * step + 12 }, 0.2);
    await sleep(1500);
    const order = cards().map(nameOf);
    const lifted = cards().filter((one) => one.classList.contains('level-card-dragging') || one.style.transform);
    await report(`${name} dragged by ${places}`, {
      order,
      faults: [
        ...lifted.map((one) => `the card ${nameOf(one)} stayed lifted, ${one.style.transform}`),
        ...(String(order) === String(then) ? [] : [`the order is ${order.join(', ')}`]),
      ],
    });
    await sleep(4000);
    await post(`/probe/shot?name=${name}-by-${places}`);
  }

  async function run() {
    const stage = localStorage.getItem(STEP_KEY);
    if (stage === 'done') return;
    if (stage === null) {
      await emptyTheDevice();
      localStorage.setItem('hilight-first-hint', 'seen');
      localStorage.setItem('hilight-levels', JSON.stringify(LEVELS));
      localStorage.setItem(STEP_KEY, 'walk');
      return location.reload();
    }
    localStorage.setItem(STEP_KEY, 'done');
    await post('/probe/report', { step: 'start', ua: navigator.userAgent, screen: [screen.width, screen.height] });
    await window.hand.closeTips();
    await openTheBook('spanish');
    await window.hand.findThePage();
    await take({ place: 'Settings' });
    await take({ press: 'Levels and how they look', within: '.modal', partial: true });
    await until(() => cards().length === LEVELS.length, 'the levels');
    cardNamed('Learning').scrollIntoView({ block: 'center' });
    await sleep(1000);
    for (const one of DRAGS) await drag(one);
    await window.hand.end();
    await post('/probe/report', { step: 'done' });
  }

  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: `${error} ${error?.stack ?? ''}` })));
})();
