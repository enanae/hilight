/**
 * A brand-new reader's first session, tried hard (break test, 17 Dec 2026): an empty device, a shaky connection,
 * storage the browser keeps from the app, fast double taps.
 *
 * - A reload on "Before you start" comes back to it, and then to the title page, instead of dropping a brand-new
 *   reader into the text with neither.
 * - The reader's code that fails to download once (a phone on a shaky connection, on its first visit, before the
 *   service worker keeps the app's files) is tried again: "Start with this book" opens the book, and a tap made while
 *   the code is still missing opens it once the connection is back. Before, the tap did nothing until a reload.
 */
import assert from 'node:assert/strict';
import { answerSetup, startFromTitlePage, waitForSetup } from './lib/before-reading.mjs';

export const knownDefects = {};

const READER_FAILED = 'Could not load the reading screen. Check your internet connection. HiLight will try again as soon as you are back online.';
const messages = () => [...document.querySelectorAll('.message-line-text')].map((m) => m.textContent.trim());

async function startPageWithoutTheReader(ctx) {
  const page = await ctx.newPage({ firstVisit: true, sortFirst: true, titlePage: true });
  await page.session.send('Network.setBlockedURLs', { urls: ['*/assets/reading-part-*.js'] });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('[aria-label^="Language you are learning"]'), { message: 'the start page' });
  await page.waitFor(() => [...document.querySelectorAll('.message-line-text')].some((x) => x.textContent.startsWith('Could not load the read')), { message: 'the reader could not load' });
  return page;
}

const pressStart = (page) => page.evaluate(() => window.__e2e.button('Start with this book', document, true).click());

async function intoTheBook(page) {
  await answerSetup(page, 'New to');
  await startFromTitlePage(page);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the first chapter', timeout: 15_000 });
}

export async function phoneReaderThatFailedToDownloadOnceStillOpensTheFreeBook(ctx) {
  const page = await startPageWithoutTheReader(ctx);
  await page.session.send('Network.setBlockedURLs', { urls: [] });
  await pressStart(page);
  await waitForSetup(page);
  await intoTheBook(page);
  assert.deepEqual(
    (await page.evaluate(messages)).filter((m) => m === READER_FAILED || /could not load/i.test(m)),
    [],
    'no message about the reader once it has come',
  );
}

export async function phoneFreeBookTappedWhileTheReaderIsMissingOpensOnceItComes(ctx) {
  const page = await startPageWithoutTheReader(ctx);
  // Still missing when the book is chosen: the tap tries again, and the book's opening shows while it waits.
  await pressStart(page);
  await page.waitFor(() => !document.querySelector('[aria-label^="Language you are learning"]')?.checkVisibility(), { message: 'the start page gives way to the opening book' });
  // Not a blank page while it waits: the book's title and the steps, as the reading screen shows them.
  await page.waitFor(() => document.querySelector('.opening-before-reader .hl-opening-title')?.checkVisibility(), { message: "the book's title while the reading screen loads" });
  await page.session.send('Network.setBlockedURLs', { urls: [] });
  // Tried again on its own after a few seconds, with no reload and no second tap.
  await page.waitFor(() => document.querySelector('dialog.before-page[open]'), { message: 'the setup page, once the reader came', timeout: 20_000 });
  await intoTheBook(page);
}

// The reading app's actions come in a file of their own, which a dropped connection misses as well: the tap waited
// for the reading app but not for them, and the book was dropped with "Part of HiLight could not load".
export async function phoneFreeBookTappedWhileTheReaderAndItsActionsAreMissingOpensOnceTheyCome(ctx) {
  const page = await ctx.newPage({ firstVisit: true, sortFirst: true, titlePage: true });
  await page.session.send('Network.setBlockedURLs', { urls: ['*/assets/reading-part-*.js', '*/assets/actions-*.js'] });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('[aria-label^="Language you are learning"]'), { message: 'the start page' });
  await page.waitFor(() => [...document.querySelectorAll('.message-line-text')].some((x) => x.textContent.startsWith('Could not load the read')), { message: 'the reader could not load' });
  await pressStart(page);
  await page.settled({ atLeast: 500 });
  await page.session.send('Network.setBlockedURLs', { urls: [] });
  await page.waitFor(() => document.querySelector('dialog.before-page[open]'), { message: 'the setup page, once the reader came', timeout: 20_000 });
  assert.deepEqual((await page.evaluate(messages)).filter((m) => /could not load/i.test(m)), [], 'no message that part of HiLight could not load');
  await intoTheBook(page);
}

// Try again, pressed while the connection is still gone, takes the message away; the try fails too, and the start page
// said nothing more, as if nothing were wrong (code review of #1074, 17 Dec).
export async function phoneTryAgainThatFailsAgainSaysSoAgain(ctx) {
  const page = await startPageWithoutTheReader(ctx);
  await page.clickButton('Try again');
  await page.settled({ atLeast: 1500 });
  assert.deepEqual((await page.evaluate(messages)).filter((m) => m === READER_FAILED), [READER_FAILED], 'the message, once more');
  await page.session.send('Network.setBlockedURLs', { urls: [] });
  await page.waitFor(() => !document.querySelector('.message-line-text'), { message: 'the message gone once the reader came', timeout: 20_000 });
}

/** The middle of a button and whether a finger there touches it (and not a message lying over it). */
const startButtonReachable = () => {
  const b = window.__e2e.button('Start with this book', document, true);
  const r = b.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, reachable: b === hit || b.contains(hit), hit: hit?.className ?? null };
};

export async function phoneAMessageOnTheStartPageLeavesStartWithThisBookFree(ctx) {
  // A browser that keeps no storage for the app (some private windows): the start page says so at once.
  const page = await ctx.newPage({ firstVisit: true, sortFirst: true, titlePage: true });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { Object.defineProperty(window, 'indexedDB', { get: () => undefined }); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.message-line-text')?.textContent.includes("can't save"), { message: "the message that HiLight can't save" });
  await page.settled({ quietMs: 300 });
  const start = await page.evaluate(startButtonReachable);
  assert.ok(start.reachable, `a finger on Start with this book touches the button, not ${start.hit}`);
  const line = await page.evaluate(() => document.querySelector('.message-line').getBoundingClientRect().bottom);
  const band = await page.evaluate(() => document.querySelector('.start-band').getBoundingClientRect().top);
  assert.ok(line <= band, `the message sits above the band (its foot at ${line}, the band's top at ${band})`);
  await page.click(start.x, start.y);
  await waitForSetup(page);
  await intoTheBook(page);
}

/** The focused element, through the book's shadow roots. */
const focused = () => {
  let at = document.activeElement;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  return at ? { tag: at.tagName.toLowerCase(), text: at.textContent.trim() } : null;
};

export async function laptopTabFromTheTitlePageGoesToStartReading(ctx) {
  // A reader using only the keyboard: Tab is how a button is reached. On the title page the first Tab started the
  // words instead, and the first word's panel opened over Start reading.
  const page = await ctx.newPage({ width: 1280, height: 800, firstVisit: true, sortFirst: true, titlePage: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => window.__e2e?.button?.('Start with this book', document, true), { message: 'the start page' });
  await page.clickButton('Start with this book', { partial: true });
  await answerSetup(page, 'New to');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-lead-row')?.shadowRoot?.querySelector('.hl-title-page-start'), { message: 'the title page' });
  await page.settled({ quietMs: 300 });
  await page.key('Tab');
  assert.deepEqual(await page.evaluate(focused), { tag: 'button', text: 'Start reading' });
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no word panel over the title page');
  await page.key('Enter');
  await page.waitFor(() => !window.__e2e.root().querySelector('.hl-lead-row'), { message: 'the title page gone' });
  // Then Tab starts the words, as on any page.
  await page.settled({ quietMs: 300 });
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'Tab starts the words after Start reading' });
}

export async function laptopEnterOnTheTitlePageStartsReading(ctx) {
  // Red team 21 Dec, L6: Enter on the title page opened the first word's panel over Start reading; Alt+← (the
  // browser's Back) turned a page and Alt+→ opened a word.
  const page = await ctx.newPage({ width: 1280, height: 800, firstVisit: true, sortFirst: true, titlePage: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => window.__e2e?.button?.('Start with this book', document, true), { message: 'the start page' });
  await page.clickButton('Start with this book', { partial: true });
  await answerSetup(page, 'New to');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-lead-row')?.shadowRoot?.querySelector('.hl-title-page-start'), { message: 'the title page' });
  await page.settled({ quietMs: 300 });
  await page.key('Enter');
  await page.waitFor(() => !window.__e2e.root().querySelector('.hl-lead-row'), { message: 'Enter pressed Start reading' });
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no word panel opened');
  await page.settled({ quietMs: 300 });
  const top = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  await page.session.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39, modifiers: 1 });
  await page.session.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39, modifiers: 1 });
  await page.settled({ quietMs: 300 });
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'Alt+→ is the browser\'s, not a word');
  assert.equal(await page.evaluate(() => window.__e2e.scroller().scrollTop), top, 'and turns no page');
}

export async function phoneAMessageOverBeforeYouStartLeavesOpenTheBookFree(ctx) {
  // A message still showing when Before you start opens (here, that the browser keeps no storage for the app; also
  // "You are offline" when the connection goes) lay over Open the book.
  const page = await ctx.newPage({ firstVisit: true, sortFirst: true, titlePage: true });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { Object.defineProperty(window, 'indexedDB', { get: () => undefined }); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => window.__e2e?.button?.('Start with this book', document, true), { message: 'the start page' });
  await page.settled({ quietMs: 300 });
  const start = await page.evaluate(startButtonReachable);
  await page.click(start.x, start.y);
  await waitForSetup(page);
  await page.waitFor(() => [...document.querySelectorAll('.message-line-text')].some((m) => m.checkVisibility()), { message: 'a message on Before you start' });
  await page.evaluate(() => [...document.querySelector('dialog.before-page[open]').querySelectorAll('button')].find((x) => x.textContent.trim().startsWith('New to')).click());
  await page.settled({ quietMs: 300 });
  const open = await page.evaluate(() => {
    const b = document.querySelector('dialog.before-page[open] .before-open');
    const r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, reachable: b === hit || b.contains(hit), hit: hit?.className ?? null, disabled: b.disabled };
  });
  assert.equal(open.disabled, false);
  assert.ok(open.reachable, `a finger on Open the book touches the button, not ${open.hit}`);
  await page.click(open.x, open.y);
  await page.waitFor(() => !document.querySelector('dialog.before-page[open]'), { message: 'Before you start closed' });
}

export async function phoneTheWordPanelWorksAfterTheConnectionDroppedForAMoment(ctx) {
  // On a first visit the service worker does not yet serve the app's files. The connection gone for a moment right
  // after the book opened left the word panel's code missing for the whole visit: no tap opened a word.
  const page = await ctx.newPage({ firstVisit: true, sortFirst: true, titlePage: true });
  await page.session.send('Network.setBlockedURLs', { urls: ['*/assets/DefinitionPopup-*.js'] });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => window.__e2e?.button?.('Start with this book', document, true), { message: 'the start page' });
  await pressStart(page);
  await intoTheBook(page);
  await page.waitFor(() => [...document.querySelectorAll('.message-line-text')].some((m) => m.textContent.startsWith('Could not load that panel')), { message: 'the panel could not load' });
  await page.session.send('Network.setBlockedURLs', { urls: [] });
  const word = await page.evaluate(() => window.__e2e.words()[5].textContent);
  const at = await page.wordRect(word, 0, { scroll: true });
  // The reader goes on reading for a while, then taps a word: the panel's code has been fetched again meanwhile.
  await new Promise((resolve) => setTimeout(resolve, 11_000));
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'a tap opens the word panel' });
}

export async function phoneAReloadOnBeforeYouStartComesBackToIt(ctx) {
  const page = await ctx.newPage({ firstVisit: true, sortFirst: true, titlePage: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('[aria-label^="Language you are learning"]'), { message: 'the start page' });
  await pressStart(page);
  await waitForSetup(page);
  // The book is kept on the shelf in the background: a reload right after it is shown may come before that.
  await page.waitFor(() => localStorage.getItem('hilight-book-positions') !== null, { message: 'the book kept' });
  await page.settled({ quietMs: 500 });
  await page.reload();
  await waitForSetup(page);
  await intoTheBook(page);
}

// A place whose code does not come says so each time the reader opens it: the message was said once a visit, so once
// put away, Contents opened again did nothing and said nothing (code review of #1074, 17 Dec).
export async function laptopContentsThatFailsToLoadTwiceSaysSoBothTimes(ctx) {
  const PANEL = 'Could not load that panel. Check your internet connection and try again.';
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.session.send('Network.setBlockedURLs', { urls: ['*/assets/TocPanel-*.js'] });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 800 });
  await page.openPlace('Contents');
  await page.waitFor((m) => [...document.querySelectorAll('.message-line-text')].some((x) => x.textContent.trim() === m), { message: 'the message', timeout: 8000 }, PANEL);
  await page.clickButton('Dismiss');
  await page.settled({ atLeast: 800 });
  assert.deepEqual((await page.evaluate(messages)).filter((m) => m === PANEL), [], 'put away');
  await page.openPlace('Contents');
  await page.settled({ atLeast: 1500 });
  assert.deepEqual((await page.evaluate(messages)).filter((m) => m === PANEL), [PANEL], 'the second open that fails says so too');
}

/**
 * A double click, the habit of selecting a word on any web page, moves the word one level, as one click does; a
 * triple click too (red team 21 Dec, L1: a double click made a word Known unseen, a triple click unknown again).
 */
export async function laptopADoubleClickMarksAWordOnce(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ quietMs: 300 });
  const clicks = async (word, n) => {
    const at = await page.wordRect(word);
    for (let k = 1; k <= n; k++) {
      await page.mouse('mousePressed', at.x, at.y, { button: 'left', buttons: 1, clickCount: k });
      await page.mouse('mouseReleased', at.x, at.y, { button: 'left', buttons: 0, clickCount: k });
    }
    await page.settled({ quietMs: 300 });
    return (await page.wordRect(word)).level;
  };
  const once = await clicks('casa', 1);
  assert.notEqual(once, '0', 'one click marks');
  assert.equal(await clicks('ventana', 2), once, 'a double click marks as one click does');
  assert.equal(await clicks('Marta', 3), once, 'a triple click too');
}

/**
 * Walks of 21 Dec 2026 (laptop reader A3): the start page drew a definition for "Click an underlined word", but on a
 * laptop a click marks the word (Ane, 2 Dec) and nothing said how to see a definition. Settled by reader and expert
 * interviews: the start page says what a click does, and the first click that marks a word opens its card once, with a
 * tip on the right-click and the choice to swap.
 */
export async function laptopFirstClickSaysWhatAClickDoes(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { if (localStorage.getItem('hilight-tips') === null) localStorage.setItem('hilight-tips', '{"off":false,"done":[]}'); } catch {}`,
  });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-step'), { message: 'the start page' });
  // Headless Chrome reports no hovering pointer: a click on the page's empty margin tells the app a mouse is in use.
  await page.click(4, 400, { pointer: 'mouse' });
  const steps = await page.waitFor(() => [...document.querySelectorAll('.start-step')].map((s) => s.textContent.trim()).filter(Boolean).join(' | ') || null, { message: 'the start page steps' });
  assert.match(steps, /Right-click a word to see its definition \| Click a word to mark how well you know it/);
  await page.openBook(ctx.books.spanish);
  await page.settled({ quietMs: 300 });
  const first = 'ventana';
  const at = await page.wordRect(first);
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the card opens with the first click' });
  const tip = await page.waitFor(() => [...document.querySelectorAll('.slip-tip')].find((t) => t.textContent.includes('right-click'))?.textContent ?? null, { message: 'the first-click tip' });
  assert.match(tip, /Show definitions on click/);
  assert.notEqual((await page.wordRect(first)).level, '0', 'the click still marked the word');
  // The card shows the level the click gave (red team 21 Dec, L2: it said Unknown while the page said Learning).
  const shown = await page.waitFor(() => [...(window.__e2e.popup()?.querySelectorAll('.level-band button[aria-pressed="true"]') ?? [])].map((b) => b.getAttribute('aria-label'))[0] ?? null, { message: 'a level pressed on the card' });
  assert.match(shown, /^Learning/, `the card's level (${shown})`);
  await page.clickButton('Show definitions on click');
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-tap-changes-level')), 'off');
  // Once ever: the next click shows the definition and marks nothing.
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the card closed' });
  const second = 'casa';
  const next = await page.wordRect(second);
  await page.click(next.x, next.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the card for the second word' });
  await page.settled({ quietMs: 300 });
  assert.equal((await page.wordRect(second)).level, '0', 'a click now only shows the definition');
}

/**
 * A double click, the habit of selecting a word on any web page, moves the word one level, as one click does; a
 * triple click too (red team 21 Dec, L1: a double click made a word Known unseen, a triple click unknown again).
 */
export async function laptopADoubleClickMarksAWordOnce(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ quietMs: 300 });
  const clicks = async (word, n) => {
    const at = await page.wordRect(word);
    for (let k = 1; k <= n; k++) {
      await page.mouse('mousePressed', at.x, at.y, { button: 'left', buttons: 1, clickCount: k });
      await page.mouse('mouseReleased', at.x, at.y, { button: 'left', buttons: 0, clickCount: k });
    }
    await page.settled({ quietMs: 300 });
    return (await page.wordRect(word)).level;
  };
  const once = await clicks('casa', 1);
  assert.notEqual(once, '0', 'one click marks');
  assert.equal(await clicks('ventana', 2), once, 'a double click marks as one click does');
  assert.equal(await clicks('Marta', 3), once, 'a triple click too');
}
