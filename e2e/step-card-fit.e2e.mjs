/**
 * Press in place while stepping with Next on a laptop, when the next word's card needs more room than the box it keeps
 * (fit check, 8 Dec 2026). Run with a new reader's settings, as the screenshot library's "review" scene is.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

async function openBook(ctx, path, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(path);
  return page;
}

export async function nextStaysPutWhenTheNextWordsCardNeedsMoreRoom(ctx) {
  // Fit check (8 Dec): stepping with Next, the card keeps the box it had, so that Next stays under the pointer (press
  // in place). A word with no definition then had "Look it up online / Add my own" half under the fade. The card now
  // grows upwards for its body, the book scrolling the word up when the card is under it, and Next does not move.
  const page = await openBook(ctx, ctx.books.spanish, { width: 1280, height: 800, mobile: false });
  // As the screenshot library's "review" scene: a word a third of the way down the screen, its card under it, then Next.
  // casa has a definition (house, home), and the words after it in the test dictionary have none.
  const start = await page.wordRect('casa', 3, { scroll: true });
  await page.evaluate((y) => window.__e2e.scroller().scrollBy(0, y), start.y - 260);
  await page.settled();
  const casa = await page.wordRect('casa', 3);
  await page.longPress(casa.x, casa.y);
  await page.waitFor(() => /house/.test(window.__e2e.popup()?.textContent ?? '') && window.__e2e.popup().querySelector('[aria-label="Next word"]'), { message: 'the card of "casa"' });
  const wait = (ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
  await wait(500);
  let next = await page.buttonCenter('Next word', { within: '.hl-popup' });
  let checked = 0;
  for (let i = 0; i < 12; i++) {
    await page.click(next.x, next.y);
    await wait(700);
    const now = await page.buttonCenter('Next word', { within: '.hl-popup' });
    const kept = Math.abs(now.x - next.x) < 1 && Math.abs(now.y - next.y) < 1;
    const fit = await page.evaluate(() => {
      const popup = window.__e2e.popup();
      const body = popup.querySelector('.hl-popup-body');
      return { hidden: body.scrollHeight - body.clientHeight, height: popup.getBoundingClientRect().height, none: /No definition was found./.test(popup.textContent) };
    });
    if (kept && fit.none) {
      checked++;
      // The card shows its whole body, or has grown as tall as a card may be (60 % of the visible height).
      assert.ok(fit.hidden <= 1 || fit.height >= 0.6 * 800 - 1, `step ${i + 1}: the card grows for its body (${fit.hidden} px hidden, card ${fit.height} px)`);
    }
    assert.ok(kept, `step ${i + 1}: Next stays put (moved ${now.x - next.x}, ${now.y - next.y})`);
    next = now;
  }
  assert.ok(checked > 0, 'at least one step kept its card for a word with no definition');
  // The word stays clear above its card.
  const word = await page.evaluate(() => document.querySelector('.book-host').shadowRoot.querySelector('.hl-word-selected, .hl-focus, .hl-active')?.getBoundingClientRect().bottom ?? null);
  const top = await page.evaluate(() => window.__e2e.popup().getBoundingClientRect().top);
  if (word !== null) assert.ok(word <= top, `the word stays clear of its card (${word} vs ${top})`);
}

/**
 * A level pressed on a card, then a click on another word at once: the page stays where it is (28 Dec 2026). It was
 * scrolled for two seconds after each press, as after Next, so that the clicked word went up to the last word's line.
 */
export async function aWordClickedRightAfterALevelStaysWhereItIs(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false, clickMarks: false, moveOn: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const visible = (word) =>
    page.evaluate((w) => {
      const span = window.__e2e.words().find((s) => s.dataset.word === w && window.__e2e.inView(s));
      return span ? window.__e2e.rect(span) : null;
    }, word);
  const scrollTop = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  // "bolsillo" stands clear of the card of "y", so it can be clicked while that card is open.
  for (const { first, second, closedFirst } of [{ first: 'la', second: 'en', closedFirst: true }, { first: 'y', second: 'bolsillo', closedFirst: false }]) {
    const above = await visible(first);
    await page.click(above.x, above.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { message: `the card of "${first}"` });
    await page.clickButton('Known', { within: '.hl-popup' });
    if (closedFirst) {
      await page.key('Escape');
      await page.waitFor(() => window.__e2e.popup() === null, { message: 'the card closed' });
    }
    const before = await scrollTop();
    const below = await visible(second);
    assert.ok(below.y > above.y + 20, `"${second}" (${below.y}) stands on a line below "${first}" (${above.y})`);
    await page.click(below.x, below.y);
    await page.waitFor((w) => window.__e2e.popup()?.innerText.trim().toLowerCase().startsWith(`${w}\n`), { message: `the card of "${second}"` }, second);
    await page.settled();
    assert.equal(await scrollTop(), before, `the page stays where it is when "${second}" is clicked ${closedFirst ? 'after the card was closed' : 'with the card still open'}`);
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the second card closed' });
  }
}

/**
 * A card is as tall as what it holds (Ane, 17 Dec: after a word went on a list and the lists closed, the laptop card
 * kept the lists' height, with an empty band between the buttons and the levels). Every step that opens inside the
 * card and closes again gives its room back: Add to your lists (with a list added, which draws the card again), the
 * sentence's translation, and a Fix tool. The button that closes the step stays under the pointer.
 */
export async function aCardGivesBackTheRoomOfAStepThatCloses(ctx) {
  const page = await openBook(ctx, ctx.books.spanish, { width: 1280, height: 800, mobile: false });
  const wait = (ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
  // Halfway down the screen, so that the card has room to grow upwards and the button just pressed can stay put.
  const start = await page.wordRect('casa', 3, { scroll: true });
  await page.evaluate((y) => window.__e2e.scroller().scrollBy(0, y), start.y - 470);
  await wait(400);
  const casa = await page.wordRect('casa', 3);
  await page.rightClick(casa.x, casa.y);
  await page.waitFor(() => /house/.test(window.__e2e.popup()?.textContent ?? '') && window.__e2e.popup().querySelector('.word-panel-low-lists'), { message: 'the card of "casa"' });
  await wait(500);
  const card = () =>
    page.evaluate(() => {
      const popup = window.__e2e.popup();
      const box = popup.getBoundingClientRect();
      const row = popup.querySelector('.word-panel-low-actions')?.getBoundingClientRect() ?? null;
      const levels = popup.querySelector('.level-band')?.getBoundingClientRect() ?? null;
      return { top: Math.round(box.top), bottom: Math.round(box.bottom), height: Math.round(box.height), band: row && levels ? Math.round(levels.top - row.bottom) : null };
    });
  const opened = await card();
  const addAList = async () => {
    await page.clickButton('+ New list', { within: '.hl-popup' });
    await page.waitFor(() => document.activeElement?.classList.contains('lists-picker-field') || null, { message: 'the name field' });
    for (const key of 'Trip') await page.key(key);
    await page.clickButton('Add', { within: '.hl-popup .lists-picker' });
  };
  const steps = [
    { name: 'Add to your lists, with a list added', button: 'Add to your lists', inside: addAList },
    { name: 'the sentence translated', button: 'Translate the sentence' },
  ];
  for (const step of steps) {
    await page.clickButton(step.button, { within: '.hl-popup' });
    await wait(500);
    if (step.inside) await step.inside();
    await wait(500);
    const grown = await card();
    assert.ok(Math.abs(grown.band - opened.band) <= 1, `${step.name}: the card grew for it, with its buttons whole above the levels (${opened.band} px between, now ${grown.band})`);
    const button = await page.buttonCenter(step.button, { within: '.hl-popup' });
    await page.click(button.x, button.y);
    await wait(600);
    const after = await card();
    const still = await page.buttonCenter(step.button, { within: '.hl-popup' });
    assert.ok(Math.abs(after.height - opened.height) <= 1, `${step.name}: the card is as tall as before (${opened.height} px, grown to ${grown.height}, now ${after.height})`);
    assert.ok(Math.abs(after.band - opened.band) <= 1, `${step.name}: no empty band between the buttons and the levels (${opened.band} px, now ${after.band})`);
    assert.ok(Math.abs(still.y - button.y) < 1 && Math.abs(still.x - button.x) < 1, `${step.name}: the button stays under the pointer (${button.y} → ${still.y})`);
    assert.ok(Math.abs(after.bottom - opened.bottom) <= 1, `${step.name}: the levels and Close stay where they were`);
  }
  // A Fix tool opens and goes back to the Fix list, which then is as tall as it was.
  await page.clickButton('Fix', { within: '.hl-popup' });
  await wait(500);
  const list = await card();
  await page.clickButton('Word splits', { within: '.hl-popup', partial: true });
  await wait(500);
  const tool = await card();
  assert.ok(tool.height > list.height, `the tool grows the card (${list.height} → ${tool.height} px)`);
  await page.clickButton('Back to the Fix list', { within: '.hl-popup' });
  await wait(600);
  const back = await card();
  assert.ok(Math.abs(back.height - list.height) <= 1, `back on the Fix list, the card is as tall as the list (${list.height} px, now ${back.height})`);
}
