/**
 * The word card beside the text, on a laptop (Ane, 14 Dec, on her Mac: "apareciesen" showed only "aparecer to appea…"
 * and no full definition anywhere). Since 10 Dec a long definition takes a line of its own under the word, up to four
 * lines, but that rule was written for the phone's sheet alone; the laptop card kept the old one-line cut, and every
 * check of the rule ran at phone size. These checks run at laptop size: the whole definition shows, a short one stays
 * beside the word, and the card that grows for it stays on the screen and off the word.
 */
import assert from 'node:assert/strict';

const LAPTOP = { width: 1280, height: 800, mobile: false };

/** Opens `book` on a laptop in the dark theme (as on Ane's Mac) and returns the page. */
async function openOnLaptop(ctx, book) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  await page.waitForBook();
  return page;
}

/** Opens the card for `word` as a mouse does (a long press; a click changes the level) and waits for `shown`. */
async function openCard(page, word, shown) {
  const rect = await page.wordRect(word, 0);
  assert.ok(rect, `"${word}" is on the page`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor((re) => new RegExp(re).test(window.__e2e.popup()?.textContent ?? ''), { message: `the card shows "${shown}"`, timeout: 15_000 }, shown);
  await page.settled({ atLeast: 300 });
}

/** The card, its definition and the word in focus, as the screen shows them. */
function cardFacts(page, word) {
  return page.evaluate((word) => {
    const card = window.__e2e.popup();
    const gloss = card.querySelector('.word-panel-low-definition, .word-panel-low-gloss:not(.word-panel-low-fact)');
    const head = card.querySelector('.word-panel-low-word');
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    return {
      sheet: card.classList.contains('hl-popup-sheet'),
      card: box(card),
      word: box(window.__e2e.words(word)[0]),
      head: box(head),
      gloss: box(gloss),
      text: gloss.textContent,
      cut: gloss.scrollWidth > gloss.clientWidth + 1 || gloss.scrollHeight > gloss.clientHeight + 1,
      screen: { width: innerWidth, height: innerHeight },
    };
  }, word);
}

function assertOnScreenAndOffTheWord(facts) {
  assert.ok(facts.card.top >= 0 && facts.card.bottom <= facts.screen.height, `the card is on the screen (${JSON.stringify(facts.card)})`);
  const covers = facts.card.left < facts.word.right && facts.card.right > facts.word.left && facts.card.top < facts.word.bottom && facts.card.bottom > facts.word.top;
  assert.ok(!covers, `the card leaves the word in view (card ${JSON.stringify(facts.card)}, word ${JSON.stringify(facts.word)})`);
}

export async function laptopALongDefinitionShowsWholeOnTheWordCard(ctx) {
  const page = await openOnLaptop(ctx, ctx.books.spanishAguanta);
  await openCard(page, 'aguanta', 'tolerate');
  const facts = await cardFacts(page, 'aguanta');
  assert.equal(facts.sheet, false, 'a card beside the text, not the phone sheet');
  assert.match(facts.text, /to put up with, to tolerate, to bear/);
  assert.equal(facts.cut, false, `the definition is not cut ("${facts.text}")`);
  assert.ok(facts.gloss.top >= facts.head.bottom - 1, 'too long for the word\'s line, it takes a line of its own under the word');
  assertOnScreenAndOffTheWord(facts);
}

export async function laptopAShortDefinitionStaysBesideTheWord(ctx) {
  const page = await openOnLaptop(ctx, ctx.books.spanish);
  await openCard(page, 'hablaba', 'to speak');
  const facts = await cardFacts(page, 'hablaba');
  assert.equal(facts.cut, false, `the definition is not cut ("${facts.text}")`);
  assert.ok(facts.gloss.top < facts.head.bottom && facts.gloss.left >= facts.head.right, 'a definition that fits stays on the word\'s line');
}

export async function laptopTheCardThatGrowsForALongDefinitionStaysOnScreenAtTheFoot(ctx) {
  const page = await openOnLaptop(ctx, ctx.books.spanishAguantaDeep);
  // The word near the foot of the screen, where the card must open above it.
  await page.evaluate(() => window.__e2e.words('aguanta')[0].scrollIntoView({ block: 'end' }));
  await page.settled({ atLeast: 300 });
  await openCard(page, 'aguanta', 'tolerate');
  const facts = await cardFacts(page, 'aguanta');
  assert.ok(facts.word.top > facts.screen.height / 2, `the word is in the screen's lower half (${facts.word.top})`);
  assert.equal(facts.cut, false, `the definition is not cut ("${facts.text}")`);
  assertOnScreenAndOffTheWord(facts);
}
