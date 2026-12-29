/**
 * The book's strip (top-strip.ts, BookLevels.tsx): the whole book's text in its levels, beside ⋯ in the bottom bar. A
 * mark of a common word grows its level's part; Settings turns it off.
 */
import assert from 'node:assert/strict';
import { knowMuchOfTheBook } from './lib/known-book.mjs';
import { pointsAlong } from './lib/points.mjs';

/** The bottom bar's parts and each part's level and width share of the strip. */
const head = (page) =>
  page.evaluate(() => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width };
    };
    const strip = document.querySelector('#footline .book-strip');
    return {
      foot: box(document.querySelector('#footline')),
      name: box(document.querySelector('#book-title')),
      dots: box(document.querySelector('.footline-end')),
      strip: box(strip),
      parts: [...(strip?.querySelectorAll('i') ?? [])].map((i) => ({ level: i.dataset.level, share: parseFloat(i.style.width) / 100 })),
    };
  });

/** The Spanish book of a reader who knows half of it, but none of the words these tests mark. */
async function halfKnownBook(ctx, page) {
  await page.openBook(ctx.books.spanish);
  await knowMuchOfTheBook(page, { except: ['la', 'casa', 'del'] });
  await scanned(page);
}

const scanned = (page) => page.waitFor(() => document.querySelector('.book-strip i') && !window.__e2e.busy(), { timeout: 30_000, message: 'the book counted and the strip drawn' });

export async function topStripShowsTheWholeBookAndGrowsWithAMark(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await halfKnownBook(ctx, page);
  const before = await head(page);
  assert.ok(before.strip.left > before.name.right && before.strip.right < before.dots.left, `the strip between the name and ⋯ (${JSON.stringify(before)})`);
  assert.equal(before.parts[0]?.level, '2', 'Known first');

  // Marking a word that comes up often grows Known's part.
  const word = await page.wordRect('la');
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
  await page.clickButton('Known', { within: '.hl-popup' });
  await page.waitFor((was) => parseFloat(document.querySelector('.book-strip i[data-level="2"]')?.style.width ?? '0') > was * 100 + 0.5, { message: "Known's part grew" }, before.parts[0].share);
  const after = await head(page);
  assert.deepEqual([after.name, after.dots], [before.name, before.dots], 'the name and ⋯ stay where they were');
  const known = after.parts.find((part) => part.level === '2').share;
  const said = await page.evaluate(() => parseInt(document.querySelector('#footline .footline-known').textContent, 10));
  assert.equal(said, Math.round(known * 100), 'the strip and "% known" agree');
}

export async function topStripTurnsOffInSettings(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await halfKnownBook(ctx, page);
  const on = await head(page);
  await page.evaluate(() => localStorage.setItem('hilight-top-strip', 'hide'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#book-title')?.textContent && !window.__e2e.busy(), { timeout: 30_000, message: 'the book again' });
  await page.settled({ atLeast: 2500 });
  const off = await head(page);
  assert.equal(off.strip, null, 'no strip');
  assert.deepEqual([off.foot, off.dots, off.name.left, off.name.top], [on.foot, on.dots, on.name.left, on.name.top], 'the bar, the name and ⋯ where they were');
}

const SIX_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 4, name: 'Almost there', color: 'blue', style: 'highlight' },
  { id: 5, name: 'Tricky', color: 'red', style: 'underline' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/** Give the most frequent unmarked word on screen a level, from its word panel; returns the word. */
async function markOnScreen(page, button) {
  const word = await page.evaluate(() => {
    const n = new Map();
    for (const s of window.__e2e.words()) if (s.dataset.level === '0' && window.__e2e.inView(s)) n.set(s.dataset.word, (n.get(s.dataset.word) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  });
  const rect = await page.evaluate((w) => window.__e2e.rect(window.__e2e.words().find((s) => s.dataset.word === w && window.__e2e.inView(s))), word);
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
  await page.clickButton(button, { within: '.hl-popup' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  return word;
}

export async function topStripFollowsTheReadersOwnLevels(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate((v) => localStorage.setItem('hilight-levels', v), JSON.stringify(SIX_LEVELS));
  await page.reload();
  await halfKnownBook(ctx, page);
  for (const level of ['Useful nouns', 'Almost there', 'Learning']) await markOnScreen(page, level);
  await page.waitFor(() => ['1', '3', '4'].every((l) => parseFloat(document.querySelector(`.book-strip i[data-level="${l}"]`)?.style.width ?? '0') > 0), { message: 'a part for each level given' });
  const parts = await page.evaluate(() => [...document.querySelectorAll('.book-strip i')].map((i) => ({ level: i.dataset.level, colour: getComputedStyle(i).backgroundColor })));
  // Known first, then back along the reader's own order; each in its own colour; no part for Unknown (the bar's tint).
  const order = parts.map((part) => part.level);
  assert.deepEqual(order.filter((level) => ['2', '4', '3', '1'].includes(level)), ['2', '4', '3', '1'], `the reader's order, Known first (${order})`);
  assert.ok(!order.includes('0'), 'Unknown is the tint, not a part');
  const colours = new Set(parts.filter((part) => ['2', '4', '3', '1'].includes(part.level)).map((part) => part.colour));
  assert.equal(colours.size, 4, `each level in its own colour (${JSON.stringify(parts)})`);
}

export async function topStripStaysAndMovesWhenAWordIsIgnored(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await halfKnownBook(ctx, page);
  await markOnScreen(page, 'Known');
  const known = () => page.evaluate(() => parseFloat(document.querySelector('.book-strip i[data-level="2"]')?.style.width ?? 'NaN'));
  await page.waitFor(() => parseFloat(document.querySelector('.book-strip i[data-level="2"]')?.style.width ?? '0') > 0, { message: 'Known has a part' });
  const before = await known();
  // Watch the strip while the book is split again: it never blinks out.
  await page.evaluate(() => {
    window.__stripGone = false;
    const watch = () => {
      if (!document.querySelector('.book-strip')) window.__stripGone = true;
      if (!window.__stripStop) requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  await markOnScreen(page, 'Ignore');
  // An ignored word leaves the count, so what is Known is a larger share of what is left.
  await page.waitFor((was) => parseFloat(document.querySelector('.book-strip i[data-level="2"]')?.style.width ?? '0') > was + 0.01, { timeout: 30_000, message: 'Known grew as the ignored word left the count' }, before);
  const gone = await page.evaluate(() => ((window.__stripStop = true), window.__stripGone));
  assert.equal(gone, false, 'the strip stayed while the book was counted again');
}

/**
 * In the Home Screen app iOS blurs the top of the page, so places with text there start below a 24 px band (--top-blur,
 * base.css). The reading screen has only the house at its top, so it starts at the very top (Ane, 28 Dec 2026).
 */
export async function theHouseStandsAtTheVeryTopAndTextBelowTheBlur(ctx) {
  const page = await ctx.newPage({ width: 390, height: 844 });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => document.documentElement.style.setProperty('--top-blur', '24px'));
  const topOf = (selector) => page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, selector);
  assert.ok((await topOf('.app-header')) >= 24, 'the start page begins below the blur');
  await page.openBook(ctx.books.spanish);
  const house = await page.evaluate(() => document.querySelector('.house-mark').getBoundingClientRect().toJSON());
  assert.ok(house.top >= 0 && house.bottom <= 32, `the house within a head at the very top (${JSON.stringify(house)})`);
  // Ane, 30 Dec 2026: 2 px between the house and the page's edge was too little.
  assert.ok(32 - house.bottom >= 8, `the house stands clear of the page under it (${JSON.stringify(house)})`);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .frame-title')?.getBoundingClientRect().height > 0, { message: 'Vocabulary' });
  // The title's letters: its box begins higher, with the space over them inside it.
  const letters = await page.evaluate(() => {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('#vocab-panel .frame-title'));
    return range.getBoundingClientRect().top;
  });
  assert.ok(letters >= 30, `Vocabulary's title at ${letters} is below the blur`);
}

export async function theStartPageLiesStillUnderABookThatLeavesInTheHomeScreenApp(ctx) {
  const page = await ctx.newPage({ width: 390, height: 844, motion: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => document.documentElement.style.setProperty('--top-blur', '24px'));
  await page.openBook(ctx.books.spanish);
  await page.evaluate(() => {
    window.topsUnderTheBook = [];
    const look = () => {
      if (document.querySelector('.app[data-book-card]')) window.topsUnderTheBook.push(document.querySelector('.upload-area').getBoundingClientRect().top);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.openPlace('Home');
  await page.waitFor(() => window.topsUnderTheBook.length > 0 && !document.querySelector('.app[data-book-card], .reader-area.open'), { message: 'the start page' });
  const { during, after } = await page.evaluate(() => ({ during: window.topsUnderTheBook, after: document.querySelector('.upload-area').getBoundingClientRect().top }));
  // One px more or less: the start page's header is not the same height with every line in it.
  assert.ok(during.every((top) => Math.abs(top - after) <= 1), `the start page at ${after}, under the book at ${[...new Set(during)]}`);
}

/** Draw a finger across the two words starting at the first "la" followed by "casa", as a reader saves a phrase. */
async function selectLaCasa(page) {
  const [a, b] = await page.evaluate(() => {
    const h = window.__e2e;
    const all = h.words();
    const at = all.findIndex((s, i) => s.dataset.word === 'la' && all[i + 1]?.dataset.word === 'casa');
    all[at].scrollIntoView({ block: 'center' });
    return [h.rect(all[at]), h.rect(all[at + 1])];
  });
  await page.dragFinger(pointsAlong(a, b));
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
}

export async function topStripGrowsWhenAPhraseIsMarked(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await halfKnownBook(ctx, page);
  const known = () => page.evaluate(() => parseFloat(document.querySelector('.book-strip i[data-level="2"]')?.style.width ?? '0'));
  const before = await known();
  await selectLaCasa(page);
  await page.clickButton('Known', { within: '.hl-popup .level-band', partial: true });
  // Every "la casa" in the book now counts as Known, though "la" and "casa" alone are still Unknown.
  await page.waitFor((was) => parseFloat(document.querySelector('.book-strip i[data-level="2"]')?.style.width ?? '0') > was + 0.3, { timeout: 15_000, message: "Known's part grew with the phrase" }, before);
  // The figures count words: "% known" is unchanged by a phrase.
  const levels = await page.evaluate(() => window.__e2e.levelsOf('casa'));
  assert.ok(levels.every((level) => level === '0'), `the words keep their own level (${levels})`);
}

const levelsShown = (page) => page.evaluate(() => getComputedStyle(document.querySelector('.book-levels')).visibility === 'visible');
const levelsAre = (page, visibility, message) => page.waitFor((v) => getComputedStyle(document.querySelector('.book-levels')).visibility === v, { message }, visibility);
const levelsButton = (page) => page.evaluate(() => window.__e2e.rect(document.querySelector('.footline-levels-face')));

/** A press on the bar shows every level by its name, and the same press again, Escape or a press on the page closes them. */
export async function phoneAPressOnTheBarNamesTheLevels(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await halfKnownBook(ctx, page);
  const at = await levelsButton(page);
  assert.equal(await levelsShown(page), false, 'closed at first');
  await page.click(at.x, at.y);
  await levelsAre(page, 'visible', 'the levels by name');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.book-levels .level-rows > li')].map((li) => [li.dataset.level, parseInt(li.querySelector('b').textContent, 10)]));
  assert.deepEqual(rows.map(([level]) => level), ['2', '1', '0'], 'Known, Learning, Unknown');
  assert.equal(rows.reduce((sum, [, percent]) => sum + percent, 0), 100, `they add up to 100 (${JSON.stringify(rows)})`);
  assert.equal(rows[0][1], await page.evaluate(() => parseInt(document.querySelector('#footline .footline-known').textContent, 10)), 'the button says the same of Known');
  await page.settled({ atLeast: 700 });
  await page.click(at.x, at.y);
  await levelsAre(page, 'hidden', 'closed by the same press');
  await page.settled({ atLeast: 700 });
  await page.click(at.x, at.y);
  await levelsAre(page, 'visible', 'open again');
  await page.key('Escape');
  await levelsAre(page, 'hidden', 'closed by Escape');
}

/** On a laptop a pointer that rests on the bar shows them too (Ane, 15 Dec); a press keeps them, and another closes them. */
export async function laptopAPointerOnTheBarNamesTheLevels(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.goto(ctx.appUrl);
  await halfKnownBook(ctx, page);
  const at = await levelsButton(page);
  await page.click(at.x, at.y);
  assert.equal(await levelsShown(page), true, 'a press shows them at once');
  await page.mouse('mouseMoved', at.x, at.y - 400);
  assert.equal(await levelsShown(page), true, 'they stay when the pointer leaves');
  await page.click(at.x, at.y);
  await levelsAre(page, 'hidden', 'closed, though the pointer still rests there');
}

/** At the start of a book little of it is known, and the bar does not say so while the reader reads. */
export async function phoneTheBarWaitsUntilMuchOfTheBookIsKnown(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 3000 });
  assert.equal((await head(page)).strip, null, 'no bar at the start');
  await knowMuchOfTheBook(page);
  await scanned(page);
}

/** Under the open book in the shelf is the same figure as in the bottom bar. */
export async function phoneTheShelfSaysHowMuchOfABookIsKnown(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await halfKnownBook(ctx, page);
  await page.evaluate(() => document.querySelector('#btn-shelf').click());
  await page.waitFor(() => document.querySelector('.shelf-tile.current .level-bar i'), { message: 'the bar under the cover' });
  const [tile, foot] = await page.evaluate(() => ['.shelf-tile.current .footline-known', '#footline .footline-known'].map((part) => document.querySelector(part).textContent));
  assert.equal(tile, foot);
}
