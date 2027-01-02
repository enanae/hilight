/**
 * With motion on, as most phones have it. Every other test starts with reduced motion (lib/page.mjs), so none of them
 * saw a place while it came in: on a phone the Text sheet opened 1 px tall, measured below the screen at the start of
 * its rise. Here every place and sheet of the menu, and the book's details sheet, opens on a phone and on a laptop with
 * motion on: each comes in (something moves on it, the first time too), and once still it is whole on screen, at the
 * place and size it has when opened again with reduced motion. Then what moves while it moves (the one motion rule, motion.css): a place
 * closed while it comes in goes back out from where it is, opened again while it leaves shows once, the book on a
 * laptop moves with the place, a chapter turn leaves the button just pressed under the finger, and Text and Sort's
 * dimmed page go the way they came.
 */
import assert from 'node:assert/strict';

const PHONE = { motion: true };
const LAPTOP = { width: 1280, height: 800, mobile: false, motion: true };

/** The places and sheets, and what each one is when open. */
const PLACES = [
  ['Contents', '#toc-panel.open'],
  ['Vocabulary', '#vocab-panel.open'],
  ['Practice', '.practice-content[open]'],
  ['Reading log', '.diary-content[open]'],
  ['Backups', '.copies-place[open]'],
  ['Text', '#text-sheet.open'],
  ['Settings', '.settings-book[open]'],
  ['Help', '.help-content:not(.diary-content)[open]'],
  ['Sort words', '.sort-column[open]'],
];
const DETAILS = '#book-as-read.open';
const HELP = '.help-content:not(.diary-content)';

export const timeouts = { phoneEveryPlaceComesInWholeAndWhereItRests: 180_000, laptopEveryPlaceComesInWholeAndWhereItRests: 180_000 };

/** Until nothing moves: the motion of a place has ended (Page.settled). */
const settle = (page, ms = 300) => page.settled({ atLeast: ms });

/** The code of the places a test opens: one opened before it is there shows a frame that stands still, by design (Modal.tsx). */
const codeOfPlacesIsHere = () =>
  ['PracticeView', 'VocabPanel', 'SettingsBook'].every((part) => performance.getEntriesByType('resource').some(({ name, responseEnd }) => name.includes(`/${part}-`) && responseEnd > 0));

/** A book whose first page says what was assumed about it, with Change for its details sheet (opening.e2e.mjs). */
async function openBook(ctx, size, book = ctx.books.messy) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  await page.waitFor(codeOfPlacesIsHere, { timeout: 20_000, message: 'the code of the places' });
  await settle(page, 600);
  return page;
}

/** Whether something moves on `selector` (a transition or an animation, its own or the stylesheet's). */
const moves = (selector) => document.querySelector(selector)?.getAnimations({ subtree: true }).some((a) => a.playState === 'running') ?? false;

/** Its box once still, and whether all of it is on screen and is what is drawn at its middle. */
const restingBox = (selector) => {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const box = [r.left, r.top, r.width, r.height].map(Math.round);
  const whole = r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
  return { box, whole, drawn: hit !== null && el.contains(hit) };
};

/** Open the place `name` with `selector`, or the details sheet: returns whether it moved, and its box once still. */
async function openAndMeasure(page, name, selector, { motion = true } = {}) {
  if (name === 'Book details') await openDetails(page);
  else await page.openPlace(name);
  const moved = motion && (await page.waitFor(moves, { timeout: 3000, interval: 10 }, selector).catch(() => false));
  await page.waitFor((s) => document.querySelector(s), { message: `${name} open`, timeout: 15_000 }, selector);
  await settle(page);
  return { moved, ...(await page.evaluate(restingBox, selector)) };
}

/** The details sheet, from Change on the line that says what was assumed. */
async function openDetails(page) {
  const change = await page.evaluate(() =>
    window.__e2e.rect(window.__e2e.root().querySelector('.hl-chapter-start-row')?.shadowRoot?.querySelector('.hl-assumed-change')),
  );
  await page.click(change.x, change.y);
}

/** Close the place open as `selector` with Escape, a step at a time, and wait until it has gone. */
async function close(page, selector) {
  for (let i = 0; i < 3 && (await page.evaluate((s) => document.querySelector(s) !== null, selector)); i++) {
    await page.key('Escape');
    await settle(page, 100);
  }
  assert.equal(await page.evaluate((s) => document.querySelector(s), selector), null, `${selector} closed`);
}

/** Every place and sheet with motion on, then with reduced motion: whole, drawn, and in the same place. */
async function everyPlace(ctx, size) {
  const phone = size.mobile !== false;
  // Before the page with motion, which then is the tab in front: a tab behind draws no frames.
  const details = phone ? await detailsWithReducedMotion(ctx, size) : null;
  const page = await openBook(ctx, size);
  // The details sheet first: its Change is on the book's first page, where the book opens.
  const places = [...(phone ? [['Book details', DETAILS]] : []), ...PLACES];
  for (const [name, selector] of places) {
    const seen = await openAndMeasure(page, name, selector);
    await close(page, selector);
    const still = name === 'Book details' ? details : await withReducedMotion(page, name, selector);
    assert.ok(seen.moved, `${name} comes in with motion on (the first time too)`);
    assert.ok(seen.whole && seen.drawn, `${name} is whole on screen and drawn once still: ${JSON.stringify(seen)}`);
    for (let i = 0; i < 4; i++) {
      assert.ok(Math.abs(seen.box[i] - still.box[i]) <= 1, `${name} rests where it does with reduced motion: ${seen.box} against ${still.box}`);
    }
  }
}

/** The place opened and closed again with reduced motion, then motion on again: its box once open. */
async function withReducedMotion(page, name, selector) {
  await page.setReducedMotion(true);
  const still = await openAndMeasure(page, name, selector, { motion: false });
  await close(page, selector);
  await page.setReducedMotion(false);
  return still;
}

/** The details sheet on a book of its own with reduced motion: once the sheet has closed, the line with its Change goes. */
async function detailsWithReducedMotion(ctx, size) {
  const page = await openBook(ctx, { ...size, motion: false });
  const still = await openAndMeasure(page, 'Book details', DETAILS, { motion: false });
  await page.close();
  return still;
}

export async function phoneEveryPlaceComesInWholeAndWhereItRests(ctx) {
  await everyPlace(ctx, PHONE);
}

export async function laptopEveryPlaceComesInWholeAndWhereItRests(ctx) {
  await everyPlace(ctx, LAPTOP);
}

/**
 * Record `read()` (a function's source, run in the page) every frame while `action` runs and for `ms` after it; the
 * frames come back in order.
 */
async function everyFrame(page, read, action, ms = 600) {
  await page.evaluate((source) => {
    const frames = [];
    const read = (0, eval)(`(${source})`);
    window.__frames = frames;
    const tick = () => {
      if (window.__frames !== frames) return;
      frames.push(read());
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, read.toString());
  await action();
  await new Promise((done) => setTimeout(done, ms));
  return page.evaluate(() => {
    const frames = window.__frames;
    window.__frames = null;
    return frames;
  });
}

/** Each frame: where the title of the place `selector` stands and its paper, wherever it is open or going; and the book's card. */
const cardFrames = (selector) => `() => {
  const place = document.querySelector('${selector}.leaving') ?? document.querySelector('${selector}');
  const top = (el) => (el && el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible' ? Math.round(el.getBoundingClientRect().top) : null);
  const band = place?.querySelector('.card-band') ?? place;
  return {
    title: top(band?.querySelector('.frame-title')),
    paper: top(place?.querySelector('.card-edge')),
    book: top(document.querySelector('.reader-content-area')),
  };
}`;

/**
 * Safari scrolls to the button that has focus a moment after a place opens (seen on the iPhone simulator, 27 Dec 2026):
 * Practice was scrolled up by most of the screen while its card was still below, title and all. Chrome does not, so
 * the test does it for Safari in the first frame of the move.
 */
export async function phoneAPageIsNotScrolledWhileItsCardComes(ctx) {
  const page = await openBook(ctx, PHONE, ctx.books.spanish);
  for (const [name, selector] of [['Practice', '.practice-content'], ['Settings', '.settings-book']]) {
    await page.evaluate((place) => {
      window.__scrolledTo = false;
      const tick = () => {
        const moving = document.querySelector(`${place}.card-moving`);
        if (!moving) return requestAnimationFrame(tick);
        [...moving.querySelectorAll('button')].at(-1).scrollIntoView();
        window.__scrolledTo = true;
      };
      requestAnimationFrame(tick);
    }, selector);
    const frames = (await everyFrame(page, cardFrames(selector), () => page.openPlace(name))).filter((f) => f.paper !== null);
    assert.ok(await page.evaluate(() => window.__scrolledTo), `${name}: the button was scrolled to while the card moved`);
    assert.equal(new Set(frames.map((f) => f.title)).size, 1, `${name}: its title stays on the table: ${JSON.stringify(frames)}`);
    await page.key('Escape');
    await settle(page);
  }
}

/** Nothing drawn for a move is left once it is over. */
const leftOver = () => [...document.querySelectorAll('.card-moving, .card-edge, .card-band, .leaving, [data-book-card]')].map((el) => el.className);

/**
 * Cards move, the table does not (Ane, 27 Dec 2026): a whole page on a phone took its band of table up over the book
 * with it. Its title stays where it stands in every frame, its paper slides, and the book's card makes room under it.
 */
export async function phoneOnlyTheCardOfAPageMoves(ctx) {
  const page = await openBook(ctx, PHONE, ctx.books.spanish);
  for (const [name, selector] of [['Practice', '.practice-content'], ['Vocabulary', '#vocab-panel'], ['Settings', '.settings-book']]) {
    const bookAtRest = await page.evaluate(() => Math.round(document.querySelector('.reader-content-area').getBoundingClientRect().top));
    for (const [way, act] of [['opening', () => page.openPlace(name)], ['closing', () => page.key('Escape')]]) {
      const frames = (await everyFrame(page, cardFrames(selector), act)).filter((f) => f.paper !== null);
      assert.ok(frames.length >= 4, `${name}, ${way}: its card is seen moving: ${JSON.stringify(frames)}`);
      assert.equal(new Set(frames.map((f) => f.title)).size, 1, `${name}, ${way}: its title stays on the table: ${JSON.stringify(frames)}`);
      const papers = frames.map((f) => f.paper);
      assert.ok(Math.max(...papers) - Math.min(...papers) > 200, `${name}, ${way}: its paper slides: ${papers}`);
      assert.ok(frames.some((f) => f.book > bookAtRest), `${name}, ${way}: the book's card makes room: ${JSON.stringify(frames)}`);
      await settle(page);
      assert.deepEqual(await page.evaluate(leftOver), [], `${name}, ${way}: nothing of the move is left`);
      assert.equal(await page.evaluate(() => Math.round(document.querySelector('.reader-content-area').getBoundingClientRect().top)), bookAtRest, `${name}, ${way}: the book's card is back`);
    }
  }
}

/** A message that stays, as a page comes and goes over the book: clear of the page's last row, then back where it was. */
export async function phoneAMessageKeepsClearOfAPageThatComesAndGoes(ctx) {
  const page = await openBook(ctx, PHONE, ctx.books.spanish);
  // A full device: the message that a word is not saved stays on screen.
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('No room', 'QuotaExceededError');
    };
  });
  const word = await page.evaluate(() => window.__e2e.words().find((s) => window.__e2e.inView(s) && s.dataset.level === '0' && s.textContent.length > 3).textContent);
  await page.markWord(word);
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.slip-area .unsaved-line'), { message: 'the message that the word is not saved' });
  await settle(page);
  const edge = (selector, side) => page.evaluate((s, e) => Math.round(document.querySelector(s).getBoundingClientRect()[e]), selector, side);
  const atRest = await edge('.slip-area .unsaved-line', 'bottom');
  // By its key: the message lies over that row of the menu.
  await page.key('v');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-bottom'), { message: 'Vocabulary open' });
  await settle(page);
  const lastRow = await edge('#vocab-panel .vt-bottom', 'top');
  const foot = await edge('.slip-area .unsaved-line', 'bottom');
  assert.ok(foot <= lastRow, `the message (foot ${foot}) is above Vocabulary's last rows (${lastRow})`);
  await close(page, '#vocab-panel.open');
  await settle(page);
  assert.equal(await edge('.slip-area .unsaved-line', 'bottom'), atRest, 'the message is back where it was');
  await page.close();
}

/** A finger that swipes a page down takes its card, not the table: let go early, the card goes back; pulled on, it closes. */
export async function phoneASwipeDownTakesTheCardAlone(ctx) {
  const page = await openBook(ctx, PHONE, ctx.books.spanish);
  await page.openPlace('Settings');
  await settle(page);
  const title = await page.evaluate(() => window.__e2e.rect(document.querySelector('.settings-book .frame-title')));
  const tops = () => {
    const place = document.querySelector('.settings-book[open]:not(.leaving)');
    return place && ['.frame-title', '.frame-body'].map((part) => Math.round(place.querySelector(part).getBoundingClientRect().top));
  };
  const rest = await page.evaluate(tops);
  const pull = async (px) => {
    await page.touch('touchStart', [{ x: title.x, y: title.y }]);
    for (let moved = 20; moved <= px; moved += 20) await page.touch('touchMove', [{ x: title.x, y: title.y + moved }]);
    await new Promise((done) => setTimeout(done, 150));
  };
  await pull(60);
  assert.deepEqual(await page.evaluate(tops), [rest[0], rest[1] + 60], 'the paper follows the finger, the title stays');
  await page.touch('touchEnd', []);
  await settle(page);
  assert.deepEqual(await page.evaluate(tops), rest, 'let go early, it goes back');
  await pull(200);
  await page.touch('touchEnd', []);
  await page.waitFor(() => !document.querySelector('.settings-book'), { message: 'Settings closed' });
  await settle(page, 700);
  assert.deepEqual(await page.evaluate(leftOver), [], 'nothing of the move is left');
  await page.close();
}

/** Going Home draws the book's card back off the start page, and a book opened slides up over it: the start page is there under it. */
async function homeAndBack(ctx, size) {
  const page = await openBook(ctx, size, ctx.books.spanish);
  const frame = () => {
    const start = document.querySelector('#upload-area');
    const book = document.querySelector('.reader-area.open .reader-content-area');
    const box = start.getBoundingClientRect();
    const top = book ? Math.round(book.getBoundingClientRect().top) : null;
    const written = window.__e2e.words().length > 0 && !document.querySelector('.hl-loading-overlay.visible');
    return { book: top, start: box.height > 0 ? Math.round(box.top) : null, empty: top !== null && top < innerHeight && !written };
  };
  const ways = [
    ['going Home', async () => (await page.openDesk(), await settle(page), await page.clickButton('Home', { within: '#desk' }))],
    ['opening the book', () => page.clickButton('Continue reading')],
  ];
  for (const [way, act] of ways) {
    const frames = await everyFrame(page, frame, act, 900);
    const moving = frames.filter((f) => f.book !== null && f.start !== null);
    const books = moving.map((f) => f.book);
    assert.ok(moving.length >= 4, `${way}: both are seen: ${JSON.stringify(frames)}`);
    assert.ok(Math.max(...books) - Math.min(...books) > 200, `${way}: the book's card slides: ${books}`);
    assert.equal(new Set(frames.filter((f) => f.start !== null).map((f) => f.start)).size, 1, `${way}: the start page stays where it is`);
    assert.deepEqual(moving.filter((f) => f.empty), [], `${way}: the card in sight has its text, and is never an empty page`);
    await settle(page);
    assert.deepEqual(await page.evaluate(leftOver), [], `${way}: nothing of the move is left`);
  }
  assert.ok((await page.evaluate(() => window.__e2e.words().length)) > 0, 'the book is back with its words');
  await page.close();
}

export async function phoneTheBooksCardSlidesOverTheStartPage(ctx) {
  await homeAndBack(ctx, PHONE);
}

export async function laptopTheBooksCardSlidesOverTheStartPage(ctx) {
  await homeAndBack(ctx, LAPTOP);
}

/**
 * A tap made while the book's card slides opens no word: the one there as the finger lifts is not the one it came down
 * on, nor the one the reader aimed at (28 Dec 2026: "el" for "vivía"). Tapped at rest, a word opens.
 */
export async function phoneATapOnTheSlidingBookOpensNoWord(ctx) {
  const page = await openBook(ctx, PHONE, ctx.books.spanish);
  await page.openDesk();
  await settle(page);
  await page.clickButton('Home', { within: '#desk' });
  await settle(page);
  // Slow enough to press in the middle of.
  await page.evaluate(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...given) {
      const move = animate.apply(this, given);
      move.playbackRate = 0.05;
      return move;
    };
  });
  await page.clickButton('Continue reading');
  /** The middle of the first word of the sliding card that is on screen, or null. */
  const wordNow = () => {
    if (!document.querySelector('[data-book-card]')) return null;
    const box = window.__e2e.words().map((word) => word.getBoundingClientRect()).find((r) => r.top > 150 && r.bottom < innerHeight - 150);
    return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
  };
  const opened = () => page.evaluate(() => window.__e2e.popupLabel());
  await page.waitFor(wordNow, { message: 'a word on the sliding card' });
  await page.touch('touchStart', [await page.evaluate(wordNow)]);
  await page.touch('touchEnd', []);
  assert.ok(await page.evaluate(() => document.querySelector('[data-book-card]') !== null), 'the whole tap came while the card slid');
  await page.touch('touchStart', [await page.evaluate(wordNow)]);
  await page.evaluate(() => document.getAnimations().forEach((move) => move.finish()));
  await page.waitFor(() => !document.querySelector('[data-book-card]'), { message: 'the card at rest' });
  await page.touch('touchEnd', []);
  await settle(page);
  assert.equal(await opened(), null, 'no word was opened');
  const word = await page.wordRect('vivía', 0, { scroll: true });
  await page.touch('touchStart', [{ x: word.x, y: word.y }]);
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of vivía', { message: 'the word tapped at rest' });
  await page.close();
}

/** Help's card and its copy on the way out, by the left and top edges of its paper, each frame: on a phone the page itself stays. */
const helpFrames = () => {
  const at = (el) => {
    const r = el?.querySelector('.frame-body').getBoundingClientRect();
    return r ? [Math.round(r.left), Math.round(r.top)] : null;
  };
  return { open: at(document.querySelector('.help-content:not(.diary-content):not(.leaving)[open]')), leaving: [...document.querySelectorAll('.help-content.leaving')].map(at) };
};

/** Help, closed while it comes in and opened again while it leaves. */
async function helpInterrupted(ctx, size, axis) {
  const page = await openBook(ctx, size, ctx.books.spanish);
  const focusBook = () => page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));
  await focusBook();
  const closing = await everyFrame(page, helpFrames, async () => {
    await page.key('?');
    await page.waitFor((s) => document.querySelector(s)?.getAnimations({ subtree: true }).some((a) => a.currentTime > 60), { interval: 10 }, `${HELP}[open]`);
    await page.key('Escape');
  });
  await settle(page);
  const lastOpen = closing.filter((f) => f.open).at(-1)?.open;
  const firstCopy = closing.find((f) => f.leaving.length > 0)?.leaving[0];
  assert.ok(firstCopy, `Help closed while it came in goes back out, not at once: ${JSON.stringify(closing)}`);
  assert.ok(Math.abs(firstCopy[axis] - lastOpen[axis]) <= 30, `it goes back out from where it had got to (${lastOpen}), not from its place: ${firstCopy}`);

  await focusBook();
  await page.key('?');
  await settle(page);
  const reopening = await everyFrame(page, helpFrames, async () => {
    await page.key('Escape');
    await page.waitFor(() => document.querySelector('.help-content.leaving')?.getAnimations({ subtree: true })[0]?.currentTime > 60, { interval: 10 });
    await focusBook();
    await page.key('?');
  });
  await settle(page);
  const twice = reopening.filter((f) => f.open && f.leaving.length > 0);
  assert.deepEqual(twice, [], 'Help opened again while it leaves shows once, not a copy going and one coming');
  assert.ok(reopening.at(-1).open, 'and it is open');
}

export async function phoneHelpClosedWhileComingInGoesBackFromWhereItIs(ctx) {
  await helpInterrupted(ctx, PHONE, 1);
}

export async function laptopHelpClosedWhileComingInGoesBackFromWhereItIs(ctx) {
  await helpInterrupted(ctx, LAPTOP, 0);
}

/** Vocabulary stays in the page once closed, so no copy of it leaves: its own card turns round (29 Dec: it was gone in one frame). */
export async function phoneVocabularyClosedWhileComingInGoesBackFromWhereItIs(ctx) {
  const page = await openBook(ctx, PHONE, ctx.books.spanish);
  await page.evaluate(() => document.querySelector('.epub-scroller').focus({ preventScroll: true }));
  const cardTop = () => {
    const panel = document.querySelector('#vocab-panel.card-moving');
    return panel ? { open: panel.classList.contains('open'), top: Math.round(panel.getBoundingClientRect().top) } : null;
  };
  const frames = await everyFrame(page, cardTop, async () => {
    await page.key('v');
    await page.waitFor(() => document.querySelector('#vocab-panel.open')?.getAnimations().some((move) => move.currentTime > 60), { interval: 10 });
    await page.key('Escape');
  });
  await settle(page);
  const lastOpen = frames.filter((f) => f?.open).at(-1);
  const leaving = frames.filter((f) => f && !f.open);
  assert.ok(lastOpen && leaving.length > 0, `Vocabulary closed while it came in goes back out, not at once: ${JSON.stringify(frames)}`);
  assert.ok(leaving[0].top <= lastOpen.top + 30, `it goes back out from where it had got to (${lastOpen.top}): ${leaving[0].top}`);
  await page.close();
}

/** On a laptop the book moves aside, and back, in the same frames as Settings comes in and goes, with its curve. */
export async function laptopTheBookMovesWithThePlace(ctx) {
  const page = await openBook(ctx, LAPTOP, ctx.books.spanish);
  const frame = () => {
    const place = document.querySelector('.settings-book');
    const host = document.querySelector('.book-host');
    return { place: place ? Math.round(place.getBoundingClientRect().left) : null, book: Math.round(host.getBoundingClientRect().left) };
  };
  /** The frame each starts moving in, and how far through its way each is at every frame. */
  const ways = (frames) => {
    const placed = frames.filter((f) => f.place !== null);
    const share = (key) => {
      const [from, to] = [placed[0][key], placed.at(-1)[key]];
      return placed.map((f) => (to === from ? 1 : (f[key] - from) / (to - from)));
    };
    const start = (shares) => shares.findIndex((s) => s > 0.001);
    const [place, book] = [share('place'), share('book')];
    return { place, book, starts: [start(place), start(book)] };
  };

  const opening = ways(await everyFrame(page, frame, () => page.openPlace('Settings')));
  await settle(page);
  const closing = ways(await everyFrame(page, frame, () => page.key('Escape')));
  for (const [what, way] of [['opening', opening], ['closing', closing]]) {
    assert.ok(way.starts[0] >= 0 && way.starts[1] >= 0, `${what}: both move: ${JSON.stringify(way)}`);
    assert.ok(Math.abs(way.starts[0] - way.starts[1]) <= 1, `${what}: the book starts moving with the place: frames ${way.starts}`);
    const apart = Math.max(...way.place.map((s, i) => Math.abs(s - way.book[i])));
    assert.ok(apart <= 0.2, `${what}: the book keeps up with the place, with the same time and curve (at most ${apart.toFixed(2)} of the way apart)`);
  }
}

/**
 * A chapter turned from the button above the text: its title arrives (motion round 3 done wide: the film title card)
 * while the text itself stays still, and the button stays under the finger.
 */
export async function phoneChapterTurnLeavesThePressedButtonInPlace(ctx) {
  const page = await openBook(ctx, PHONE, ctx.books.spanish);
  const next = await page.waitFor(() => {
    const el = window.__e2e.root()?.querySelector('.hl-start-next:not([hidden])');
    return el ? window.__e2e.rect(el) : null;
  }, { message: 'Next chapter above the text' });
  const frames = await everyFrame(
    page,
    () => {
      const root = window.__e2e.root();
      const button = root.querySelector('.hl-start-next:not([hidden])');
      const r = button?.getBoundingClientRect();
      const content = root.querySelector('.book-content');
      const title = [...content.querySelectorAll('h1, h2, h3, h4')].some((el) => el.getAnimations().length > 0);
      // A scroll-driven animation follows the reader's own scroll and moves nothing by itself: the soft edges of the
      // scroller's mask (edge-fade.css, 10 Dec) run on one all the time.
      const textMoves = [content, window.__e2e.scroller()].some((el) => el.getAnimations().some((a) => !(a.timeline instanceof ScrollTimeline)));
      return { at: r ? [Math.round(r.left), Math.round(r.top)] : null, title, textMoves };
    },
    () => page.click(next.x, next.y),
  );
  const places = new Set(frames.filter((f) => f.at).map((f) => f.at.join(',')));
  assert.deepEqual([...places], [`${Math.round(next.left)},${Math.round(next.top)}`], 'Next chapter stays where it was pressed on every frame');
  assert.ok(frames.some((f) => f.title), 'the next chapter\'s title arrives');
  assert.ok(!frames.some((f) => f.textMoves), 'the text itself does not move');
}

/**
 * Motion round 2, study 1B: the phone's word panel, closed with its Close button, sinks away down the screen as the
 * Menu's places do; the book is there at once under it, and nothing can be pressed on the panel on its way out.
 */
export async function phoneWordPanelSinksAwayWhenClosed(ctx) {
  const page = await openBook(ctx, PHONE, ctx.books.spanish);
  const word = await page.wordRect('casa');
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.classList.contains('hl-popup-sheet'), { message: 'the word panel on a phone' });
  await settle(page);
  await page.clickButton('Close', { within: '.hl-popup' });
  const leaving = await page.evaluate(() => {
    const copy = document.querySelector('.hl-popup.leaving');
    return copy && { hidden: copy.getAttribute('aria-hidden'), inert: copy.inert, live: window.__e2e.popup() !== null };
  });
  assert.deepEqual(leaving, { hidden: 'true', inert: true, live: false }, 'a copy that nothing can press sinks away; the panel itself is gone');
  await page.waitFor(() => document.querySelector('.hl-popup.leaving') === null, { message: 'the copy is gone once it has left' });
  await page.close();
}

/**
 * Text goes back the way it came (motion.css 1 and 2): on a phone the sheet goes back down, on a laptop the card sinks
 * a little as it fades. It vanished in one frame before (edge paths, motion 10): closing only dropped its class.
 * With reduced motion it is gone at once.
 */
async function textLeavesTheWayItCame(ctx, size) {
  const page = await openBook(ctx, size, ctx.books.spanish);
  const frame = () => {
    const copy = document.querySelector('.text-sheet.leaving');
    const r = copy?.getBoundingClientRect();
    return { open: document.querySelector('#text-sheet') !== null, copy: r ? { top: Math.round(r.top), opacity: Number(getComputedStyle(copy).opacity) } : null };
  };
  await page.openPlace('Text');
  await settle(page);
  const rest = await page.evaluate(() => Math.round(document.querySelector('#text-sheet').getBoundingClientRect().top));
  const frames = await everyFrame(page, frame, () => page.key('Escape'));
  const copies = frames.filter((f) => f.copy).map((f) => f.copy);
  assert.ok(copies.length >= 3, `Text is seen leaving, not gone at once: ${JSON.stringify(frames)}`);
  assert.ok(frames.every((f) => !(f.open && f.copy)), 'only one of it shows at a time');
  const last = copies.at(-1);
  if (size.mobile === false) {
    assert.ok(last.top > rest && last.top <= rest + 16, `the card sinks a little (from ${rest} to ${last.top})`);
    assert.ok(last.opacity < 0.5, `and fades (${last.opacity})`);
  } else {
    assert.ok(last.top > rest + 100, `the sheet goes back down (from ${rest} to ${last.top})`);
  }
  await settle(page);
  assert.equal(await page.evaluate(() => document.querySelector('.text-sheet.leaving')), null, 'and once gone, nothing of it is left');

  await page.setReducedMotion(true);
  await page.openPlace('Text');
  await settle(page);
  const still = await everyFrame(page, frame, () => page.key('Escape'), 300);
  assert.deepEqual(still.filter((f) => f.copy), [], 'with reduced motion it is gone at once');
  await page.close();
}

export async function phoneTextGoesBackDown(ctx) {
  await textLeavesTheWayItCame(ctx, PHONE);
}

export async function laptopTextCardSinksAndFades(ctx) {
  await textLeavesTheWayItCame(ctx, LAPTOP);
}

/**
 * Sort's dimmed page goes as it came: it fades in as the sheet rises, and fades out as the sheet goes back down, over
 * the same frames. It vanished in one frame before (edge paths, motion 10): the sheet's copy on its way out is not a
 * modal dialog, so it had no backdrop.
 */
export async function phoneSortsDimmedPageFadesOutWithIt(ctx) {
  const page = await openBook(ctx, PHONE, ctx.books.spanish);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'), { message: 'the start screen' });
  // Once the sheet has risen: its choices move under the finger until then.
  await settle(page);
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('Sort 5 words');
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: 'the first card' });
  await settle(page);
  const dimmed = await page.evaluate(() => getComputedStyle(document.querySelector('.practice-content[open]'), '::backdrop').backgroundColor);
  const frames = await everyFrame(
    page,
    () => {
      const dim = document.querySelector('.leaving-backdrop');
      const sheet = document.querySelector('.practice-content.leaving');
      return { dim: dim ? Number(getComputedStyle(dim).opacity) : null, colour: dim ? getComputedStyle(dim).backgroundColor : null, sheet: sheet !== null };
    },
    () => page.key('Escape'),
  );
  const leaving = frames.filter((f) => f.dim !== null);
  assert.ok(leaving.length >= 3, `the dimmed page is seen going, not gone at once: ${JSON.stringify(frames)}`);
  assert.equal(leaving[0].colour, dimmed, 'dimmed as it was while Sort was open');
  assert.ok(leaving.some((f) => f.dim > 0.2 && f.dim < 0.8), `it fades: ${leaving.map((f) => f.dim.toFixed(2))}`);
  assert.ok(leaving.every((f) => f.sheet), 'over the frames the sheet goes down');
  await settle(page);
  assert.equal(await page.evaluate(() => document.querySelector('.leaving-backdrop')), null, 'and once gone, nothing of it is left');
  await page.close();
}

/** A word brought back by Undo fades in where it was, and can be answered while it does (motion round 7, 3C). */
export async function phoneSortUndoFadesTheWordInWhereItWas(ctx) {
  const page = await openBook(ctx, PHONE, ctx.books.spanish);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'), { message: 'the start screen' });
  await settle(page);
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('Sort 5 words');
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: 'the first card' });
  await settle(page);
  const answerOne = async () => {
    const word = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
    await page.clickButton('Known', { within: '.sort-band, .sort-beside' });
    await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent !== w, { message: 'the next word' }, word);
    return word;
  };
  // Two words: from the second word on, the word answered before stands above the card.
  await answerOne();
  const first = await answerOne();
  const box = () => {
    const r = document.querySelector('.sort-card:not(.under)').getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.top)];
  };
  const before = await page.evaluate(box);
  const frames = await everyFrame(
    page,
    () => {
      const card = document.querySelector('.sort-card:not(.under)');
      const r = card.getBoundingClientRect();
      return { word: card.querySelector('.sort-word')?.textContent, opacity: Number(getComputedStyle(card.querySelector('.sort-card-text')).opacity), card: Number(getComputedStyle(card).opacity), at: [Math.round(r.left), Math.round(r.top)] };
    },
    () => page.clickButton('Undo', { partial: true }),
  );
  const back = frames.filter((f) => f.word === first);
  assert.ok(back.some((f) => f.opacity > 0.05 && f.opacity < 0.95), `the word fades in: ${back.map((f) => f.opacity.toFixed(2))}`);
  assert.ok(back.every((f) => f.card === 1), `on a card that is there at once: ${back.map((f) => f.card.toFixed(2))}`);
  assert.ok(back.every((f) => f.at[0] === before[0] && f.at[1] === before[1]), `where it was, without moving: ${JSON.stringify(back.map((f) => f.at))}`);
  await page.close();
}
