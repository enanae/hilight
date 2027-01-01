/**
 * Two fixes on a phone (4 Dec 2026): the back gesture closes an open word sheet, as in an installed app, and leaves
 * no stale history behind; and while a finger drags the sheet by its heading (the keyboard up for a note), its
 * moves are the sheet's alone, so Safari does not also pan the page under the keyboard.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
const history = (page) => page.evaluate(() => ({ length: window.history.length, own: window.history.state?.['hilight-open'] === true }));

async function openSheet(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the sheet with "house"' });
  await page.settled({ atLeast: 300 });
  return page;
}

export async function theBackGestureClosesTheSheet(ctx) {
  const page = await openSheet(ctx);
  const open = await history(page);
  assert.ok(open.own, 'an open sheet has a history entry of its own');

  // Word by word, the sheet stays open: still one entry.
  for (let i = 0; i < 3; i++) {
    await page.clickButton('Next word', { within: '.hl-popup' });
    await page.settled({ atLeast: 150 });
  }
  assert.deepEqual(await history(page), open, 'stepping through words adds no history');

  await page.evaluate(() => window.history.back());
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closed by going back' });
  assert.equal((await history(page)).own, false, 'going back took the entry off');
  assert.ok(await page.evaluate(() => document.querySelector('#book-title')?.textContent), 'the book is still open');
}

/** Settings takes the place of its "Loading" frame: going back in that very moment left HiLight (three full runs of 2.5.0, 26 Dec 2026). */
export async function goingBackAsSettingsHasLoadedStaysInHiLight(ctx) {
  const page = await ctx.newPage();
  const letGo = page.holdRequests('/SettingsBook-');
  await page.goto(ctx.appUrl);
  await page.clickButton('Settings');
  await page.waitFor(() => document.querySelector('dialog[open] .hl-ph-line'), { message: 'the Loading frame of Settings' });
  await page.settled();
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.modal.settings-book .book-page')) return;
      observer.disconnect();
      window.history.back();
    });
    observer.observe(document.body, { subtree: true, childList: true });
  });
  letGo();
  await page.waitFor(() => !document.querySelector('dialog[open]') && document.querySelector('#upload-area:not(.hidden)') !== null, { message: 'Settings closed, and the start page still there' });
  assert.equal((await history(page)).own, false, 'going back took the entry off');
}

/** Going back while Vocabulary or Contents was still being fetched closed the book too (merge line, 30 Dec 2026). */
export async function goingBackWhileAPanelLoadsKeepsTheBook(ctx) {
  for (const [place, code] of [['Vocabulary', '/VocabPanel-'], ['Contents', '/TocPanel-']]) {
    const page = await ctx.newPage();
    const letGo = page.holdRequests(code);
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    await page.openPlace(place);
    await page.waitFor(() => document.querySelector('.frame.open .panel-waiting-body'), { message: `the Loading frame of ${place}` });
    await page.settled();
    assert.ok((await history(page)).own, `${place} has a history entry of its own while it loads`);
    await page.evaluate(() => window.history.back());
    await page.waitFor(() => !document.querySelector('.panel-waiting-body'), { message: `${place} closed by going back` });
    letGo();
    await page.settled({ atLeast: 300 });
    assert.equal((await history(page)).own, false, 'going back took the entry off');
    assert.ok(await page.evaluate(() => document.querySelector('#book-title')?.textContent), 'the book is still open');
    await page.close();
  }
}

/** A tablet's screen is as large as a computer's, but Back closes what is open there too: it left HiLight for the tablet's home screen (Android emulator, 25 Dec 2026). */
export async function backOnATabletClosesTheWordAndThePlace(ctx) {
  for (const [width, height] of [[1280, 648], [800, 1128]]) {
    const page = await ctx.newPage({ width, height, mobile: true });
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    await page.openPlace('Vocabulary');
    await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'Vocabulary' });
    await page.evaluate(() => window.history.back());
    await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Vocabulary closed by going back' });
    const word = await page.wordRect('casa', 0, { scroll: true });
    await page.longPress(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word card' });
    await page.settled({ atLeast: 300 });
    assert.ok((await history(page)).own, `at ${width} px an open word has a history entry of its own`);
    await page.evaluate(() => window.history.back());
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word closed by going back' });
    assert.equal((await history(page)).own, false, 'going back took the entry off');
    assert.ok(await page.evaluate(() => document.querySelector('#book-title')?.textContent), 'the book is still open');
    await page.close();
  }
}

/** On a computer the browser's Back leaves HiLight, as on any web page (story CF8). */
export async function aComputersBackIsLeftToTheBrowser(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'Vocabulary' });
  await page.settled({ atLeast: 300 });
  assert.equal((await history(page)).own, false, 'an open place adds no history');
}

export async function aSheetClosedAnotherWayLeavesNoHistory(ctx) {
  const page = await openSheet(ctx);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closed by Escape' });
  await page.settled({ atLeast: 200 });
  assert.equal((await history(page)).own, false, 'the sheet took its entry off again');
  // A step back now leaves the reader where it is: no sheet comes back, no error.
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the sheet open again' });
  assert.ok((await history(page)).own, 'opened again, it has its entry again');
}

export async function aDragOnTheHeadingIsTheSheetsAlone(ctx) {
  const page = await openSheet(ctx);
  await page.settled({ atLeast: 300 });
  await page.evaluate(() => {
    window.__moves = [];
    window.addEventListener('touchmove', (event) => window.__moves.push(event.defaultPrevented), { passive: true });
  });
  const head = await page.evaluate(() => {
    const r = window.__e2e.popup().querySelector('.word-panel-low-row').getBoundingClientRect();
    return { x: r.left + r.width / 3, y: r.top + r.height / 2 };
  });
  await page.touch('touchStart', [head]);
  for (let i = 1; i <= 8; i++) {
    await page.touch('touchMove', [{ x: head.x, y: head.y + 10 * i }]);
    await wait(page, 16);
  }
  await page.touch('touchEnd', []);
  await wait(page, 400);
  const moves = await page.evaluate(() => window.__moves);
  assert.ok(moves.length > 0, 'the moves reached the page');
  assert.ok(moves.every(Boolean), `every move of the drag was kept from the page (${JSON.stringify(moves)})`);
}
