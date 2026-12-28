/**
 * Quicker name marking (stories NM1 to NM6): Name in the low line when a word looks like a name, the whole name of
 * several words with its dashed outline, Ignore on a picked phrase, Undo on an ignored word, the laptop card's line and
 * key I. Names keep their capital, so naming Rosa leaves the colour rosa a word.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);

/** The open word's line: its text, its name button's label and box, and the state line. */
const line = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    if (!popup) return null;
    // A whole name's Ignore is on the line.
    const button = popup.querySelector('.word-panel-low-name-button');
    return {
      label: window.__e2e.labelOf(popup),
      text: popup.querySelector('.word-panel-low')?.textContent ?? null,
      ignored: popup.querySelector('.word-panel-ignored')?.textContent ?? null,
      chosen: popup.querySelector('.level-band-row [aria-pressed="true"]')?.getAttribute('aria-label') ?? null,
      button: button?.textContent.replace(/I$/, '').trim() ?? null,
      box: button ? window.__e2e.rect(button) : null,
      // Ignore beside the levels (R18 Q7), there for every word; Undo on an ignored one.
      ignore: (() => {
        const band = popup.querySelector('.level-band-ignore:not(:disabled)');
        return band ? { ...window.__e2e.rect(band), says: band.lastChild.textContent } : null;
      })(),
      state: popup.querySelector('.panel-message-line')?.textContent ?? null,
      outline: window.__e2e.root().querySelector('.hl-name-guess path') !== null,
    };
  });

/** Whether the nth word printed as `text` wears the name's dots. */
const isNamed = (page, text, nth = 0) => page.evaluate((t, n) => window.__e2e.words().filter((s) => s.textContent === t)[n]?.hasAttribute('data-name') ?? null, text, nth);

async function openNames(ctx, options = {}) {
  const page = await ctx.newPage({ moveOn: false, ...options });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.names);
  return page;
}

/** Open a word as a reader does: a tap (touch) or a right click (mouse); its line is drawn once its lookup is done. */
async function openWord(page, text, nth = 0) {
  const word = await page.wordRect(text, nth, { scroll: true });
  if (page.mobile) await page.longPress(word.x, word.y);
  else await page.rightClick(word.x, word.y);
  await page.waitFor((t) => (window.__e2e.labelOf(window.__e2e.popup()) ?? '').endsWith(t) && !/Looking up/.test(window.__e2e.popup().textContent), { message: `the sheet of "${text}"` }, text);
  await page.settled({ atLeast: 300 });
  return line(page);
}

async function press(page, box) {
  await page.click(box.x, box.y);
  await page.settled({ atLeast: 500 });
}

/** Ane, 28 Dec 2026: the panel stays on the word and says what was ignored; Undo stands where Ignore was. */
async function ignoreStaysOnTheWordAndUndoTakesItBack(ctx, device) {
  const page = await openNames(ctx, device);
  const marta = await openWord(page, 'Marta');
  assert.equal(marta.ignore?.says, 'Ignore', marta.text);
  await press(page, marta.ignore);
  const ignored = await line(page);
  assert.equal(ignored.label, 'Definition of Marta', 'the panel stays on the word');
  assert.match(ignored.ignored ?? '', /not counted in any of your Spanish books, and not shown in Practice/);
  assert.equal(ignored.chosen, null, 'no level is chosen');
  assert.equal(ignored.ignore.says, 'Undo');
  assert.ok(Math.abs(ignored.ignore.x - marta.ignore.x) <= 1 && Math.abs(ignored.ignore.y - marta.ignore.y) <= 1, `Undo is under the finger (${JSON.stringify([marta.ignore, ignored.ignore])})`);
  // “marta” is a word too (a marten), and the capital of a sentence's first word names nobody: ignored as that word.
  const dotted = () => page.evaluate(() => window.__e2e.words('Marta')[0].hasAttribute('data-skip'));
  assert.equal(await dotted(), true, 'Marta wears the dots');
  await press(page, ignored.ignore);
  const back = await line(page);
  assert.deepEqual([back.label, back.ignored, back.chosen, back.ignore.says], [marta.label, null, marta.chosen, 'Ignore'], 'the panel is as it was');
  assert.equal(await dotted(), false, 'Marta is a word again');
}

export async function phoneIgnoreStaysOnTheWordAndUndoTakesItBack(ctx) {
  await ignoreStaysOnTheWordAndUndoTakesItBack(ctx);
}

export async function laptopIgnoreStaysOnTheWordAndUndoTakesItBack(ctx) {
  await ignoreStaysOnTheWordAndUndoTakesItBack(ctx, { width: 1280, height: 800 });
}

/** With "Go to the next word" on, Ignore goes on as a level does. */
export async function ignoreGoesToTheNextWordWhereLevelsDo(ctx) {
  const page = await openNames(ctx, { moveOn: true });
  await press(page, (await openWord(page, 'Marta')).ignore);
  assert.equal((await line(page)).label, 'Definition of vivía');
}

/** The level buttons work on an ignored word: the word is counted again, with the level pressed. */
export async function aLevelOnAnIgnoredWordCountsItAgain(ctx) {
  const page = await openNames(ctx);
  await press(page, (await openWord(page, 'Marta')).ignore);
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.words('Marta')[0].dataset.level === '1', { message: 'Marta is Learning' });
  const now = await line(page);
  assert.deepEqual([now.label, now.ignored, now.chosen], ['Definition of Marta', null, 'Learning']);
  // A name of several words takes the level as one word.
  await press(page, (await openWord(page, 'Ruiz')).box);
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.words('Tomás Ruiz')[0]?.dataset.level === '1', { message: 'Tomás Ruiz is Learning' });
}

export async function rosaIsANameAndTheColourRosaStaysAWord(ctx) {
  const page = await openNames(ctx);
  const rosa = await openWord(page, 'Rosa');
  await press(page, rosa.ignore);
  assert.equal(await isNamed(page, 'Rosa'), true, 'Rosa is a name');
  assert.equal(await isNamed(page, 'rosa'), false, 'the colour rosa stays a word');
}

/** Wait until the whole book has been read: how often each word comes is kept on the device just after. */
const bookIsRead = (page) =>
  page.waitFor(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('hilight-library');
        open.onsuccess = () => {
          const keys = open.result.transaction('books').objectStore('books').getAllKeys();
          keys.onsuccess = () => {
            open.result.close();
            resolve(keys.result.some((key) => String(key).startsWith('words:')));
          };
        };
      }),
    { message: 'the whole book read' },
  );

/** The sentence's first word has a capital either way: the rest of the book tells Rosa, the name, from Casa, a word. */
export async function aNameThatBeginsASentenceIsIgnoredAloneAndAWordThereInEveryForm(ctx) {
  const page = await openNames(ctx);
  await bookIsRead(page);
  await press(page, (await openWord(page, 'Rosa', 1)).ignore);
  assert.equal((await line(page)).ignored, 'The name Rosa is not counted in any of your Spanish books, and not shown in Practice. The word rosa is still counted.');
  assert.equal(await isNamed(page, 'Rosa', 1), true, 'Rosa is a name where she begins the sentence');
  assert.equal(await isNamed(page, 'Rosa'), true, 'and inside the other one');
  const ignored = (text) => page.evaluate((t) => window.__e2e.words(t).map((s) => s.hasAttribute('data-skip')), text);
  assert.deepEqual(await ignored('rosa'), [false], 'the colour rosa stays a word');
  await press(page, (await openWord(page, 'Casa')).ignore);
  assert.deepEqual([await ignored('Casa'), await ignored('casa')], [[true], [true, true]], 'casa is ignored in every form');
}

export async function aNameOfSeveralWordsIsTakenWholeWithItsDashedOutline(ctx) {
  const page = await openNames(ctx);
  const ruiz = await openWord(page, 'Ruiz');
  assert.equal(ruiz.button, 'Ignore all of it');
  assert.match(ruiz.text, /^Tomás Ruiz/);
  assert.match(ruiz.text, /a name\?/);
  const cut = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.word-panel-low-word, .word-panel-low-gloss')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  assert.deepEqual(cut, [], 'the whole name and "a name?" fit beside the button');
  assert.ok(ruiz.outline, 'a dashed outline around the whole name');
  await press(page, ruiz.box);
  const next = await line(page);
  assert.equal(next.label, 'Definition of Tomás Ruiz', 'the panel stays on the whole name');
  assert.equal(next.outline, false, 'the outline goes with the guess');
  assert.equal(await page.evaluate(() => window.__e2e.words().some((s) => s.textContent.startsWith('Tomás') && s.hasAttribute('data-name'))), true, 'Tomás Ruiz is one name');
  const river = await openWord(page, 'Río');
  assert.match(river.text, /^Villanueva del Río/, 'linking words stay inside the name');
  const street = await openWord(page, 'Martín');
  assert.match(street.text, /^San Martín/);
}

export async function anIgnoredNameOpenedAgainOffersUndo(ctx) {
  const page = await openNames(ctx);
  await press(page, (await openWord(page, 'Ruiz')).box);
  await page.key('Escape');
  const name = await openWord(page, 'Tomás Ruiz');
  assert.match(name.ignored ?? '', /^The name Tomás Ruiz is not counted/);
  await press(page, name.ignore);
  assert.equal((await line(page)).ignored, null);
  assert.equal(await page.evaluate(() => window.__e2e.words('Ruiz').length > 0), true, 'Tomás and Ruiz are two words again');
}

export async function aWordWithADefinitionInLowerCaseShowsNoName(ctx) {
  const page = await openNames(ctx);
  const casa = await openWord(page, 'casa');
  assert.equal(casa.button, null, `no Ignore in casa's line (${casa.text})`);
}

export async function aPickedPhraseCanBeNamed(ctx) {
  const page = await openNames(ctx);
  const words = await page.evaluate(() => {
    const all = window.__e2e.words();
    const at = all.findIndex((s) => s.textContent === 'Buenos');
    all[at].scrollIntoView({ block: 'center' });
    return [all[at], all[at + 1]].map((s) => window.__e2e.rect(s));
  });
  const [a, b] = words;
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
  await page.touch('touchStart', [{ x: a.x, y: a.y }]);
  for (let i = 1; i <= steps; i++) {
    await wait(page, 16);
    await page.touch('touchMove', [{ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }]);
  }
  await wait(page, 16);
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
  await page.settled({ atLeast: 500 });
  const box = await page.evaluate(() => {
    const button = window.__e2e.popup().querySelector('.level-band-ignore:not(:disabled)');
    return button ? window.__e2e.rect(button) : null;
  });
  assert.ok(box, 'Ignore beside the phrase levels');
  await press(page, box);
  assert.equal(await page.evaluate(() => window.__e2e.words().some((s) => s.textContent.startsWith('Buenos') && s.hasAttribute('data-name'))), true, 'Buenos Aires is one name');
  const name = await line(page);
  assert.deepEqual([name.label, name.ignore.says], ['Definition of Buenos Aires', 'Undo'], 'its panel takes the place of the phrase');
}

export async function onALaptopTheCardOffersTheWholeNameAndKeyITakesIt(ctx) {
  const page = await openNames(ctx, { width: 1280, height: 800 });
  const ruiz = await openWord(page, 'Ruiz');
  assert.equal(ruiz.button, 'Ignore all of it', `the card's line (${ruiz.text})`);
  assert.ok(ruiz.outline, 'with the dashed outline');
  await page.key('i');
  await page.settled({ atLeast: 500 });
  assert.equal((await line(page)).label, 'Definition of Tomás Ruiz', 'I takes the whole name');
  assert.equal(await page.evaluate(() => window.__e2e.words().some((s) => s.textContent.startsWith('Tomás') && s.hasAttribute('data-name'))), true, 'Tomás Ruiz is one name');
}

/** Vocabulary shows the ignored words behind the dotted "Aa"; a word pressed there keeps its row, so the press can be taken back. */
export async function vocabularyListsTheIgnoredWords(ctx) {
  const page = await openNames(ctx);
  for (const name of ['Marta', 'Rosa']) await press(page, (await openWord(page, name)).ignore);
  await page.key('Escape');
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('.vt-level-row button[aria-label="Ignored, 2"]'), { message: 'the dotted "Aa"' });
  await page.evaluate(() => document.querySelector('.vt-level-row button[aria-label="Ignored, 2"]').click());
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.vt-ignored-list li')].map((row) => row.textContent));
  assert.deepEqual(await rows(), ['martaStop ignoring', 'RosaStop ignoring']);
  await page.clickButton('Stop ignoring', { within: '#vocab-panel' });
  await page.settled({ atLeast: 500 });
  assert.deepEqual(await rows(), ['martaIgnore', 'RosaStop ignoring']);
}

/** The sorting pile shows a name with its capital, on its card and on Undo, which names the last answer (GR3). */
export async function theSortingPileShowsNamesWithTheirCapital(ctx) {
  const page = await openNames(ctx);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort-begin'), { message: 'the start screen' });
  await page.evaluate(() => document.querySelector('.sort-begin').click());
  const shown = () => page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent ?? null);
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: 'the first card' });
  const seen = [];
  // Ties go by the book since PR 765, so the names, met once near the end, come in a later round: Sort more takes it on.
  // A round ends on its review: Save, then Sort N more.
  const next = async () => {
    if ((await shown()) !== null) return shown();
    const save = await page.evaluate(() => {
      const button = [...document.querySelectorAll('.sort-wide')].find((b) => /^Save/.test(b.textContent));
      button?.click();
      return button !== undefined;
    });
    if (!save) return null;
    await page.waitFor(() => document.querySelector('.sort-more, .sort-start-reading'), { message: 'the round end' });
    const more = await page.evaluate(() => {
      const button = document.querySelector('.sort-more');
      button?.click();
      return button !== null;
    });
    if (!more) return null;
    await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: 'the next round' });
    return shown();
  };
  for (let word = await shown(); word !== null && seen.length < 60; word = await next()) {
    seen.push(word);
    await page.key('i');
    await page.waitFor((w) => (document.querySelector('.sort-card:not(.under) .sort-word')?.textContent ?? null) !== w, { message: `the card after ${word}` }, word);
    const line = await page.evaluate(() => document.querySelector('.sort-undo')?.title ?? '');
    if (/^[A-ZÁÉÍÓÚÑ]/.test(word)) {
      assert.match(line, new RegExp(`${word}: Ignored`), `Undo's title names ${word} as written`);
      assert.ok(await page.evaluate((w) => document.querySelector('.sort-undo')?.textContent.startsWith(`Undo ${w.slice(0, 9)}`), word), `Undo names ${word} with its capital`);
    }
    if (seen.length < 20) {
      const rows = await page.evaluate(() => new Set([...document.querySelectorAll('.sort-dots i')].map((d) => Math.round(d.getBoundingClientRect().top + d.getBoundingClientRect().height / 2))).size);
      assert.equal(rows, 1, `the dots stay on one row beside "${line}"`);
    }
  }
  for (const name of ['Aires', 'Buenos']) assert.ok(seen.includes(name), `${name} shown with its capital (${seen.join(', ')})`);
}

/**
 * Ane, 10 Dec ("trying to see what terrenos means"): "Terrenos" in "Guardián de las Llaves y Terrenos de Hogwarts" is
 * written with a capital inside a title, and the line showed only "Terrenos de Hogwarts, a name?". A word with a
 * definition of its own shows it; the whole name's outline and Ignore all of it stay.
 */
export async function aCapitalisedWordWithADefinitionShowsItInsideAGuessedName(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishTerrenos);
  const terrenos = await openWord(page, 'Terrenos');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/terrenos-panel.png`);
  assert.match(terrenos.text, /land, ground/, `the definition shows (${terrenos.text})`);
  assert.doesNotMatch(terrenos.text, /a name\?/);
  assert.equal(terrenos.button, 'Ignore all of it', 'the whole name can still be ignored');
  assert.ok(terrenos.outline, 'its dashed outline stays');
}

/** A name the book left without a full stop after it: Ignore takes the name and not the ordinary word after it (Ane, 13 Dec). */
export async function ignoringANameLeavesTheOrdinaryWordBesideIt(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishGinny);
  const ginny = await openWord(page, 'Ginny');
  assert.notEqual(ginny.button, 'Ignore all of it', 'Ginny alone is the name');
  assert.ok(ginny.ignore, `Ignore beside the levels (${ginny.text})`);
  await press(page, ginny.ignore);
  assert.equal(await isNamed(page, 'Ginny'), true, 'Ginny wears the dots');
  assert.equal(await isNamed(page, 'Ahora'), false, 'Ahora is still a word to read');
}

/**
 * Next and Previous pass the words of a guessed name whose cards look the same: "Rubeus" and "Hagrid" both show "Rubeus
 * Hagrid". A tap still opens either word, and a word of a name with a definition of its own (Terrenos) is a stop.
 */
export async function nextGoesPastANameWithTheSameCard(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-word-mode-all-words', 'on'));
  await page.reload();
  await page.openBook(ctx.books.cardKinds);
  await page.waitForBook();
  const pressed = () => page.evaluate(() => window.__e2e.root().querySelector('.hl-pressed')?.textContent ?? null);
  const goesTo = (key, word) => page.key(key).then(() => page.waitFor((w) => window.__e2e.root().querySelector('.hl-pressed')?.textContent === w, { message: `${key} goes to "${word}"` }, word));
  const openSpan = async (word) => {
    const at = await page.wordRect(word, 0, { scroll: true });
    await page.longPress(at.x, at.y);
    await page.waitFor((w) => window.__e2e.root().querySelector('.hl-pressed')?.textContent === w, { message: `"${word}" open` }, word);
  };
  await openSpan('Rubeus');
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('Rubeus Hagrid'), { message: 'the whole name on the card' });
  await page.waitFor(() => /Hagrid|hagrid/.test(localStorage.getItem('hilight-fetch-ahead-missed') ?? ''), { message: 'Hagrid looked up ahead, with no definition' });
  await goesTo('n', 'con');
  await goesTo('p', 'Rubeus');
  await page.key('Escape');
  await openSpan('Hagrid');
  assert.equal(await pressed(), 'Hagrid', 'a tap opens the second word of the name');
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('Rubeus Hagrid'), { message: 'the same card' });
  await goesTo('p', 'habló');
}
