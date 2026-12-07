/**
 * One Close and one panel frame (round E, stories CF1 to CF15, locked 6 Dec 2026). On a phone every place opened
 * from ⋯ covers the footline and ends in its own last row, with one Close exactly where ⋯ was; one step inside a
 * place the row is "‹ <place>" and Close. On a computer every place opens in the column on the right and the
 * footline's button, where ⋯ was, is its Close. The phone's back, the browser's back and Escape go one step at a
 * time; a swipe down closes a panel all the way to the book.
 */
import assert from 'node:assert/strict';

const PHONE = {};
const DESKTOP = { width: 1280, height: 800, mobile: false };

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

/** After a step: at least `ms` (the old fixed sleep), and on until nothing moves (Page.settled). */
const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** The places on the desk and what each one shows when open. */
const PLACES = [
  ['Vocabulary', '#vocab-panel.open'],
  ['Practice', '.practice-content[open]'],
  ['Diary', '.diary-content[open]'],
  ['Copies', '.copies-place[open]'],
  ['Contents', '#toc-panel.open'],
  ['Text', '#text-sheet.open'],
  ['Settings', '.settings-book[open]'],
  ['Help', '.help-content:not(.diary-content)[open]'],
  ['Sort', '.sort-column[open]'],
];

async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  return page;
}

/** The Close buttons a reader can see now: on screen, not hidden, and the topmost thing at their middle.
 *  A tip's × ("Close tip") closes the tip, not the place, so it is not one of them. */
const visibleCloses = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((b) => b.textContent.trim() === 'Close' || b.getAttribute('aria-label') === 'Close' || (/^Close /.test(b.getAttribute('aria-label') ?? '') && b.getAttribute('aria-label') !== 'Close tip'))
      .filter((b) => {
        const r = b.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || r.bottom <= 0 || r.top >= innerHeight) return false;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return hit !== null && (hit === b || b.contains(hit));
      })
      .map((b) => b.closest('[id], dialog')?.id || b.closest('dialog')?.className || 'footline'),
  );

/** Where ⋯ is: the middle of the footline's end. */
const menuSpot = (page) =>
  page.evaluate(() => {
    const end = document.querySelector('#footline .footline-end');
    const r = end.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });

/** What a press at (x, y) would press: the button there, by its name (the footline's whole line is one button). */
const buttonAt = (page, spot) =>
  page.evaluate((x, y) => {
    const b = document.elementFromPoint(x, y)?.closest('button');
    if (!b) return null;
    // A Close that names what it closes ("Close vocabulary") reads "Close" on screen.
    return b.textContent.trim() === 'Close' ? 'Close' : (b.getAttribute('aria-label') ?? b.textContent.trim());
  }, spot.x, spot.y);

async function eachPlaceClosesWhereTheMenuWas(ctx, size, label) {
  const page = await openBook(ctx, size);
  const problems = [];
  // The desk itself first: ⋯ pressed twice in the same spot opens it, then closes it (CF6).
  const spot = await menuSpot(page);
  await page.click(spot.x, spot.y);
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk open' });
  await settle(page);
  if ((await buttonAt(page, spot)) !== 'Close') problems.push(`the desk: ${await buttonAt(page, spot)} where ⋯ was`);
  await page.click(spot.x, spot.y);
  await page.waitFor(() => !document.querySelector('#desk'), { message: 'the desk closed from the same spot' });
  await settle(page);

  for (const [name, shown] of PLACES) {
    await page.click(spot.x, spot.y);
    await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk open' });
    await page.clickButton(name, { within: '#desk' });
    await page.waitFor((sel) => document.querySelector(sel), { message: `${name} open`, timeout: 10_000 }, shown);
    await settle(page, 600);
    const at = await buttonAt(page, spot);
    if (at !== 'Close') problems.push(`${name}: "${at}" where ⋯ was`);
    const closes = await visibleCloses(page);
    if (closes.length !== 1) problems.push(`${name}: ${closes.length} Close buttons in view (${closes.join(', ')})`);
    // A second press in the same spot closes it.
    await page.click(spot.x, spot.y);
    await page.waitFor((sel) => !document.querySelector(sel), { message: `${name} closed by a press where ⋯ was` }, shown);
    await settle(page, 500);
  }
  assert.deepEqual(problems, [], `${label}: one Close, where ⋯ was, for the desk and every place`);
  await page.close();
}

export async function phoneEveryPlaceHasOneCloseWhereTheMenuWas(ctx) {
  await eachPlaceClosesWhereTheMenuWas(ctx, PHONE, 'phone');
}

export async function laptopEveryPlaceHasOneCloseWhereTheMenuWas(ctx) {
  await eachPlaceClosesWhereTheMenuWas(ctx, DESKTOP, 'laptop');
}

/** On a computer every place opens in the column on the right, below the book's name, with nothing dimmed (CF11). */
export async function laptopEveryPlaceOpensInTheColumn(ctx) {
  const page = await openBook(ctx, DESKTOP);
  const problems = [];
  for (const [name, shown] of PLACES.filter(([n]) => n !== 'Text')) {
    await page.openPlace(name);
    await page.waitFor((sel) => document.querySelector(sel), { message: `${name} open`, timeout: 10_000 }, shown);
    await settle(page, 600);
    const box = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      const footline = document.querySelector('#footline').getBoundingClientRect();
      return { right: Math.round(innerWidth - r.right), width: Math.round(r.width), aboveFootline: r.bottom <= footline.top + 1, modal: el.matches(':modal'), title: el.querySelector('.frame-title, .panel-title')?.textContent };
    }, shown);
    if (box.right !== 0) problems.push(`${name} is ${box.right} px from the right edge`);
    if (!box.aboveFootline) problems.push(`${name} covers the footline`);
    if (box.modal) problems.push(`${name} is a modal dialog over a dimmed page`);
    if (['Settings', 'Help'].includes(name) && Math.abs(box.width - 480) > 2) problems.push(`${name} is ${box.width} px wide, not 480`);
    if (['Vocabulary', 'Contents', 'Practice'].includes(name) && Math.abs(box.width - 340) > 2) problems.push(`${name} is ${box.width} px wide, not 340`);
    await page.clickButton('Close', { within: '#footline' });
    await page.waitFor((sel) => !document.querySelector(sel), { message: `${name} closed` }, shown);
    await settle(page, 400);
  }
  assert.deepEqual(problems, [], 'every place in the one column');
  await page.close();
}

const historyNow = (page) => page.evaluate(() => ({ length: window.history.length, depth: window.history.state?.depth ?? 0 }));

/** The phone's back goes one step at a time: from a word's entry to the list, then to the book, and no further (CF8). */
export async function phoneBackGoesOneStepAtATime(ctx) {
  const page = await openBook(ctx, PHONE);
  const start = await historyNow(page);
  await page.openPlace('Vocabulary');
  // A new reader's words are all not marked yet: listed behind Unknown (R19 Q2).
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-unmarked'), { message: 'the line on words not marked yet' });
  await page.clickButton('Show them', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { message: 'the list' });
  await settle(page, 500);
  // A tap on a row opens its word (story VT4).
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row-btn').click());
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: 'the entry' });
  await settle(page, 400);
  // The word's sheet ends with "‹ | Back to list | ›" (story VT6); its middle button is the widest.
  const row = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-word-nav button')].map((b) => ({ text: b.textContent.trim(), width: Math.round(b.getBoundingClientRect().width) })));
  assert.equal(row.length, 3, `the word's last row (${JSON.stringify(row)})`);
  assert.equal(row[1].text, 'Back to list', 'the middle button of the last row');
  assert.ok(row[0].width < row[1].width && row[2].width < row[1].width, `the arrows are narrower than Back to list (${JSON.stringify(row)})`);

  await page.evaluate(() => window.history.back());
  await page.waitFor(() => document.querySelector('#vocab-panel.open:not(.showing-entry)'), { message: 'back: the list again, the panel open' });
  await settle(page, 300);
  await page.evaluate(() => window.history.back());
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'back again: the book' });
  await settle(page, 300);
  assert.equal((await historyNow(page)).depth, 0, 'no entry of the app left on top');
  assert.ok(await page.evaluate(() => window.__e2e.words().length > 0), 'still in HiLight, on the book');

  // Settings: a part, then its contents page, then the book.
  await page.openPlace('Settings');
  await page.waitFor(() => document.querySelector('.settings-book[open] .contents-line'), { message: 'Settings' });
  await page.evaluate(() => document.querySelector('.settings-book .contents-line').click());
  await page.waitFor(() => window.__e2e.button('Settings', document.querySelector('.settings-book .frame-last')), { message: '"‹ Settings" one step in' });
  await page.evaluate(() => window.history.back());
  await page.waitFor(() => document.querySelector('.settings-book[open] .contents-line'), { message: 'back: the contents page' });
  await settle(page, 300);
  await page.evaluate(() => window.history.back());
  await page.waitFor(() => !document.querySelector('.settings-book[open]'), { message: 'back again: the book' });
  await settle(page, 300);
  // Closed by Close, a place leaves no history behind (as phone-back.e2e checks for the word panel).
  await page.openPlace('Help');
  await page.waitFor(() => document.querySelector('.help-content[open]'), { message: 'Help' });
  await settle(page, 300);
  await page.clickButton('Close', { within: '.help-content' });
  await page.waitFor(() => !document.querySelector('.help-content[open]'), { message: 'Help closed' });
  await settle(page, 400);
  assert.equal((await historyNow(page)).depth, 0, 'Close took its entry off');
  assert.equal((await historyNow(page)).length, start.length + 1, 'the history holds one spare entry at most, from the first opening');
  await page.close();
}

/** Escape goes one step at a time too, on a computer: a Settings part to its contents page, then the book (CF8). */
export async function laptopEscapeGoesOneStepAtATime(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await page.openPlace('Settings');
  await page.waitFor(() => document.querySelector('.settings-book[open] .contents-line'), { message: 'Settings' });
  await page.clickButton('Text', { within: '.settings-book', partial: true });
  await page.waitFor(() => document.querySelector('.settings-book .frame-head-back'), { message: '"‹ Settings" opens the title row in the column' });
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.settings-book[open] .contents-line'), { message: 'Escape: the contents page' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.settings-book[open]'), { message: 'Escape again: the book' });
  await page.close();
}

/** A swipe down from the handle (a full page: its title row) closes every surface on a phone, all the way to the book (CF7). */
export async function phoneSwipeDownClosesEverySurface(ctx) {
  const page = await openBook(ctx, PHONE);
  const problems = [];
  for (const [name, shown] of PLACES.filter(([n]) => n !== 'Sort')) {
    await page.openPlace(name);
    await page.waitFor((sel) => document.querySelector(sel), { message: `${name} open`, timeout: 10_000 }, shown);
    await settle(page, 600);
    const handle = await page.evaluate((sel) => {
      // A sheet is swiped from its handle; a full page, which has none (rough edges audit), from its title row.
      const handle = document.querySelector(`${sel} .frame-handle`);
      const h = handle && handle.getBoundingClientRect().height > 0 ? handle : document.querySelector(`${sel} .frame-head`);
      if (!h) return null;
      const r = h.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, shown);
    if (!handle) {
      problems.push(`${name} has no handle`);
      continue;
    }
    await page.touch('touchStart', [handle]);
    for (let i = 1; i <= 10; i++) {
      await page.touch('touchMove', [{ x: handle.x, y: handle.y + 16 * i }]);
      await settle(page, 16);
    }
    await page.touch('touchEnd', []);
    const closed = await page
      .waitFor((sel) => !document.querySelector(sel), { message: `${name} swiped away`, timeout: 3000 }, shown)
      .then(() => true, () => false);
    if (!closed) {
      problems.push(`${name} stayed open after a swipe down`);
      await page.key('Escape');
    }
    await settle(page, 500);
  }
  assert.deepEqual(problems, [], 'a swipe down closes every surface');
  await page.close();
}
