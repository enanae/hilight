// Types in every text field of the app with a real finger and the iPhone's own keyboard, and looks at the page after
// each step (Ane, 25 Dec 2026: after typing a level's name the page stayed enlarged and cut off, which Chrome never
// does). The fields and the way to each are e2e/lib/text-fields.mjs. A new device for every field. A report's `faults`
// must be empty: the workflow fails otherwise. Run with the iphone-probe workflow; `pack` es, or es-side for a phone on
// its side.
(() => {
  const STEP_KEY = 'hilight-probe-typing';
  const { fields, storeSomethingToRename } = window.__textFields;
  /** One field alone, by its number, to try something out: ?only=7. */
  const only = new URLSearchParams(location.search).get('only');
  const onItsSide = new URLSearchParams(location.search).get('pack') === 'es-side';
  const { sleep, post, until, report, openTheBook, take, emptyTheDevice, answerForWiktionary } = window.walk;
  const e2e = () => window.__e2e;

  answerForWiktionary();

  async function typeIn({ name, field, book, way, bookWords }, number) {
    // Two words that an English keyboard would correct, and the space it corrects them at.
    const typed = bookWords ? 'tueste lune ' : 'luz';
    const picture = `${String(number + 1).padStart(2, '0')}-${name.replace(/\W+/g, '-')}`;
    await openTheBook(book ?? 'spanish');
    if (onItsSide) await window.hand.turn('side');
    else await window.hand.findThePage();
    for (const step of way) await take(step);
    // Asked for each time: a panel may draw its field anew when a definition arrives.
    const input = () => document.querySelector(field);
    await until(() => e2e().visible(input()), `the field for ${name}`);
    await report(`${name}: before`);
    await window.hand.tap(input());
    await sleep(1500);
    await report(`${name}: tapped`, { letters: getComputedStyle(input()).fontSize });
    await window.hand.type(typed);
    await sleep(800);
    // The field the reader types in must be on the part of the screen above the keyboard.
    const box = input().getBoundingClientRect();
    const from = window.hand.seenFrom().y;
    const hidden = box.top < from - 1 || box.bottom > from + visualViewport.height + 1;
    await report(`${name}: typed`, {
      value: input().value,
      faults: [
        ...(input().value.includes(typed) ? [] : [`the field holds "${input().value}"`]),
        ...(hidden ? [`the field is hidden: from ${Math.round(box.top)} to ${Math.round(box.bottom)}`] : []),
        ...foundOutOfSight(),
      ],
    });
    await post(`/probe/shot?name=${picture}-typing`);
    const closedWith = await window.hand.keyboardDone();
    await sleep(2000);
    await report(`${name}: keyboard closed`, { closedWith });
    // The simulator draws some seconds behind the page.
    await sleep(4000);
    await post(`/probe/shot?name=${picture}-after`);
  }

  /** The top of the list on the part of the screen above the keyboard, where Vocabulary's search puts what it found. */
  function foundOutOfSight() {
    const list = document.querySelector('#vocab-panel.open .vocab-scroll');
    if (!document.activeElement?.matches('.vocab-search') || !list) return [];
    const hiddenBy = window.hand.seenFrom().y - list.getBoundingClientRect().top;
    return hiddenBy > 1 ? [`the words found begin ${Math.round(hiddenBy)} px above the screen`] : [];
  }

  const goesOn = (number) => only === null && number + 1 < fields.length;

  // Every field takes three loads of the app: the device emptied, what the walk needs stored, and the walk.
  async function run() {
    const at = localStorage.getItem(STEP_KEY) ?? `${only ?? 0} empty`;
    if (at === 'done') return;
    const [number, stage] = [Number(at.split(' ')[0]), at.split(' ')[1]];
    if (stage === 'empty') {
      await emptyTheDevice();
      localStorage.setItem(STEP_KEY, `${number} store`);
      return location.reload();
    }
    if (stage === 'store') {
      await storeSomethingToRename();
      localStorage.setItem('hilight-first-hint', 'seen');
      localStorage.setItem(STEP_KEY, `${number} walk`);
      return location.reload();
    }
    if (number === 0) await post('/probe/report', { step: 'start', ua: navigator.userAgent, screen: [screen.width, screen.height] });
    localStorage.setItem(STEP_KEY, goesOn(number) ? `${number + 1} empty` : 'done');
    try {
      await typeIn(fields[number], number);
    } catch (error) {
      await post(`/probe/shot?name=${String(number + 1).padStart(2, '0')}-stopped`);
      await post('/probe/report', { step: `${fields[number].name}: stopped`, faults: [`not reached: ${error.message}`] });
    }
    if (goesOn(number)) return location.reload();
    await window.hand.end();
    await post('/probe/report', { step: 'done' });
  }

  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: `${error} ${error?.stack ?? ''}` })));
})();
