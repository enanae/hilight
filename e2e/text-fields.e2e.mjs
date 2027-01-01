/**
 * Safari on an iPhone enlarges the whole page when a field with letters under 16 px is tapped, and leaves it enlarged
 * (Ane, 25 Dec 2026, after typing a level's name). Chrome never does, so the size of the letters is what is tested
 * here, in every field a reader types in, at each size of touch screen.
 * Every field also has the one look of text-fields.css, and the keyboard never corrects a word being learned.
 */
import assert from 'node:assert/strict';
import { storeSomethingToRename, TEXT_FIELDS } from './lib/text-fields.mjs';

export const knownDefects = {};

const SMALLEST_FOR_SAFARI = 16;

async function take(page, step) {
  if (step.word) {
    const word = await page.wordRect(step.word, 0, { scroll: true });
    await page.longPress(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { message: `the panel of ${step.word}` });
  } else if (step.place) await page.openPlace(step.place);
  else if (step.press) {
    await page.waitFor((name, within, partial) => window.__e2e.button(name, within ?? document, partial) !== null, { message: `the button ${step.press}`, timeout: 10_000 }, step.press, step.within ?? null, step.partial ?? false);
    await page.evaluate((name, within, partial) => window.__e2e.button(name, within ?? document, partial).scrollIntoView({ block: 'nearest' }), step.press, step.within ?? null, step.partial ?? false);
    await page.clickButton(step.press, step);
  } else {
    const at = await page.waitFor(
      (selector, inBook) => {
        const row = window.__e2e.root()?.querySelector('.hl-chapter-start-row')?.shadowRoot;
        const found = [...((inBook ? row : document)?.querySelectorAll(selector) ?? [])].find(window.__e2e.visible);
        return found ? window.__e2e.rect(found) : null;
      },
      { message: step.tap ?? step.inBook, timeout: 10_000 },
      step.tap ?? step.inBook,
      step.inBook !== undefined,
    );
    await page.click(at.x, at.y);
  }
  await page.settled();
}

/** Go to a field as a new reader would. */
async function openField(ctx, screen, { name, field, book, way }) {
  const page = await ctx.newPage(screen);
  await page.goto(ctx.appUrl);
  await page.evaluate(storeSomethingToRename);
  await page.reload();
  await page.openBook(ctx.books[book ?? 'spanish']);
  for (const step of way) await take(page, step);
  await page.waitFor((selector) => window.__e2e.visible(document.querySelector(selector)), { message: `the field for ${name}` }, field);
  return page;
}

/** Reads something about a field: `read` is run with the page and the selector. */
async function atField(ctx, screen, entry, read) {
  const page = await openField(ctx, screen, entry);
  const found = await read(page, entry.field);
  await page.close();
  return found;
}

/** The same thing read in every field, by the name of the field. */
async function atEveryField(ctx, screen, read) {
  const found = {};
  for (const field of TEXT_FIELDS) found[field.name] = await atField(ctx, screen, field, read);
  return found;
}

const sizeOfLetters = (page, field) => page.evaluate((selector) => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize), field);

async function noFieldMakesSafariEnlargeThePage(ctx, screen) {
  const sizes = await atEveryField(ctx, screen, sizeOfLetters);
  const tooSmall = Object.entries(sizes).filter(([, size]) => size < SMALLEST_FOR_SAFARI);
  assert.deepEqual(tooSmall, [], `every field has letters of at least ${SMALLEST_FOR_SAFARI} px`);
}

export async function phoneFieldsAreLargeEnoughForSafari(ctx) {
  await noFieldMakesSafariEnlargeThePage(ctx, {});
}

export async function phoneOnItsSideFieldsAreLargeEnoughForSafari(ctx) {
  await noFieldMakesSafariEnlargeThePage(ctx, { width: 812, height: 375, mobile: true });
}

export async function tabletFieldsAreLargeEnoughForSafari(ctx) {
  await noFieldMakesSafariEnlargeThePage(ctx, { width: 820, height: 1180, mobile: true });
}

/**
 * What is typed letter by letter stays in the field, a space before the next word too: the title of a book lost every
 * space, as the field showed the title already kept (iPhone simulator, 26 Dec 2026).
 */
export async function wordsWithSpacesCanBeTypedInEveryField(ctx) {
  const lost = [];
  // A web address has no spaces: the browser takes them out of that field itself.
  for (const entry of TEXT_FIELDS.filter(({ name }) => name !== 'a dictionary link')) {
    const page = await openField(ctx, {}, entry);
    const value = await page.evaluate(async (selector) => {
      document.querySelector(selector).focus();
      for (const letter of 'sol y luz') {
        const input = document.querySelector(selector);
        input.value += letter;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((drawn) => requestAnimationFrame(() => setTimeout(drawn, 20)));
      }
      return document.querySelector(selector).value;
    }, entry.field);
    if (!value.endsWith('sol y luz')) lost.push(`${entry.name}: "${value}"`);
    await page.close();
  }
  assert.deepEqual(lost, [], 'every field holds what was typed');
}

/** Runs in the page: whether a finger at the middle of the element would touch it. */
const touchable = (selector) => {
  const element = document.querySelector(selector);
  if (!element) return false;
  const { left, top, width, height } = element.getBoundingClientRect();
  return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
};

/**
 * What the reader asked for is on the screen as it opens, also before a keyboard has. The name of a list and the
 * question before it is deleted were drawn below the screen of a phone on its side, so that pressing Rename or Delete
 * seemed to do nothing (iPhone simulator, 27 Dec 2026).
 */
export async function phoneOnItsSideWhatOpensInAListIsInSight(ctx) {
  const rename = fieldNamed("a list's name");
  const erase = { ...rename, name: 'the question before a list is deleted', field: '#vocab-panel .vt-list-edit .btn', way: [...rename.way.slice(0, -1), { press: 'Delete this list', within: '.action-menu', partial: true }] };
  for (const entry of [rename, erase]) {
    const page = await openField(ctx, { width: 750, height: 338, mobile: true }, entry);
    assert.ok(await page.evaluate(touchable, entry.field), `${entry.name} is in sight`);
    await page.close();
  }
}

const fieldNamed = (wanted) => TEXT_FIELDS.find(({ name }) => name === wanted);

/** What an open keyboard does to the page in Safari: only the part above it is seen, and the page is not told a new height. */
async function openKeyboard(page, field, left, cutAtTop = 0) {
  await page.evaluate(
    (selector, seen) => {
      document.querySelector(selector).focus();
      for (const [name, value] of Object.entries(seen)) Object.defineProperty(window.visualViewport, name, { configurable: true, get: () => value });
    },
    field,
    { height: left, offsetTop: cutAtTop, pageTop: cutAtTop },
  );
  // Safari tells of a new size several times while the keyboard comes up; the place must be the same each time.
  for (let time = 0; time < 2; time++) {
    await page.evaluate(() => window.visualViewport.dispatchEvent(new Event('resize')));
    await page.settled();
  }
}

/** What a phone's keyboard leaves of the page when the phone is on its side, with and without the row over the keyboard. */
const LEAST_ABOVE_KEYBOARD = 61;
const MOST_ABOVE_KEYBOARD = 105;
/** The first px of the page that Safari then keeps above the screen, seen with the search in Vocabulary (26 Dec 2026). */
const CUT_AT_THE_TOP = 16;

/** The fields, of these names, that cannot be seen while they are typed in on a phone on its side. */
async function hiddenWhileTypedInOnItsSide(ctx, names) {
  const hidden = [];
  const seenParts = [
    { left: LEAST_ABOVE_KEYBOARD, cutAtTop: 0 },
    { left: MOST_ABOVE_KEYBOARD, cutAtTop: CUT_AT_THE_TOP },
  ];
  const cases = seenParts.flatMap((part) => names.map((name) => ({ ...fieldNamed(name), ...part })));
  for (const { field, left, cutAtTop, ...entry } of cases) {
    const page = await openField(ctx, { width: 750, height: 338, mobile: true }, { field, ...entry });
    await openKeyboard(page, field, left, cutAtTop);
    // The place is laid out again once the visible part has changed.
    const seen = page.waitFor(
      (selector, from, to) => {
        const input = document.querySelector(selector);
        const { left: x, top, width, height } = input.getBoundingClientRect();
        const shows = (y) => y > from && y < to && document.elementFromPoint(x + width / 2, y) === input;
        // The first line of letters: the middle half of a field of one line.
        const line = Math.min(height, 44);
        return shows(top + line / 4) && shows(top + (3 * line) / 4);
      },
      { message: `${entry.name} in sight`, timeout: 5_000 },
      field,
      cutAtTop,
      cutAtTop + left,
    );
    await seen.catch(() => hidden.push(`${entry.name}, ${left} px left`));
    await page.close();
  }
  return hidden;
}

/** A field in the word's card must not lie behind the card's own buttons. */
export async function phoneOnItsSideFieldsInTheCardAreSeenWhileTyping(ctx) {
  assert.deepEqual(await hiddenWhileTypedInOnItsSide(ctx, ["a new list's name", 'another word to look up']), [], 'the fields can be seen while they are typed in');
}

/** The name of a list lay behind the keyboard, 359 px down the page (iPhone simulator, 26 Dec 2026). */
export async function phoneOnItsSideFieldsInVocabularysListAreSeenWhileTyping(ctx) {
  assert.deepEqual(await hiddenWhileTypedInOnItsSide(ctx, ['search in Vocabulary', "a list's name"]), [], 'the fields can be seen while they are typed in');
}

/** The search beside Close in the Reading log ends over the keyboard, and the title leaves it the room (29 Dec 2026). */
export async function phoneOnItsSideTheReadingLogsSearchIsSeenWhileTyping(ctx) {
  assert.deepEqual(await hiddenWhileTypedInOnItsSide(ctx, ['search in the reading log']), [], 'the field can be seen while it is typed in');
}

/**
 * The definition of a phrase, written in the list, is seen whole above the keyboard (iPhone simulator, 28 Dec 2026: with
 * the row that offers to practise above it, the box ended 40 px behind the keyboard). Safari scrolls by itself only
 * until the letters show, and the field takes the focus as it opens.
 */
export async function aPhrasesDefinitionInTheListStandsAboveTheKeyboard(ctx) {
  assert.deepEqual(await hiddenWhileTypedInOnItsSide(ctx, ['a definition of a phrase']), [], 'the field can be seen while it is typed in on a phone on its side');
  const LEFT_ABOVE_KEYBOARD = 377;
  const entry = fieldNamed('a definition of a phrase');
  const page = await openField(ctx, {}, entry);
  await openKeyboard(page, entry.field, LEFT_ABOVE_KEYBOARD);
  const field = await page.evaluate((selector) => document.querySelector(selector).getBoundingClientRect().toJSON(), entry.field);
  assert.ok(field.top >= 0 && field.bottom <= LEFT_ABOVE_KEYBOARD, `the field lies from ${field.top} to ${field.bottom}`);
  await page.close();
}

/** The card with the name stood where it had opened, behind the keyboard (iPhone simulator, 30 Dec 2026). */
export async function aWordPanelsNameIsSeenWhileTyping(ctx) {
  const name = 'the name of a word panel';
  assert.deepEqual(await hiddenWhileTypedInOnItsSide(ctx, [name]), [], 'the name can be seen while it is typed in on a phone on its side');
  for (const { width, height, left } of [{ width: 750, height: 338, left: LEAST_ABOVE_KEYBOARD }, { width: 320, height: 568, left: 253 }]) {
    const { field } = fieldNamed(name);
    const page = await openField(ctx, { width, height, mobile: true }, fieldNamed(name));
    const card = () => page.evaluate(() => (({ left: x, top, width: wide, height: high }) => [x, top, wide, high].map(Math.round))(document.querySelector('.edit-panel-choices').getBoundingClientRect()));
    const before = await card();
    await openKeyboard(page, field, left);
    const [, top, , high] = await card();
    assert.ok(top >= 0 && top + high <= left, `on ${width} px the card lies from ${top} to ${top + high}, and the keyboard begins at ${left}`);
    await openKeyboard(page, field, height);
    assert.deepEqual(await card(), before, 'the card is back in its place once the keyboard has gone');
    await page.close();
  }
}

/** The title of the sheet left the note 30 px, less than a line of it (iPhone simulator, 26 Dec 2026). */
export async function phoneOnItsSideANoteInPracticeIsSeenWhileTyping(ctx) {
  assert.deepEqual(await hiddenWhileTypedInOnItsSide(ctx, ['a note in Practice']), [], 'the note can be seen while it is typed');
}

/** A note in Practice stands above a phone's keyboard, which Safari lays over the page (iPhone simulator, 26 Dec 2026). */
export async function aNoteInPracticeStandsAboveTheKeyboard(ctx) {
  const LEFT_ABOVE_KEYBOARD = 377;
  const entry = fieldNamed('a note in Practice');
  const page = await openField(ctx, {}, entry);
  await openKeyboard(page, entry.field, LEFT_ABOVE_KEYBOARD);
  const { field, save } = await page.evaluate((selector) => {
    const input = document.querySelector(selector);
    return { field: input.getBoundingClientRect().toJSON(), save: window.__e2e.button('Save', input.form).getBoundingClientRect().toJSON() };
  }, entry.field);
  assert.ok(field.top >= 0 && field.bottom <= LEFT_ABOVE_KEYBOARD, `the note lies from ${field.top} to ${field.bottom}`);
  assert.ok(save.bottom <= LEFT_ABOVE_KEYBOARD, `Save ends at ${save.bottom}, behind the keyboard`);
  await page.close();
}

/** A page the reader has pinched larger shows less of it too, but no keyboard takes that room: nothing gets shorter. */
export async function aPagePinchedLargerIsNotTakenForAKeyboard(ctx) {
  for (const entry of [fieldNamed('search in Vocabulary'), fieldNamed('a note in Practice')]) {
    const page = await openField(ctx, {}, entry);
    const pinchTo = (scale) =>
      page.evaluate((times) => {
        Object.defineProperty(window.visualViewport, 'scale', { configurable: true, get: () => times });
        Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => innerHeight / times });
        window.visualViewport.dispatchEvent(new Event('resize'));
      }, scale);
    const shortened = () => page.evaluate(() => document.querySelector('.above-keyboard') !== null);
    await page.evaluate((selector) => document.querySelector(selector).focus(), entry.field);
    for (const scale of [1.5, 1]) {
      await pinchTo(scale);
      await page.settled();
      assert.equal(await shortened(), false, `${entry.name}, enlarged ${scale} times`);
    }
    await page.close();
  }
}

/** How a field looks while it is typed in, and what it tells the phone's keyboard. */
async function whileTypedIn(page, field) {
  await page.evaluate((selector) => document.querySelector(selector).focus(), field);
  await page.settled();
  return page.evaluate((selector) => {
    const element = document.querySelector(selector);
    const { backgroundColor, borderColor, borderRadius, boxShadow, minHeight, outline, outlineOffset, paddingBlock, paddingInlineEnd } = getComputedStyle(element);
    const ring = parseFloat(outline.match(/([\d.]+)px/)?.[1]) + parseFloat(outlineOffset);
    const box = element.getBoundingClientRect();
    const cutBy = [];
    for (let around = element.parentElement; around; around = around.parentElement) {
      if (getComputedStyle(around).overflowX === 'visible') continue;
      const edge = around.getBoundingClientRect();
      if (box.left - ring < edge.left || box.right + ring > edge.right) cutBy.push(around.className);
    }
    return {
      look: { borderColor, borderRadius, boxShadow, outline, outlineOffset },
      // A field of one line; a note is as high as its lines, and a search field keeps room for its clear button.
      line: element.tagName === 'INPUT' ? { minHeight, paddingBlock } : null,
      end: element.type === 'search' ? null : paddingInlineEnd,
      corrected: element.getAttribute('autocorrect') !== 'off',
      cutBy,
      backgroundColor,
      onTheDesk: element.closest('.vt-bottom, .frame-last, .word-panel') !== null,
    };
  }, field);
}

async function everyFieldLooksAlike(ctx, screen) {
  const fields = await atEveryField(ctx, screen, whileTypedIn);
  const ofBookWords = TEXT_FIELDS.filter(({ bookWords }) => bookWords).map(({ name }) => name);
  const [first] = Object.values(fields).filter(({ line, end }) => line && end);
  // On the desk tone in light a field is paper white, as the buttons there; on paper it has a soft fill (on-desk.css).
  const fillOf = (desk) => Object.values(fields).find(({ onTheDesk }) => onTheDesk === desk)?.backgroundColor;
  const [onDesk, onPaper] = [fillOf(true), fillOf(false)];
  assert.notEqual(onDesk, onPaper, 'a field on the desk has a colour of its own');
  for (const [name, { look, line, end, corrected, cutBy, backgroundColor, onTheDesk }] of Object.entries(fields)) {
    assert.equal(backgroundColor, onTheDesk ? onDesk : onPaper, `${name}: the colour of a field on the ${onTheDesk ? 'desk' : 'paper'}`);
    assert.deepEqual(look, first.look, `${name}: the look every field has`);
    if (line) assert.deepEqual(line, first.line, `${name}: as high as every field`);
    if (end) assert.equal(end, first.end, `${name}: as much room beside the text as in every field`);
    assert.deepEqual(cutBy, [], `${name}: the ring round it is whole at both sides`);
    if (ofBookWords.includes(name)) assert.ok(!corrected, `${name}: the keyboard does not correct the word`);
  }
}

export async function phoneFieldsLookAlike(ctx) {
  await everyFieldLooksAlike(ctx, {});
}

export async function laptopFieldsLookAlike(ctx) {
  await everyFieldLooksAlike(ctx, { width: 1280, height: 800, mobile: false });
}

/** The menu beside the search takes the focus, which closes the keyboard: it then takes the room that is there again. */
export async function theMenuBesideTheSearchGrowsWhenTheKeyboardCloses(ctx) {
  const entry = fieldNamed('search in Vocabulary');
  const page = await openField(ctx, { width: 750, height: 338, mobile: true }, entry);
  await openKeyboard(page, entry.field, 105);
  await page.clickButton('More', { within: '#vocab-panel .vt-search-row' });
  await page.waitFor(() => document.querySelector('.action-menu'), { message: 'the menu' });
  await page.evaluate(() => {
    delete window.visualViewport.height;
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.settled();
  const { shown, all, bottom } = await page.evaluate(() => {
    const menu = document.querySelector('.action-menu');
    return { shown: menu.clientHeight, all: menu.scrollHeight, bottom: menu.getBoundingClientRect().bottom };
  });
  assert.equal(shown, all, `the menu shows ${shown} of its ${all} px`);
  assert.ok(bottom <= 338, `the menu ends at ${bottom}`);
  await page.close();
}
