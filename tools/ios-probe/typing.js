// Types in every text field of the app with a real finger and the iPhone's own keyboard, and looks at the page after
// each step (Ane, 25 Dec 2026: after typing a level's name the page stayed enlarged and cut off, which Chrome never
// does). The fields and the way to each are e2e/lib/text-fields.mjs. A new device for every field. A report's `faults`
// must be empty: the workflow fails otherwise. Run with the iphone-probe workflow; `pack` es, es-side for a phone on
// its side, es-low for the fields low on the screen alone, or es-new-list for the name of a new list ten times over.
(() => {
  const STEP_KEY = 'hilight-probe-typing';
  const { fields: everyField, storeSomethingToRename } = window.__textFields;
  /** One field alone, by its number, to try something out: ?only=7. */
  const only = new URLSearchParams(location.search).get('only');
  const pack = new URLSearchParams(location.search).get('pack');
  const onItsSide = pack === 'es-side';
  /** The fields low on the screen, whose place must end where the keyboard begins (use-out-of-sight.ts). */
  const LOW = ['search in Vocabulary', 'a note in Practice'];
  /** The keyboard closed there after one letter, once (28 Dec 2026). */
  const AGAIN_AND_AGAIN = "a new list's name";
  const TIMES = 10;
  const fields = fieldsOf(pack);
  const { sleep, post, until, report, openTheBook, take, emptyTheDevice, answerForWiktionary } = window.walk;
  const e2e = () => window.__e2e;

  answerForWiktionary();

  function fieldsOf(pack) {
    if (pack === 'es-low') return everyField.filter(({ name }) => LOW.includes(name));
    if (pack === 'es-new-list') return Array(TIMES).fill(everyField.find(({ name }) => name === AGAIN_AND_AGAIN));
    return everyField;
  }

  /** Each time the field loses the focus: what has it then, and the code that took it, when it was code of the page. */
  function focusLostBy(field) {
    const lost = [];
    field.addEventListener('blur', ({ relatedTarget }) => {
      lost.push({ to: relatedTarget?.className ?? null, pageHasFocus: document.hasFocus(), inPage: field.isConnected, code: new Error().stack.split('\n').slice(1, 6) });
    });
    return lost;
  }

  async function typeIn({ name, field, book, way, bookWords }, number) {
    // Two words that an English keyboard would correct, and the space it corrects them at.
    const typed = bookWords ? 'tueste lune ' : 'luz';
    const picture = `${String(number + 1).padStart(2, '0')}-${name.replace(/\W+/g, '-')}`;
    await window.hand.closeTips();
    await openTheBook(book ?? 'spanish');
    if (onItsSide) await window.hand.turn('side');
    else await window.hand.findThePage();
    for (const step of way) await take(step);
    // Asked for each time: a panel may draw its field anew when a definition arrives.
    const input = () => document.querySelector(field);
    await until(() => e2e().visible(input()), `the field for ${name}`);
    await report(`${name}: before`);
    // A field that has the focus as it opens can lie behind the keyboard until the first letter: a tap would hit a key.
    if (lineInSight(input()) || document.activeElement !== input()) await window.hand.tap(input());
    await sleep(1500);
    await report(`${name}: tapped`, { letters: getComputedStyle(input()).fontSize });
    const lost = focusLostBy(input());
    await window.hand.type(typed);
    // On a slow Mac the letters reach the page some seconds after the keys were pressed (28 Dec 2026).
    await until(() => input().value.includes(typed), 'the letters', 20000).catch(() => {});
    await sleep(800);
    // The field the reader types in must be on the part of the screen above the keyboard.
    const box = input().getBoundingClientRect();
    const hidden = !lineInSight(input());
    await report(`${name}: typed`, {
      value: input().value,
      lost,
      faults: [
        ...(input().value.includes(typed) ? [] : [`the field holds "${input().value}", and lost the focus: ${JSON.stringify(lost)}`]),
        ...(hidden ? [`the field is hidden: from ${Math.round(box.top)} to ${Math.round(box.bottom)}`] : []),
        ...foundOutOfSight(),
      ],
    });
    await post(`/probe/shot?name=${picture}-typing`);
    if (name === 'search in Vocabulary') await menuBesideTheSearch();
    const closedWith = await window.hand.keyboardDone();
    const wholePageSeen = () => visualViewport.height > document.querySelector('#app').getBoundingClientRect().height - 1;
    await until(wholePageSeen, 'the keyboard gone', 20000).catch(() => {});
    await sleep(2000);
    await report(`${name}: keyboard closed`, { closedWith, faults: closeOutOfPlace() });
    // The simulator draws some seconds behind the page.
    await sleep(4000);
    await post(`/probe/shot?name=${picture}-after`);
  }

  /** The ⋯ menu beside the search, opened while the keyboard is there, is wholly on the part of the screen above it. */
  async function menuBesideTheSearch() {
    const button = document.querySelector('#vocab-panel .vt-more');
    const menu = () => document.querySelector('.action-menu');
    await window.hand.tap(button);
    await until(menu, 'the menu beside the search');
    await sleep(1500);
    const box = menu().getBoundingClientRect();
    const from = window.hand.seenFrom().y;
    const outside = box.top < from - 1 || box.bottom > from + visualViewport.height + 1;
    const cutTo = menu().clientHeight / menu().scrollHeight;
    await report('the menu beside the search', {
      menu: [Math.round(box.top), Math.round(box.bottom)],
      faults: [
        ...(outside ? [`the menu is from ${Math.round(box.top)} to ${Math.round(box.bottom)}, of ${Math.round(visualViewport.height)} px to see`] : []),
        ...(cutTo < 0.99 && visualViewport.height > 2 * menu().scrollHeight ? [`the menu shows ${Math.round(100 * cutTo)}% of its lines`] : []),
      ],
    });
    await post('/probe/shot?name=menu-beside-the-search');
    await window.hand.tap(button);
    await until(() => !menu(), 'the menu closed');
  }

  /** The field's first line is on the screen above the keyboard, and not cut off by a box that scrolls around it. */
  function lineInSight(field) {
    const box = field.getBoundingClientRect();
    const line = Math.min(box.height, 40);
    const from = window.hand.seenFrom().y;
    if (box.top < from - 1 || box.top + line > from + visualViewport.height + 1) return false;
    const touched = document.elementFromPoint(box.left + box.width / 2, box.top + line / 2);
    return touched === field;
  }

  /** What a list may lose at its top on a phone on its side, where its first line is still seen. */
  const LEAST_LINE_PX = 20;

  /** The top of the list on the part of the screen above the keyboard, where Vocabulary's search puts what it found. */
  function foundOutOfSight() {
    const list = document.querySelector('#vocab-panel.open .vocab-scroll');
    if (!document.activeElement?.matches('.vocab-search') || !list) return [];
    const hiddenBy = window.hand.seenFrom().y - list.getBoundingClientRect().top;
    return hiddenBy > LEAST_LINE_PX ? [`the words found begin ${Math.round(hiddenBy)} px above the screen`] : [];
  }

  /** With the keyboard closed, the row with Close is back at the foot of every open place. */
  function closeOutOfPlace() {
    const foot = document.querySelector('#app').getBoundingClientRect().bottom;
    return [...document.querySelectorAll('.vocab-panel.open > .frame-last, .practice-definitions-sheet > .frame-last')]
      .map((row) => row.getBoundingClientRect())
      .filter(({ height, bottom }) => height === 0 || Math.abs(bottom - foot) > 2)
      .map(({ height, bottom }) => (height === 0 ? 'the row with Close has not come back' : `the row with Close ends at ${Math.round(bottom)}, the app at ${Math.round(foot)}`));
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
