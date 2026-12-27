/**
 * The book's strip (top-strip.ts, BookStrip.tsx): the whole book's text in its levels, beside ⋯ in the bottom bar. A
 * mark of a common word grows its level's part; Settings turns it off.
 */
import assert from 'node:assert/strict';
import { pointsAlong } from './lib/points.mjs';

/** The bottom bar's parts and each part's level and width share of the strip. */
const head = (page) =>
  page.evaluate(() => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width };
    };
    const strip = document.querySelector('.book-strip');
    return {
      foot: box(document.querySelector('#footline')),
      name: box(document.querySelector('#book-title')),
      dots: box(document.querySelector('.footline-end')),
      strip: box(strip),
      parts: [...(strip?.querySelectorAll('i') ?? [])].map((i) => ({ level: i.dataset.level, share: parseFloat(i.style.width) / 100 })),
    };
  });

const scanned = (page) => page.waitFor(() => document.querySelector('.book-strip i') && !window.__e2e.busy(), { timeout: 30_000, message: 'the book counted and the strip drawn' });

export async function topStripShowsTheWholeBookAndGrowsWithAMark(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await scanned(page);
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
  // The same count as the whole book counted again (known-share.ts), through Vocabulary's top line.
  const known = after.parts.find((part) => part.level === '2').share;
  await page.evaluate(() => localStorage.setItem('hilight-bottom-bar-known', 'show'));
  await page.reload();
  await scanned(page);
  await page.waitFor(() => document.querySelector('#footline .footline-known'), { timeout: 30_000, message: '"% known" in the bottom bar' });
  const said = await page.evaluate(() => parseInt(document.querySelector('#footline .footline-known').textContent, 10));
  assert.equal(said, Math.round(known * 100), 'the strip and "% known" agree');
}

export async function topStripTurnsOffInSettings(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await scanned(page);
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
  await page.openBook(ctx.books.spanish);
  await scanned(page);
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
  await page.openBook(ctx.books.spanish);
  await scanned(page);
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
 * In the Home Screen app iOS blurs the top of the page itself, so the app starts below a 24 px band (--top-blur,
 * base.css; the lowest sharp offset measured on iPhones with and without the Dynamic Island, PR 184). The blur fades
 * out about 30 px down, so the house starts there.
 */
export async function theHouseStandsBelowTheHomeScreenBlur(ctx) {
  const page = await ctx.newPage({ width: 390, height: 844 });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => document.documentElement.style.setProperty('--top-blur', '24px'));
  await page.openBook(ctx.books.spanish);
  await scanned(page);
  const house = await page.evaluate(() => document.querySelector('.house-mark').getBoundingClientRect().toJSON());
  assert.ok(house.top >= 24 + 4 && house.bottom <= 24 + 32, `the house within the head, clear of the blur (${JSON.stringify(house)})`);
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
  await page.openBook(ctx.books.spanish);
  await scanned(page);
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

/** On a laptop, a pointer resting on the strip shows it larger with each level's share (Ane, 15 Dec). */
export async function topStripShowsEachLevelsShareUnderThePointer(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await scanned(page);
  for (const word of ['la', 'casa', 'del']) {
    await page.markWord(word, word === 'casa' ? 'Learning' : 'Known');
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] !== undefined, { message: `"${word}" marked` }, word);
  }
  await page.settled({ atLeast: 500 });
  const at = await page.evaluate(() => window.__e2e.rect(document.querySelector('.book-strip')));
  const card = () => page.evaluate(() => getComputedStyle(document.querySelector('.book-strip-detail')).visibility);
  assert.equal(await card(), 'hidden', 'no card before the pointer comes');
  await page.mouse('mouseMoved', at.x, at.y);
  await page.waitFor(() => getComputedStyle(document.querySelector('.book-strip-detail')).visibility === 'visible', { message: 'the larger strip under the pointer' });
  const rows = await page.evaluate(() => [...document.querySelectorAll('.book-strip-key-row')].map((row) => row.textContent));
  assert.ok(rows.some((row) => /^Unknown\d+%$/.test(row)), `Unknown with its share: ${JSON.stringify(rows)}`);
  assert.ok(rows.some((row) => /^Known\d+%$/.test(row)) && rows.some((row) => /^Learning\d+%$/.test(row)), `Known and Learning with theirs: ${JSON.stringify(rows)}`);
  if (process.env.SHOT) await page.screenshot(process.env.SHOT);
  await page.mouse('mouseMoved', at.x, at.y + 200);
  await page.waitFor(() => getComputedStyle(document.querySelector('.book-strip-detail')).visibility === 'hidden', { message: 'gone when the pointer leaves' });
  // A press on the strip opens the menu it lies beside, and nothing else.
  await page.click(at.x, at.y);
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the menu' });
  assert.equal(await page.evaluate(() => document.querySelector('.running-head.shelf-open')), null, 'the shelf stays closed');
  assert.equal(await card(), 'hidden', 'no card under the menu');
}
