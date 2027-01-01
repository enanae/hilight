/**
 * One rule for every kind of page a word or a phrase has in Vocabulary, as card-rules.e2e.mjs holds for their cards.
 * Until 27 Dec 2026 a phrase's page followed rules of its own: 1, 2 and 3 did nothing there, Escape did not bring back
 * its card in the book, and Escape from a word opened from it went past the phrase.
 */
import assert from 'node:assert/strict';
import { CARD_KINDS, openCardKinds } from './lib/card-kinds.mjs';
import { pointsAlong } from './lib/points.mjs';

export const timeouts = {
  aDigitGivesTheLevelOnEveryPage: 240_000,
  everyWayBackFromAPageGoesToTheCardItWasOpenedFrom: 300_000,
  everyWayBackFromALinkedWordGoesToThePageItWasOpenedFrom: 240_000,
  contextOpensASentenceNearTheReader: 120_000,
};

/** A whole sentence has no page in Vocabulary. The other kinds are left out where their page is of a kind already listed. */
const PAGE_KINDS = CARD_KINDS.filter((kind) => ['word', 'no-definition', 'name', 'phrase', 'saved-phrase', 'expression', 'pattern'].includes(kind.id));

/** Runs `check` on the page of each kind, opened from its card, and reports every kind that fails. */
async function onEveryPage(ctx, device, check, kinds = PAGE_KINDS) {
  const failed = [];
  for (const kind of kinds) {
    const page = await openCardKinds(ctx, device);
    try {
      await kind.open(page);
      await page.settled({ atLeast: 250 });
      const card = await page.evaluate(() => window.__e2e.popupLabel());
      await openPageFromCard(page);
      await check(page, { kind, card });
    } catch (error) {
      failed.push(`${kind.name}: ${error.message}`);
    } finally {
      await page.close();
    }
  }
  if (failed.length > 0) throw new Error(`${failed.length} of ${kinds.length} kinds of page break the rule:\n${failed.join('\n')}`);
}

async function openPageFromCard(page) {
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-word-head'), { message: 'the page in Vocabulary' });
  await page.settled({ atLeast: 400 });
}

const title = (page) => page.evaluate(() => document.querySelector('#vocab-panel.open .vt-word-word')?.textContent ?? null);
const back = {
  // On a phone a page opened from the book has Close alone, which goes back to the book.
  'the Back button': (page) => page.evaluate(() => (document.querySelector('#vocab-panel .frame-back') ?? document.querySelector('#vocab-panel .frame-close')).click()),
  Escape: (page) => page.key('Escape'),
  "the phone's back gesture": (page) => page.evaluate(() => history.back()),
};
/** The Back button and the back gesture are a phone's. A computer has the list beside the page, no Back button, and Escape. */
const waysBack = (device) => Object.entries(back).filter(([way]) => (way === 'Escape') === (device === 'laptop'));

export async function aDigitGivesTheLevelOnEveryPage(ctx) {
  await onEveryPage(ctx, 'laptop', async (page) => {
    const level = () => page.evaluate(() => document.querySelector('#vocab-panel .vt-word-levels [aria-pressed="true"]')?.getAttribute('aria-keyshortcuts'));
    for (const digit of ['3', '2']) {
      await page.key(digit);
      await page.settled({ atLeast: 300 });
      assert.equal(await level(), digit, `${digit} did not give the level`);
    }
  });
}

export async function everyWayBackFromAPageGoesToTheCardItWasOpenedFrom(ctx) {
  for (const device of ['laptop', 'phone']) {
    await onEveryPage(ctx, device, async (page, { card }) => {
      for (const [way, goBack] of waysBack(device)) {
        if ((await title(page)) === null) await openPageFromCard(page);
        await goBack(page);
        await page.waitFor(() => document.querySelector('#vocab-panel.open') === null, { message: `${way} on a ${device} closed Vocabulary`, timeout: 4000 });
        await page.waitFor((card) => window.__e2e.popupLabel() === card, { message: `${way} on a ${device} came back to the card "${card}"`, timeout: 4000 }, card);
        await page.settled({ atLeast: 400 });
      }
    }, PAGE_KINDS.filter((kind) => ['word', 'phrase', 'saved-phrase', 'expression', 'pattern'].includes(kind.id)));
  }
}

/** From a phrase's page to one of its words, and back. */
export async function everyWayBackFromALinkedWordGoesToThePageItWasOpenedFrom(ctx) {
  for (const device of ['laptop', 'phone']) {
    await onEveryPage(ctx, device, async (page) => {
      const phrase = await title(page);
      for (const [way, goBack] of waysBack(device)) {
        await page.clickButton('Words', { within: '#vocab-panel .vt-tabs' });
        await page.evaluate(() => document.querySelector('#vocab-panel .vt-phrase-words .vb-row-btn').click());
        await page.waitFor((phrase) => document.querySelector('#vocab-panel.open .vt-word-word')?.textContent !== phrase, { message: "the word's page" }, phrase);
        await page.settled({ atLeast: 400 });
        await goBack(page);
        await page.settled({ atLeast: 600 });
        assert.equal(await title(page), phrase, `${way} on a ${device} did not come back to the phrase`);
      }
    }, PAGE_KINDS.filter((kind) => kind.id === 'phrase'));
  }
}

/** Open in book goes to another place in the book: the card that opened the page must not open there. */
export async function openInBookLeavesTheCardClosed(ctx) {
  await onEveryPage(ctx, 'phone', async (page) => {
    await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
    await page.waitFor(() => document.querySelector('#vocab-panel .vt-read-there'), { message: 'an open sentence' });
    await page.evaluate(() => document.querySelector('#vocab-panel .vt-read-there').click());
    await page.waitFor(() => document.querySelector('#vocab-panel.open') === null, { message: 'the book' });
    await page.settled({ atLeast: 1200 });
    assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), null, 'a card opened over the sentence');
  }, PAGE_KINDS.filter((kind) => ['word', 'phrase'].includes(kind.id)));
}

/**
 * Until 27 Dec 2026 a phrase's page opened the first sentence of the book, wherever the reader was. Since 1 Jan 2027 the
 * sentence is near the reader, but not on the page being read: Open in book seemed to go nowhere from there.
 */
export async function contextOpensASentenceNearTheReader(ctx) {
  const opened = {};
  for (const [name, last] of [['a word', 'lluvia'], ['a phrase', 'fina']]) {
    const page = await openCardKinds(ctx, 'laptop');
    // The sentence is in the book more than twenty times.
    await page.evaluate(() => window.__e2e.scroller().scrollBy({ top: window.__e2e.words('lluvia')[14].getBoundingClientRect().top - 120, behavior: 'instant' }));
    await page.settled({ atLeast: 400 });
    const [from, to] = await page.evaluate((last) => [window.__e2e.words('lluvia')[14], window.__e2e.words(last)[14]].map((span) => window.__e2e.rect(span)), last);
    if (name === 'a word') await page.longPress(from.x, from.y);
    else await page.dragMouse(pointsAlong(from, to));
    await page.waitFor(() => window.__e2e.popup() !== null, { message: `the card of ${name}` });
    await page.settled({ atLeast: 400 });
    await openPageFromCard(page);
    await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
    await page.waitFor(() => document.querySelector('#vocab-panel .vt-sentence-row.open'), { message: 'an open sentence' });
    await page.settled({ atLeast: 400 });
    opened[name] = await page.evaluate(() => {
      const row = document.querySelector('#vocab-panel .vt-sentence-row.open');
      const [box, view] = [row, row.closest('.vt-word-page')].map((element) => element.getBoundingClientRect());
      return { sentence: Number(row.dataset.index), inView: box.top >= view.top && box.top < view.bottom };
    });
    await page.close();
  }
  const away = Math.abs(opened['a word'].sentence - 14);
  assert.ok(away > 0 && away < 14, `the reader is at sentence 14, and the page opened ${opened['a word'].sentence}`);
  // A page from the reader falls in the middle of a sentence, and a phrase's place is a word later than its first word's.
  assert.ok(Math.abs(opened['a phrase'].sentence - opened['a word'].sentence) <= 1, `a phrase's page opened ${opened['a phrase'].sentence}, a word's ${opened['a word'].sentence}`);
  assert.ok(opened['a phrase'].inView, 'the open sentence is in view');
}
