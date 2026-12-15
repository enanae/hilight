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

/**
 * Pressed, Translate the sentence stays where it was (laptop walkthrough, 14 Dec): in bold it grew 5 px, the card's
 * round buttons went to the next line, and the button just pressed jumped 44 px up from under the pointer.
 */
export async function laptopTranslateTheSentenceStaysUnderThePointer(ctx) {
  const page = await openOnLaptop(ctx, ctx.books.spanish);
  await openCard(page, 'hablaba', 'to speak');
  const place = () =>
    page.evaluate(() => {
      const box = (s) => {
        const r = window.__e2e.popup().querySelector(s).getBoundingClientRect();
        return [Math.round(r.left), Math.round(r.top), Math.round(r.width)];
      };
      return { translate: box('.word-panel-low-translate'), round: box('.word-panel-low-round') };
    });
  const before = await place();
  assert.equal(before.translate[1], before.round[1], 'Translate the sentence and the round buttons share a line');
  await page.clickButton('Translate the sentence', { within: '.hl-popup' });
  await page.settled({ atLeast: 300 });
  assert.deepEqual(await place(), before, 'pressed, Translate the sentence and the round buttons stay where they were');
}

/** The labels of every pick-one row in the laptop's column keep one line (laptop walkthrough, 14 Dec: "Most frequent"
 *  in Vocabulary and "Words and phrases" in Practice broke in two there; the phone's wider rows had always fitted them). */
export async function laptopPickOneLabelsKeepOneLine(ctx) {
  const page = await openOnLaptop(ctx, ctx.books.spanish);
  for (const [place, open] of [['Vocabulary', '#vocab-panel.open'], ['Practice', '.practice-content[open]']]) {
    await page.openPlace(place);
    await page.waitFor((s) => document.querySelector(s), { message: `${place} open` }, open);
    await page.settled({ atLeast: 400 });
    const broken = await page.evaluate((s) => {
      const out = [];
      for (const cell of document.querySelector(s).querySelectorAll('.joined-row > button, .joined-row > label')) {
        if (!cell.getClientRects().length || !cell.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(cell);
        // The tops of the label's lines, a line apart (a mark or a hidden name inside the cell is not a line of its own).
        const tops = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2).map((r) => r.top);
        if (tops.length && Math.max(...tops) - Math.min(...tops) > 10) out.push(cell.textContent.trim());
      }
      return out;
    }, open);
    assert.deepEqual(broken, [], `${place}: no pick-one label breaks onto a second line`);
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
  }
}

/**
 * The word card and every place's column on a laptop are at least a phone's width (375 px, --phone-width), so that what
 * is laid out for the phone fits there too (product owner, 14 Dec: the 360 px card and 340 px column were behind the cut
 * definition and the labels that broke in two).
 */
export async function laptopTheCardAndTheColumnsAreAtLeastAPhonesWidth(ctx) {
  const page = await openOnLaptop(ctx, ctx.books.spanish);
  await openCard(page, 'hablaba', 'to speak');
  const card = await page.evaluate(() => window.__e2e.popup().getBoundingClientRect().width);
  assert.ok(card >= 375, `the word card is ${card} px wide`);
  await page.key('Escape');
  for (const [place, open] of [['Vocabulary', '#vocab-panel.open'], ['Contents', '#toc-panel.open'], ['Practice', '.practice-content[open]']]) {
    await page.openPlace(place);
    await page.waitFor((s) => document.querySelector(s), { message: `${place} open` }, open);
    await page.settled({ atLeast: 400 });
    const width = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().width, open);
    assert.ok(width >= 375, `${place} is ${width} px wide`);
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
  }
}

/** A phrase with no definition: Download and Add a definition share their row with its count and Open in Vocabulary, so
 *  that the round buttons do not stand alone on a row of their own, an empty band before them (laptop walkthrough). */
export async function laptopAPhraseCardKeepsItsButtonsOnOneRow(ctx) {
  const page = await openOnLaptop(ctx, ctx.books.spanish);
  const a = await page.wordRect('Marta', 0);
  const c = await page.wordRect('en', 0);
  await page.mouse('mouseMoved', a.x, a.y);
  await page.mouse('mousePressed', a.x, a.y, { button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 12; i++) await page.mouse('mouseMoved', a.x + ((c.x - a.x) * i) / 12, a.y + ((c.y - a.y) * i) / 12, { button: 'left', buttons: 1 });
  await page.mouse('mouseReleased', c.x, c.y, { button: 'left', buttons: 0, clickCount: 1 });
  await page.waitFor(() => window.__e2e.button('Add a definition', '.hl-popup') !== null, { message: 'the phrase card with Add a definition', timeout: 15_000 });
  await page.settled({ atLeast: 400 });
  const rows = await page.evaluate(() => {
    const p = window.__e2e.popup();
    const top = (el) => Math.round(el.getBoundingClientRect().top);
    return { add: top(window.__e2e.button('Add a definition', '.hl-popup')), round: top(p.querySelector('.word-panel-low-round')) };
  });
  assert.equal(rows.round, rows.add, `the round buttons stand on Add a definition's row (${JSON.stringify(rows)})`);
}

/** Sort, wide on purpose to show its list beside the card, never covers the book's text: the text makes room beside it
 *  (R19 hana-7 and the laptop walkthrough, 14 Dec: the page slid under Sort and was cut mid-word). */
export async function laptopSortLeavesTheBooksTextWhole(ctx) {
  const page = await openOnLaptop(ctx, ctx.books.spanish);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort-column[open]'), { message: 'Sort open' });
  await page.settled({ atLeast: 800 });
  const covered = await page.evaluate(() => {
    const left = document.querySelector('.sort-column[open]').getBoundingClientRect().left;
    return window.__e2e
      .words()
      .filter((w) => window.__e2e.inView(w))
      .map((w) => w.getBoundingClientRect())
      .filter((r) => r.right > left + 1).length;
  });
  assert.equal(covered, 0, 'no word on screen lies under Sort');
}
