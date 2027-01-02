/**
 * One rule for every kind of card a word or a phrase opens (Ane, 25 Dec 2026: W made the card jump, because a word's
 * card and a phrase's followed two rules). Each test holds for all of CARD_KINDS, so that a kind cannot get a rule of
 * its own unnoticed: add a new kind of card to that list.
 */
import assert from 'node:assert/strict';
import { CARD_KINDS, openCardKinds } from './lib/card-kinds.mjs';

export const timeouts = {
  everyCardClosesTheSameWays: 300_000,
  aPressAtTheSideOnlyClosesTheCardOnALaptop: 300_000,
  aPressAtTheSideOnlyClosesTheCardOnAPhone: 300_000,
  aKeyDoesOnlyWhatItsButtonOffers: 300_000,
  aLevelGoesOnToTheNextWord: 300_000,
  spaceGivesTheLastLevelAndGoesOn: 300_000,
  sTakesTheWholeSentence: 300_000,
  everyCardLeavesItsSentenceInView: 300_000,
  everyCardTakesFocusFromTheKeyboardAndGivesItBack: 300_000,
};

/** Runs `check` on each kind of card, freshly opened, and reports every kind that fails, not only the first. */
async function onEveryKind(ctx, check, kinds = CARD_KINDS, device = 'laptop') {
  const failed = [];
  for (const kind of kinds) {
    // A page of its own: a level or a name given on one kind's card must not change the next one.
    const page = await openCardKinds(ctx, device);
    try {
      await kind.open(page);
      await page.settled({ atLeast: 250 });
      await check(page, kind);
    } catch (error) {
      failed.push(`${kind.name}: ${error.message} (the card open then: ${await label(page)})`);
    } finally {
      await page.close();
    }
  }
  if (failed.length > 0) throw new Error(`${failed.length} of ${kinds.length} kinds of card break the rule:\n${failed.join('\n')}`);
}

const label = (page) => page.evaluate(() => window.__e2e.popupLabel());
const scrollTop = (page) => page.evaluate(() => window.__e2e.scroller().scrollTop);
/** Which words of the chapter the open card is about, by their places: both words of a name have the same card. */
const wordsOfCard = (page) => page.evaluate(readWordsOfCard);
const readWordsOfCard = () => {
  const words = window.__e2e.words();
  return [...window.__e2e.root().querySelectorAll('.hl-pressed, .hl-phrase')].map((span) => words.indexOf(span)).join(' ');
};
const goesOnFrom = async (page, before) => {
  await page.waitFor(() => window.__e2e.popup() !== null);
  for (const until = Date.now() + 5000; Date.now() < until; await page.settled()) {
    const now = await wordsOfCard(page);
    if (now !== '' && now !== before) return;
  }
  throw new Error('the card did not go on to the next word');
};

export async function everyCardClosesTheSameWays(ctx) {
  await onEveryKind(ctx, async (page, kind) => {
    const ways = { Esc: () => page.key('Escape'), Close: () => page.clickButton('Close', { within: '.hl-popup' }), 'a tap outside': () => page.tapOutsidePopup() };
    for (const [way, close] of Object.entries(ways)) {
      if ((await label(page)) === null) await kind.open(page);
      await page.settled({ atLeast: 250 });
      const at = await scrollTop(page);
      await close();
      await page.waitFor(() => window.__e2e.popupLabel() === null, { message: `the card closed with ${way}` });
      assert.equal(await scrollTop(page), at, `${way} moved the text`);
    }
  });
}

/**
 * A press at the side of the page turns the page, but with a card open it only closes the card: 2 of 5 simulated readers
 * landed on another page or in the next story (27 Dec 2026).
 */
async function aPressAtTheSideOnlyClosesTheCard(ctx, device) {
  await onEveryKind(ctx, async (page) => {
    const at = await scrollTop(page);
    const side = await page.evaluate((phone) => {
      const scroller = window.__e2e.scroller();
      const view = scroller.getBoundingClientRect();
      // A finger at the very edge of the screen turns the page beside a line too.
      if (phone) return { x: view.right - 6, y: view.top + 60 };
      const text = window.__e2e.root().querySelector('#hilight-book').getBoundingClientRect();
      const card = window.__e2e.popup().getBoundingClientRect();
      // The right side of the text (not the scroll bar, which scrolls by itself), where no line reaches it.
      const x = Math.min(text.right, view.left + scroller.clientWidth) - 6;
      const words = window.__e2e.words().map((word) => word.getBoundingClientRect());
      const clear = (y) => words.every((r) => r.right < x - 40 || r.bottom < y - 20 || r.top > y + 20) && (x < card.left - 20 || x > card.right + 20 || y < card.top - 20 || y > card.bottom + 20);
      for (let y = view.top + 20; y < view.bottom - 20; y += 10) if (clear(y)) return { x, y };
      return null;
    }, device === 'phone');
    assert.ok(side, 'a place at the side of the text with no words is on screen');
    await page.click(side.x, side.y);
    await page.waitFor(() => window.__e2e.popupLabel() === null, { message: 'the card closed' });
    await page.settled({ atLeast: 500 });
    assert.equal(await scrollTop(page), at, 'the press that closed the card turned the page too');
    await page.click(side.x, side.y);
    await page.settled({ atLeast: 500 });
    assert.notEqual(await scrollTop(page), at, 'the next press there turns the page');
  }, CARD_KINDS, device);
}

export async function aPressAtTheSideOnlyClosesTheCardOnALaptop(ctx) {
  await aPressAtTheSideOnlyClosesTheCard(ctx, 'laptop');
}

export async function aPressAtTheSideOnlyClosesTheCardOnAPhone(ctx) {
  await aPressAtTheSideOnlyClosesTheCard(ctx, 'phone');
}

export async function aKeyDoesOnlyWhatItsButtonOffers(ctx) {
  await onEveryKind(ctx, async (page) => {
    const offered = await page.evaluate(() => window.__e2e.popup().querySelector('button[aria-keyshortcuts="I"]:not(:disabled)') !== null);
    const state = () => page.evaluate(() => `${window.__e2e.popupLabel()} ${window.__e2e.popup()?.querySelector('.word-panel-ignored')?.textContent ?? ''}`);
    const before = await state();
    await page.key('i');
    await page.settled({ atLeast: 350 });
    const after = await state();
    const changed = after !== before;
    assert.ok(changed === offered, offered ? 'Ignore is offered, and I did nothing' : `Ignore is not offered, and I went from "${before}" to "${after}"`);
  });
}

/** With "Go to the next word" on, as for a new reader. Until 25 Dec 2026 a phrase's card stayed on the phrase. */
export async function aLevelGoesOnToTheNextWord(ctx) {
  await onEveryKind(ctx, async (page) => {
    const words = await wordsOfCard(page);
    await page.key('2');
    await goesOnFrom(page, words);
  });
}

export async function spaceGivesTheLastLevelAndGoesOn(ctx) {
  await onEveryKind(ctx, async (page, kind) => {
    // Learning is given on another card first, so that Space has a level to give again.
    await page.key('n');
    await page.settled({ atLeast: 250 });
    const other = await wordsOfCard(page);
    await page.key('2', { shift: true });
    await goesOnFrom(page, other);
    await page.key('Escape');
    await page.settled();
    await kind.open(page);
    await page.settled({ atLeast: 250 });
    const words = await wordsOfCard(page);
    await page.key(' ');
    await goesOnFrom(page, words);
    // The card opened again, by its first word as the text shows it now, has the level.
    await page.key('Escape');
    await page.settled();
    const at = await page.evaluate((index) => window.__e2e.rect(window.__e2e.words()[index]), Number(words.split(' ')[0]));
    await page.longPress(at.x, at.y);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('[role="group"] [aria-pressed="true"]')?.getAttribute('aria-keyshortcuts') === '2', { message: 'the level given by Space on the card' });
  }, CARD_KINDS.filter((kind) => kind.id !== 'sentence'));
}

export async function sTakesTheWholeSentence(ctx) {
  await onEveryKind(ctx, async (page, kind) => {
    await page.key('s');
    await page.waitFor((word) => window.__e2e.popupLabel()?.startsWith('Phrase:') && window.__e2e.popupLabel().split(' ').length > 10 && window.__e2e.popupLabel().includes(word), { message: 'the whole sentence open' }, kind.words[0]);
  });
}

export async function everyCardTakesFocusFromTheKeyboardAndGivesItBack(ctx) {
  await onEveryKind(ctx, async (page) => {
    const inCard = () => {
      let at = document.activeElement;
      while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
      return at !== null && window.__e2e.popup()?.contains(at) === true;
    };
    await page.key('Tab');
    await page.waitFor(inCard, { message: 'Tab moved into the card' });
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popupLabel() === null, { message: 'the card closed' });
    assert.ok(await page.evaluate(() => document.activeElement !== null && document.activeElement !== document.body), 'focus was lost when the card closed');
  });
}

/** A card beside a word once covered the rest of its sentence (Ane, 3 Dec); until 27 Dec 2026 a phrase's still did. */
export async function everyCardLeavesItsSentenceInView(ctx) {
  await onEveryKind(ctx, async (page, kind) => {
    if (kind.what === 'word') {
      // Opened again once the dictionary's files are in use: on the first card of a book, the expression a word is part
      // of can arrive after the card is drawn, and the card then grows (panel-growth.e2e.mjs has the rules for that).
      await page.key('Escape');
      await page.settled();
      await kind.open(page);
      await page.settled({ atLeast: 250 });
    }
    const { covered, lines } = await page.evaluate((word) => {
      const card = window.__e2e.popup().getBoundingClientRect();
      const range = document.createRange();
      // Each paragraph of the book is one sentence.
      range.selectNodeContents(window.__e2e.words(word)[0].closest('p'));
      const boxes = [...range.getClientRects()].filter((box) => box.width > 0);
      return {
        covered: boxes.filter((box) => box.left < card.right && box.right > card.left && box.top < card.bottom && box.bottom > card.top).length,
        lines: new Set(boxes.map((box) => Math.round(box.bottom / 10))).size,
      };
    }, kind.words[0]);
    assert.equal(covered, 0, `the card covers part of its sentence, which has ${lines} lines`);
  });
}
