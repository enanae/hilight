/**
 * Safari on an iPhone enlarges the whole page when a field with letters under 16 px is tapped, and leaves it enlarged
 * (Ane, 25 Dec 2026, after typing a level's name). Chrome never does, so the size of the letters is what is tested
 * here, in every field a reader types in, at each size of touch screen.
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

async function sizeOfLetters(ctx, screen, entry) {
  const page = await openField(ctx, screen, entry);
  const size = await page.evaluate((selector) => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize), entry.field);
  await page.close();
  return size;
}

/** The size of the letters in every field, by its name. */
async function sizesOfLetters(ctx, screen) {
  const sizes = {};
  for (const field of TEXT_FIELDS) sizes[field.name] = await sizeOfLetters(ctx, screen, field);
  return sizes;
}

async function noFieldMakesSafariEnlargeThePage(ctx, screen) {
  const sizes = await sizesOfLetters(ctx, screen);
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

const fieldNamed = (wanted) => TEXT_FIELDS.find(({ name }) => name === wanted);

/** What an open keyboard does to the page in Safari: only the part above it is seen, and the page is not told a new height. */
async function openKeyboard(page, field, left) {
  await page.evaluate(
    (selector, height) => {
      document.querySelector(selector).focus();
      Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => height });
    },
    field,
    left,
  );
  // Safari tells of a new size several times while the keyboard comes up; the place must be the same each time.
  for (let time = 0; time < 2; time++) {
    await page.evaluate(() => window.visualViewport.dispatchEvent(new Event('resize')));
    await page.settled();
  }
}

/** On its side, a phone's keyboard leaves 60 to 105 px: a field in the word's card must not lie behind the card's own buttons. */
export async function phoneOnItsSideFieldsInTheCardAreSeenWhileTyping(ctx) {
  const LEAST_ABOVE_KEYBOARD = 61;
  const MOST_ABOVE_KEYBOARD = 105;
  const covered = [];
  const inTheCard = [fieldNamed("a new list's name"), fieldNamed('another word to look up')];
  const cases = [LEAST_ABOVE_KEYBOARD, MOST_ABOVE_KEYBOARD].flatMap((left) => inTheCard.map((entry) => ({ ...entry, left })));
  for (const { field, left, ...entry } of cases) {
    const page = await openField(ctx, { width: 750, height: 338, mobile: true }, { field, ...entry });
    await openKeyboard(page, field, left);
    // The card is placed again once the visible part has changed.
    const seen = page.waitFor(
      (selector, visible) => {
        const input = document.querySelector(selector);
        const { left: x, top, width, height } = input.getBoundingClientRect();
        const shows = (y) => y > 0 && y < visible && document.elementFromPoint(x + width / 2, y) === input;
        // The line of letters, which is the middle half of the field.
        return shows(top + height / 4) && shows(top + (3 * height) / 4);
      },
      { message: `${entry.name} in sight`, timeout: 5_000 },
      field,
      left,
    );
    await seen.catch(() => covered.push(`${entry.name}, ${left} px left`));
    await page.close();
  }
  assert.deepEqual(covered, [], 'the fields can be seen while they are typed in');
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
