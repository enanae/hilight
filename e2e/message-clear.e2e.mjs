/**
 * The message line after a mark ("fin: Known" with its Undo) stands on the word panel's top edge, over the page.
 * Ane, 7 Dec: pressing Learning gave a message that covered the word being read. The text now moves once, by the
 * least that shows it, so the open word is never under the message line.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** The open word (its selection), the message line and the panel, as boxes; null for what is not there. */
const boxes = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const word = window.__e2e.root()?.querySelector('.hl-pressed');
    const line = popup?.querySelector('.panel-message-line');
    const rect = (el) => (el ? window.__e2e.rect(el) : null);
    return { word: rect(word), text: word?.textContent ?? null, line: rect(line), panel: rect(popup) };
  });

/** A phone with the Spanish book and a word's panel open. */
async function openAWord(ctx, { moveOn }) {
  const page = await ctx.newPage();
  // A reader who switched "Go to the next word after marking" off: the word stays open after the mark.
  if (!moveOn) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('hilight-word-mode-move-on', 'off')` });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the word panel' });
  await settle(page);
  return page;
}

/** Open instead a word whose line sits just above the panel, where the message line will stand. */
async function bringTheWordDownToThePanel(page) {
  const target = await page.evaluate(() => {
    const top = window.__e2e.popup().getBoundingClientRect().top;
    const word = window.__e2e.words().find((s) => {
      const r = s.getBoundingClientRect();
      return /^\p{L}{3,}$/u.test(s.textContent) && r.bottom <= top - 2 && r.bottom > top - 44;
    });
    return word ? window.__e2e.rect(word) : null;
  });
  assert.ok(target, 'a word on the line just above the panel');
  await page.longPress(target.x, target.y);
  await settle(page);
  const before = await boxes(page);
  assert.ok(before.word && before.panel, 'the word is open');
  assert.ok(before.word.bottom <= before.panel.top && before.word.bottom > before.panel.top - 44, `the word sits just above the panel (word ${before.word.bottom}, panel ${before.panel.top})`);
  return before;
}

async function markLearning(page) {
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.panel-message-line'), { message: 'the message line' });
  await settle(page);
}

/** Ane's screenshot: after a mark the panel moves on to the next word, and the message line covered it. */
export async function theNextWordIsNotUnderTheMessageLine(ctx) {
  const page = await openAWord(ctx, { moveOn: true });
  await bringTheWordDownToThePanel(page);
  await markLearning(page);
  const after = await boxes(page);
  assert.ok(after.word, 'a word is open after the mark');
  if (process.env.MESSAGE_SHOTS) await page.screenshot(`${process.env.MESSAGE_SHOTS}/phone-move-on.png`);
  assert.ok(after.word.bottom <= after.line.top, `"${after.text}" (bottom ${after.word.bottom}) shows above the message line (top ${after.line.top})`);
  assert.ok(after.word.top >= 0, 'and not above the screen');
  await page.close();
}

/** With move-on off, the marked word itself stays open and must stay in sight above the message line. */
export async function theMarkedWordIsNotUnderTheMessageLine(ctx) {
  const page = await openAWord(ctx, { moveOn: false });
  const before = await bringTheWordDownToThePanel(page);
  await markLearning(page);
  const after = await boxes(page);
  if (process.env.MESSAGE_SHOTS) await page.screenshot(`${process.env.MESSAGE_SHOTS}/phone-stay.png`);
  assert.equal(after.text, before.text, 'the same word stays open');
  assert.ok(after.word.bottom <= after.line.top, `"${after.text}" (bottom ${after.word.bottom}) shows above the message line (top ${after.line.top})`);
  // The least move (design rule 1): the text goes up by about the message line's height, not more.
  assert.ok(before.word.top - after.word.top <= after.line.height + 12, `the text moved by ${before.word.top - after.word.top} px, about the message line's height`);
  await page.close();
}

/** On a laptop the message line stands over the card or column it is about: the open word stays clear of it too. */
export async function onALaptopTheWordIsNotUnderTheMessageLine(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  const word = await page.wordRect('casa', 0, { scroll: true });
  // A right click opens the panel on a laptop (a plain click marks the word).
  await page.rightClick(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the word panel' });
  await settle(page);
  await markLearning(page);
  const after = await boxes(page);
  if (process.env.MESSAGE_SHOTS) await page.screenshot(`${process.env.MESSAGE_SHOTS}/laptop.png`);
  const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  assert.ok(!overlaps(after.word, after.line), `"${after.text}" is not under the message line`);
  await page.close();
}

/**
 * Motion round 9 (2B): Undo on the panel's message line takes the level back, and the line stays, saying what was
 * taken back ("casa: back to Unknown"), with × and no Undo to press twice by mistake.
 */
export async function phoneUndoSaysWhatWasTakenBack(ctx) {
  const page = await openAWord(ctx, { moveOn: false });
  await markLearning(page);
  const line = () => page.evaluate(() => window.__e2e.popup()?.querySelector('.panel-message-line')?.textContent.replace(/\s+/g, ' ').trim() ?? null);
  // One wide Undo that names what it takes back (ergonomics round 3).
  assert.match(await line(), /^Undo casa: Learning$/);
  await page.clickButton('Undo casa: Learning', { within: '.hl-popup' });
  await page.waitFor(() => /back to Unknown/.test(window.__e2e.popup()?.querySelector('.panel-message-line')?.textContent ?? ''), { message: 'the line says what was taken back' });
  assert.equal(await page.evaluate(() => window.__e2e.popup().querySelector('.panel-message-line .undo-button')), null, 'no Undo to press again');
  // Its "Aa" mark now shows the level the word went back to.
  assert.match(await line(), /^(Aa)?casa: back to Unknown$/);
  await page.close();
}

/**
 * Motion round 9 (edge cases of PR 515): a message on the page's line gives way once the reader reads on by half a
 * screen, so on a phone held sideways it does not cover the lines being read until the next press, and an offer
 * waiting behind it gets the line.
 */
export async function sidewaysPhoneMessageGivesWayWhenTheReaderReadsOn(ctx) {
  const page = await ctx.newPage({ width: 740, height: 360 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  // Mark known (the K key) says "… and N more: Known" on the page's line.
  await page.key('k');
  await page.waitFor(() => document.querySelector('.slip-area')?.children.length > 0, { message: 'a message on the line' });
  await page.evaluate(() => {
    const s = document.querySelector('.epub-scroller');
    s.scrollBy(0, 20);
  });
  await settle(page, 200);
  assert.ok(await page.evaluate(() => document.querySelector('.slip-area').children.length > 0), 'a small scroll is reading: the message stays');
  await page.evaluate(() => {
    const s = document.querySelector('.epub-scroller');
    s.scrollBy(0, s.clientHeight * 0.6);
  });
  await page.waitFor(() => document.querySelector('.slip-area').children.length === 0, { message: 'reading on by half a screen puts the message away' });
  await page.close();
}
