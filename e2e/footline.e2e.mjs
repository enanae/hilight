/**
 * The reading screen's footline, desk and shelf (stories R1 to R4): the book's name at the top, one thin line at
 * the bottom, and everything else over the page, which never moves.
 */
import assert from 'node:assert/strict';

/** The running head's, the footline's and the text's boxes, the text's first word, and the viewport's height. */
const layout = (page) =>
  page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const first = window.__e2e.firstVisible();
    return {
      head: box(document.querySelector('.running-head-title')),
      foot: box(document.querySelector('#footline .footline-row')),
      scroller: box(window.__e2e.scroller()),
      first: first && box(first),
      height: innerHeight,
    };
  });

export async function footlineAndDeskOnAPhone(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const before = await layout(page);
  assert.ok(before.head.top < 1 && before.head.bottom <= 44, `the house stands on a thin line at the top (${JSON.stringify(before.head)})`);
  assert.ok(Math.abs(before.foot.bottom - before.height) < 1, `the footline ends at the screen's bottom (${before.foot.bottom})`);
  assert.ok(before.foot.bottom - before.foot.top <= 60, `the footline is one thin line (${before.foot.bottom - before.foot.top} px)`);
  assert.equal(await page.evaluate(() => document.querySelector('#book-title')?.textContent), 'El reloj de la montaña');

  // The book's name opens Contents (Ane, 27 Dec 2026).
  const pressName = async () => {
    const name = await page.evaluate(() => window.__e2e.rect(document.querySelector('#book-title')));
    await page.click(name.x, name.y);
  };
  await pressName();
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents opened from the name' });
  await page.clickButton('Close contents', { within: '#toc-panel .frame-last' });
  await page.waitFor(() => document.querySelector('#toc-panel.open') === null, { message: 'Contents closed again' });
  await page.settled({ atLeast: 300 });
  // With the menu open, a press there only closes the menu.
  await page.openDesk();
  await pressName();
  await page.waitFor(() => document.querySelector('#desk') === null, { message: 'the menu closed' });
  assert.equal(await page.evaluate(() => document.querySelector('#toc-panel.open')), null, 'and nothing else opened');

  // ⋯ opens the tools menu over the page, growing up from ⋯ (SP4); the text does not move (design rule 1).
  const dots = await page.buttonCenter('Menu', { within: '#footline' });
  await page.openDesk();
  const desk = await page.evaluate(() => {
    const r = document.querySelector('#desk').getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, places: [...document.querySelectorAll('#desk .desk-place')].map((b) => b.textContent) };
  });
  assert.deepEqual(desk.places, ['Vocabulary', 'Practice', 'Sort words', 'Text', 'Word panel', 'Contents', 'Reading log', 'Backups', 'Settings', 'Help', 'Home']);
  const open = await layout(page);
  const foot = await page.evaluate(() => document.querySelector('#footline .footline-row').getBoundingClientRect().top);
  assert.ok(desk.bottom <= foot && foot - desk.bottom < 12 && desk.top >= 0, `the menu rises from just above the footline (${JSON.stringify(desk)}, footline at ${foot})`);
  assert.deepEqual(open.first, before.first, 'the text stays where it was');
  // ⋯ has become Close in the same spot: the same line, pressed again where it was pressed, closes (design rule 2, CF1).
  assert.ok(await page.evaluate(() => document.querySelector('#footline .footline-close') !== null), 'the footline says Close');
  assert.ok(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('#btn-desk') !== null, dots), 'Close is under the finger that pressed ⋯');
  await page.click(dots.x, dots.y);
  await page.waitFor(() => document.querySelector('#desk') === null, { message: 'the desk closed' });

  // A place opens what it names over the page, and its own Close row closes it again.
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents open' });
  assert.deepEqual((await layout(page)).first, before.first, 'the text stays where it was under Contents');
  await page.clickButton('Close contents', { within: '#toc-panel .frame-last' });
  await page.waitFor(() => document.querySelector('#toc-panel.open') === null, { message: 'Contents closed' });

  // The house opens the shelf, which pushes the page down whole instead of covering it (Ane, 8 Dec): the
  // first word moves down by the shelf's height and keeps its line, and no book lies over the page.
  await page.click(before.head.left + (before.head.right - before.head.left) / 2, (before.head.top + before.head.bottom) / 2);
  await page.waitFor(() => document.querySelector('#shelf:not([hidden]) .shelf-tile.current'), { message: 'the shelf with this book' });
  await page.waitFor(() => document.getAnimations().every((a) => a.timeline !== document.timeline), { message: 'the page moved down' });
  const pushed = await page.evaluate(() => ({
    shelf: document.querySelector('#shelf').getBoundingClientRect().toJSON(),
    page: document.querySelector('#reader-content-area').getBoundingClientRect().toJSON(),
  }));
  const under = (await layout(page)).first;
  assert.ok(pushed.page.top >= pushed.shelf.bottom - 0.5, `the page starts under the shelf (${JSON.stringify(pushed)})`);
  assert.ok(Math.abs(under.top - before.first.top - pushed.shelf.height) < 1, `the text moves down by the shelf's height (${before.first.top} to ${under.top})`);
  assert.equal(under.left, before.first.left, 'and keeps its line');
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('#shelf[hidden]'), { message: 'the shelf folded' });
  await page.waitFor(() => document.getAnimations().every((a) => a.timeline !== document.timeline), { message: 'the page moved back' });
  assert.deepEqual((await layout(page)).first, before.first, 'the text goes back where it was');

  // A long press opens the definition sheet at the foot of the screen, over the footline.
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.classList.contains('hl-popup-sheet'), { message: 'the definition sheet' });
  const sheet = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup()));
  assert.ok(sheet.top >= before.head.bottom - 0.5, `the sheet stays below the book's name (${sheet.top})`);
}

/**
 * The corner with the book's name and the pages left opens Contents, out to the edges of the screen, and a press anywhere
 * else on the bar opens the menu. A second press on the same spot closes it (Ane, 29 Dec 2026).
 */
export async function theBarsCornerOpensContentsAndTheRestTheMenu(ctx) {
  for (const size of [{ width: 375, height: 812, mobile: true }, { width: 1280, height: 800 }]) {
    const page = await ctx.newPage(size);
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    const spots = await page.evaluate(() => {
      const bar = document.querySelector('.footline-row').getBoundingClientRect();
      const name = document.querySelector('#btn-contents').getBoundingClientRect();
      const pages = document.querySelector('.footline-how').getBoundingClientRect();
      const middle = (bar.top + bar.bottom) / 2;
      return {
        'the name': { x: name.left + 20, y: (name.top + name.bottom) / 2, opens: '#toc-panel.open' },
        'the pages left': { x: pages.left + 20, y: pages.bottom - 4, opens: '#toc-panel.open' },
        'the end of the pages left': { x: pages.right - 2, y: pages.top + 2, opens: '#toc-panel.open' },
        'the edge of the screen': { x: 3, y: middle, opens: '#toc-panel.open' },
        'the foot of the screen': { x: pages.left + 20, y: bar.bottom - 1, opens: '#toc-panel.open' },
        'beside the corner': { x: Math.max(name.right, pages.right) + 14, y: middle, opens: '#desk' },
        'the end of the bar': { x: bar.right - 3, y: middle, opens: '#desk' },
      };
    });
    const opened = () => page.evaluate(() => ['#toc-panel.open', '#desk'].filter((place) => document.querySelector(place)));
    for (const [spot, { x, y, opens }] of Object.entries(spots)) {
      const where = `${size.width} px, ${spot}`;
      await page.click(x, y);
      await page.waitFor((place) => document.querySelector(place), { message: `${opens} opened (${where})` }, opens);
      assert.deepEqual(await opened(), [opens], `nothing else opened (${where})`);
      // Contents covers the bar on a phone and closes with its own button there.
      if (opens !== '#desk' && size.mobile) await page.clickButton('Close contents', { within: '#toc-panel .frame-last' });
      else await page.click(x, y);
      await page.waitFor((place) => document.querySelector(place) === null, { message: `${opens} closed (${where})` }, opens);
      await page.settled({ atLeast: 300 });
    }
    await page.close();
  }
}

export async function moreBooksOnTheShelfGoesToTheStartPage(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
  assert.ok(await page.evaluate(() => document.querySelector('.start-current') !== null), 'the book is kept, to continue');
}

/**
 * Story Q12: a reader who read with the old screen sees one card, once, over the bottom of the page; the text does
 * not move under it, and it goes for good with Back to the book.
 */
export async function whatChangedShowsOnceToAReaderFromBefore(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  // A new reader: no card.
  assert.equal(await page.evaluate(() => document.querySelector('.what-changed')), null, 'no card for a new reader');
  // As a reader from before this version: a place stored, and never told.
  await page.waitForBookKept();
  await page.evaluate(() => localStorage.removeItem('hilight-told-quieter-screen'));
  await page.reload();
  await page.waitForBook();
  const card = await page.waitFor(
    () => {
      const el = document.querySelector('.what-changed');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { bottom: r.bottom, rows: el.querySelectorAll('.what-changed-row').length, title: el.querySelector('h2').textContent, slip: document.querySelector('.slip-tip') !== null };
    },
    { message: 'the card' },
  );
  assert.equal(card.title, 'What’s new');
  assert.equal(card.rows, 3);
  assert.ok(Math.abs(card.bottom - (await page.evaluate(() => innerHeight))) < 1, 'over the bottom of the page');
  assert.equal(card.slip, false, 'no tip beside it');
  const first = await page.evaluate(() => window.__e2e.words().indexOf(window.__e2e.firstVisible()));
  // A press within moments of the card coming up is taken as meant for something else (unasked.ts): a reader reads it first.
  await page.settled({ atLeast: 600 });
  await page.clickButton('Close', { within: '.what-changed' });
  await page.waitFor(() => document.querySelector('.what-changed') === null, { message: 'the card gone' });
  assert.equal(await page.evaluate(() => window.__e2e.words().indexOf(window.__e2e.firstVisible())), first, 'the text did not move');
  await page.reload();
  await page.waitForBook();
  await page.settled({ atLeast: 500 });
  assert.equal(await page.evaluate(() => document.querySelector('.what-changed')), null, 'never again');
}

/** RT8: with one book, the shelf offers the language's starter book; once opened, the covers keep their places. */
export async function theShelfOffersTheStarterAndKeepsItsOrder(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const tiles = () => page.evaluate(() => [...document.querySelectorAll('#shelf .shelf-tile')].map((t) => (t.getAttribute('title') ?? t.textContent).trim()));
  const openShelf = async () => {
    await page.clickButton('', { within: '.running-head', partial: true });
    await page.waitFor(() => document.querySelector('#shelf:not([hidden]) .shelf-tile'), { message: 'the shelf' });
  };
  await openShelf();
  const first = await tiles();
  assert.equal(first[0], 'Home', `the way home first (R21 D) (${JSON.stringify(first)})`);
  assert.equal(first[2], 'Cuentos de Global Storybooks', `the starter book beside the one book (${JSON.stringify(first)})`);
  await page.clickButton('Cuentos de Global Storybooks', { within: '#shelf', partial: true });
  await page.waitFor(() => /Cuentos de Global Storybooks/.test(document.querySelector('#book-title')?.textContent ?? '') && !window.__e2e.busy(), { message: 'the starter book open', timeout: 20_000 });
  await openShelf();
  const after = await tiles();
  assert.equal(after[1], first[1], `the first book keeps its place (${JSON.stringify(after)})`);
  assert.ok(after[2]?.startsWith('Cuentos de Global Storybooks') && after.length === 4, `the starter is second, where its tile was (${JSON.stringify(after)})`);
  await page.close();
}

/** RT10: with a tip or a toast over the last lines, a page turn goes that much less, so those lines come first. */
export async function aPageTurnKeepsTheLinesUnderTheSlip(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  // Measured on a settled page with no message line of the app's own: under load the book was still being marked, or
  // its "Opened at …" line came up between the two turns, and one turn went shorter for a reason of its own.
  const quiet = async () => {
    await page.waitFor(() => !window.__e2e.busy(), { timeout: 15_000, message: 'the book settled' });
    await page.settled({ atLeast: 300 });
    await page.evaluate(() => {
      for (const close of document.querySelectorAll('.toast-area .message-line-close')) close.click();
    });
    await page.waitFor(() => !document.querySelector('.toast-area .message-line'), { message: 'no message line' });
  };
  const turn = async () => {
    await quiet();
    const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
    await page.key(' ');
    await page.waitFor((b) => window.__e2e.scroller().scrollTop !== b, { message: 'the page turned' }, before);
    await page.scrollSettled();
    return page.evaluate((b) => window.__e2e.scroller().scrollTop - b, before);
  };
  const plain = await turn();
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
  await page.scrollSettled();
  await page.evaluate(() => {
    const slip = document.createElement('div');
    slip.className = 'slip-tip';
    const area = window.__e2e.scroller().getBoundingClientRect();
    Object.assign(slip.style, { position: 'fixed', left: `${area.left}px`, width: `${area.width}px`, top: `${area.bottom - 60}px`, height: '60px' });
    document.body.append(slip);
  });
  const covered = await turn();
  assert.ok(Math.abs(plain - covered - 60) <= 2, `the turn goes 60 px less with the slip (${plain} then ${covered})`);
  await page.close();
}

/**
 * The What's new card comes up on its own, so never under a hand in use (unasked.ts). On a laptop, a word closed with
 * Escape brought the card up at once over the bottom bar, and the click meant for Menu landed on "Back to the book":
 * the card closed unread and the menu stayed shut (random walks, 21 Dec 2026). Now the menu opens, the card waits
 * until the menu is closed and the hands rest, and a press just as it comes up does not close it.
 */
async function whatsNewNeverTakesAPressMeantForMenu(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitForBookKept();
  await page.evaluate(() => localStorage.removeItem('hilight-told-quieter-screen'));
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => document.querySelector('.what-changed'), { message: 'the card' });
  // The card waits while a word is open.
  const casa = await page.wordRect('casa', 0, { scroll: true });
  // A finger's tap opens the word; on a laptop, a right-click does.
  if (page.mobile) await page.click(casa.x, casa.y);
  else await page.rightClick(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup() !== null && document.querySelector('.what-changed') === null, { message: 'a word open, the card waiting' });
  // Escape, and straight on to Menu, where the card lies when it is up.
  const menu = await page.buttonCenter('Menu', { within: '#footline' });
  await page.key('Escape');
  // A hand on its way to Menu, a moment after Escape.
  await page.settled({ atLeast: 250 });
  await page.click(menu.x, menu.y, { quick: true });
  await page.waitFor(() => document.querySelector('#desk'), { timeout: 3000, message: 'the menu opened' });
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-told-quieter-screen')), null, 'the card was not closed unread');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#desk'), { message: 'the menu closed' });
  // Once the hands rest, the card comes up; a click on its button within moments of that is not taken.
  const back = await page.waitFor(
    () => {
      const b = document.querySelector('.what-changed .frame-close');
      return b && window.__e2e.rect(b);
    },
    { timeout: 5000, message: 'the card back once the hands rest' },
  );
  await page.click(back.x, back.y, { quick: true });
  await page.settled({ atLeast: 100 });
  assert.ok(await page.evaluate(() => document.querySelector('.what-changed') !== null), 'a click at once was meant for something else');
  await page.settled({ atLeast: 600 });
  await page.clickButton('Close', { within: '.what-changed' });
  await page.waitFor(() => document.querySelector('.what-changed') === null, { message: 'a later click closes it' });
}

export async function laptopWhatsNewNeverTakesAPressMeantForMenu(ctx) {
  await whatsNewNeverTakesAPressMeantForMenu(ctx, { width: 1280, height: 800 });
}

export async function phoneWhatsNewNeverTakesAPressMeantForMenu(ctx) {
  await whatsNewNeverTakesAPressMeantForMenu(ctx, { width: 390, height: 844 });
}
