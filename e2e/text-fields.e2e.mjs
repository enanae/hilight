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

/** A note in Practice stands above a phone's keyboard, which Safari lays over the page (iPhone simulator, 26 Dec 2026). */
export async function aNoteInPracticeStandsAboveTheKeyboard(ctx) {
  const LEFT_ABOVE_KEYBOARD = 377;
  const entry = TEXT_FIELDS.find(({ name }) => name === 'a note in Practice');
  const page = await openField(ctx, {}, entry);
  await page.evaluate((left) => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => left });
    window.visualViewport.dispatchEvent(new Event('resize'));
  }, LEFT_ABOVE_KEYBOARD);
  await page.settled();
  const { field, save } = await page.evaluate((selector) => {
    const input = document.querySelector(selector);
    return { field: input.getBoundingClientRect().toJSON(), save: window.__e2e.button('Save', input.form).getBoundingClientRect().toJSON() };
  }, entry.field);
  assert.ok(field.top >= 0 && field.bottom <= LEFT_ABOVE_KEYBOARD, `the note lies from ${field.top} to ${field.bottom}`);
  assert.ok(save.bottom <= LEFT_ABOVE_KEYBOARD, `Save ends at ${save.bottom}, behind the keyboard`);
  await page.close();
}
