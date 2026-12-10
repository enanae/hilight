/**
 * Reading on a phone (375 × 812): opening a book, taps, long presses,
 * mark known, contents, paging and names, with the Spanish book (the
 * word-by-word mode is in wordmode.e2e.mjs).
 */
import assert from 'node:assert/strict';
import { ONLY_IN_CHAPTER_THREE, ONLY_IN_CHAPTER_TWO } from './fixtures/books.mjs';

/** A fresh phone-size tab with the app loaded and the Spanish book open. */
async function spanishBook(ctx, size = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** Choose a contents entry by its label, through the Contents button. */
async function chooseChapter(page, label) {
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel open' });
  await page.clickButton(label, { within: '#toc-panel' });
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'the contents panel closed' });
}

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const popupLabel = (page) => page.evaluate(() => window.__e2e.popupLabel() ?? null);

/**
 * The open popup covers neither the pressed word nor the toolbar or the bottom
 * bar, and is inside the viewport, once the word has been scrolled clear of a sheet.
 */
async function expectPopupClear(page, what = 'the popup') {
  const shown = await page.waitFor(
    () => {
      const box = (r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const popup = window.__e2e.popup();
      const word = window.__e2e.root().querySelector('.hl-word.hl-pressed');
      if (!popup || !word) return { open: false };
      const p = box(popup.getBoundingClientRect());
      const w = box(word.getBoundingClientRect());
      if (overlap(p, w)) return null;
      // The phone sheet lies over the footline (the locked mockup); nothing covers the book's name.
      const sheet = popup.classList.contains('hl-popup-sheet');
      const bars = [...document.querySelectorAll(sheet ? '.running-head-title' : '.running-head-title, #footline .footline-row')].map((b) => box(b.getBoundingClientRect())).filter((r) => r.bottom > r.top);
      return {
        open: true,
        popup: p,
        inside: p.left >= 0 && p.top >= 0 && p.right <= innerWidth && p.bottom <= innerHeight,
        covered: bars.filter((bar) => overlap(p, { ...bar, top: bar.top + 0.5, bottom: bar.bottom - 0.5 })),
      };
    },
    { message: `${what} clear of the pressed word` },
  );
  assert.ok(shown.open, `${what} stays open`);
  assert.ok(shown.inside, `${what} is inside the viewport: ${JSON.stringify(shown.popup)}`);
  assert.deepEqual(shown.covered, [], `${what} covers no bar: ${JSON.stringify(shown.popup)}`);
}

export async function uploadScreenThenBook(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  const upload = await page.waitFor(() => {
    const area = document.querySelector('#upload-area');
    return area && !area.classList.contains('hidden') && window.__e2e.button('Open an epub') !== null;
  }, { message: 'the upload screen with its "Open an epub" button' });
  assert.ok(upload);
  // The bottom bar shows how much is known only when turned on (story PG1).
  await page.evaluate(() => localStorage.setItem('hilight-bottom-bar-known', 'show'));
  await page.reload();
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => window.__e2e.visible(document.querySelector('#footline .footline-bar')), { timeout: 30_000, message: 'the bar drawn once the book is scanned' });
  const shown = await page.evaluate(() => ({
    upload: window.__e2e.visible(document.querySelector('#upload-area')),
    words: window.__e2e.words().length,
    text: window.__e2e.content().textContent.includes('Marta vivía en una casa pequeña'),
    toolbar: window.__e2e.button('Menu', '#footline') !== null && window.__e2e.visible(document.querySelector('.running-head-title')),
    bar: window.__e2e.visible(document.querySelector('#footline .footline-bar')),
    counts: window.__e2e.counts(),
  }));
  assert.equal(shown.upload, false, 'the upload screen is hidden once a book is open');
  assert.ok(shown.words > 100, `chapter 1 has word spans (${shown.words})`);
  assert.ok(shown.text, 'chapter 1 text is shown');
  assert.ok(shown.toolbar, 'the book\'s name and the footline are visible');
  assert.ok(shown.bar, 'the bar of the book\'s words is visible');
  assert.ok(shown.counts.unknown > 100, `the unknown count is set (${shown.counts.unknown})`);
}

export async function tapCyclesAWord(ctx) {
  const page = await spanishBook(ctx);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  assert.ok(rect, 'a span for "casa"');
  const occurrences = await page.evaluate((w) => window.__e2e.levelsOf(w).length, rect.word);
  assert.ok(occurrences >= 3, `"casa" occurs several times (${occurrences})`);
  const before = await page.counts();

  const states = [];
  for (let i = 0; i < 2; i++) {
    await page.click(rect.x, rect.y);
    const expected = String(i + 1);
    await page.waitFor((w, l) => window.__e2e.levelsOf(w).every((x) => x === l), { message: `every "casa" at level ${expected}` }, rect.word, expected);
    states.push(await page.counts());
  }
  // The counts count each word once, however often it appears (fix story S10).
  assert.deepEqual(states[0], { unknown: before.unknown - 1, learning: before.learning + 1, known: before.known }, 'one tap: unknown → learning, one word');
  assert.deepEqual(states[1], { unknown: before.unknown - 1, learning: before.learning, known: before.known + 1 }, 'two taps: learning → known');
  // A third tap opens the Known word's definition and leaves it Known: no tap sends a word back to Unknown (QM3).
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the definition of a Known word' });
  assert.deepEqual(await page.counts(), states[1], 'three taps: still known');
}

export async function longPressShowsDefinition(ctx) {
  const page = await spanishBook(ctx);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  const levelBefore = rect.level;
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the popup with the canned definition "house"' });
  const state = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    const r = popup.getBoundingClientRect();
    const pressed = window.__e2e.root().querySelectorAll('.hl-word.hl-pressed');
    return {
      label: window.__e2e.labelOf(popup),
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
      pressed: [...pressed].map((s) => s.textContent),
      filled: !!window.__e2e.root().querySelector('.hl-word-fill:not([hidden]) svg path'),
      sheet: popup.classList.contains('hl-popup-sheet'),
    };
  });
  assert.equal(state.label, 'Definition of casa');
  assert.ok(state.inside, `the popup is inside the 375 × 812 viewport: ${JSON.stringify(state.rect)}`);
  assert.deepEqual(state.pressed, ['casa'], 'the pressed word is marked');
  assert.ok(state.filled, 'the pressed word wears the selection fill');
  assert.equal((await page.wordRect('casa', 0)).level, levelBefore, 'a long press does not change the level');
  assert.ok(state.sheet, 'on a phone the popup is a sheet at the bottom');
  await expectPopupClear(page);

  // A tap on another word marks it and closes the popup, so that it never covers the word just marked (QM3).
  const other = await page.evaluate(() => {
    const h = window.__e2e;
    const p = h.popup().getBoundingClientRect();
    const span = h.words().find((s) => h.inView(s) && s.textContent !== 'casa' && s.dataset.name === undefined && s.dataset.level === '0' && (s.getBoundingClientRect().bottom < p.top - 20));
    return span ? { ...h.rect(span), index: h.words().indexOf(span), text: span.textContent } : null;
  });
  await page.click(other.x, other.y);
  await page.waitFor((i) => window.__e2e.popup() === null && window.__e2e.words()[i].dataset.level === '1', { message: 'the tap marked the other word and closed the popup' }, other.index);

  const again = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(again.x, again.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the definition again' });

  // A tap on the page outside the popup and outside any word closes it.
  const outside = await page.tapOutsidePopup();
  await page.evaluate(() => new Promise((r) => setTimeout(r, 200)));
  assert.equal(await page.evaluate((i) => window.__e2e.words()[i].dataset.level, outside.index), outside.level, 'the tap that closed the popup did not change the word under it');
  assert.equal(await page.evaluate(() => document.querySelector('#toc-panel.open')), null);
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-pressed').length), 0, 'the outline is gone');
}

/** Two neighbouring words on one line of chapter 1 with the space between them, in the middle of the screen. */
function findGap() {
  const h = window.__e2e;
  const box = h.scroller().getBoundingClientRect();
  const words = h.words().filter((s) => h.inView(s));
  for (let i = 0; i + 1 < words.length; i++) {
    const a = words[i].getBoundingClientRect();
    const b = words[i + 1].getBoundingClientRect();
    const sameLine = Math.abs(a.top - b.top) < 2;
    const gap = b.left - a.right;
    if (!sameLine || gap < 3 || a.top < box.top + 100 || a.bottom > box.bottom - 100) continue;
    if (words[i].dataset.word === words[i + 1].dataset.word) continue;
    // A point one pixel right of the first word: nearer to it than to the second.
    const x = a.right + 1;
    const y = (a.top + a.bottom) / 2;
    const hit = h.root().elementFromPoint(x, y);
    if (hit?.closest('.hl-word')) continue;
    return { x, y, middle: a.right + gap / 2, gap, near: words[i].textContent, far: words[i + 1].textContent, nearWord: words[i].dataset.word };
  }
  return null;
}

export async function popupOnDesktopKeepsClearAsItGrows(ctx) {
  const page = await spanishBook(ctx, { width: 1280, height: 800, mobile: false });
  for (const fraction of [0.3, 0.85]) {
    // A word in the upper part of the screen gets the card below it; one low down, above it.
    const rect = await page.evaluate((f) => {
      const h = window.__e2e;
      const span = h.words('casa')[0];
      span.scrollIntoView({ block: 'center' });
      const scroller = document.querySelector('.epub-scroller');
      scroller.scrollBy(0, span.getBoundingClientRect().top - f * innerHeight);
      return h.rect(span);
    }, fraction);
    await page.longPress(rect.x, rect.y);
    await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the card with "house"' });
    await expectPopupClear(page, `the card for a word at ${fraction * 100} % of the height`);
    await page.clickButton('Fix', { within: '.hl-popup' });
    await page.clickButton('The word is split in the wrong place', { within: '.hl-popup', partial: true });
    await page.waitFor(() => document.querySelector('.hl-popup .fix-tool'), { message: 'the outline tool open' });
    await expectPopupClear(page, `the card with the Fix tab's outline tool open, for a word at ${fraction * 100} % of the height`);
    // Escape goes back from the tool to the Fix list; a second one closes the card.
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() && !document.querySelector('.hl-popup .fix-tool'), { message: 'back to the Fix list' });
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the card closed' });
  }
}

export async function longPressInAGap(ctx) {
  const page = await spanishBook(ctx);
  const gap = await page.evaluate(findGap);
  assert.ok(gap, 'a gap between two words on one line');
  await page.longPress(gap.x, gap.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: `a popup after a long press in a ${gap.gap.toFixed(1)} px gap` });
  // The popup is named by the word as printed ("La"), its saved form being "la".
  assert.equal((await popupLabel(page))?.toLowerCase(), `Definition of ${gap.nearWord}`.toLowerCase(), `the popup is for the nearer word "${gap.near}", not "${gap.far}"`);
}

/** A finger tap in the middle of the gap between two words (no word is under that point: elementFromPoint says so). */
async function tapInGap(ctx, pointer) {
  const page = await spanishBook(ctx);
  const gap = await page.evaluate(findGap);
  assert.ok(gap, 'a gap between two words on one line');
  const levels = () => page.evaluate(() => window.__e2e.words().map((s) => s.dataset.level).join(''));
  const before = { counts: await page.counts(), levels: await levels() };
  await page.click(gap.middle, gap.y, { pointer });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  const changed = await page.evaluate(() => [...new Set(window.__e2e.words().filter((s) => s.dataset.level !== '0').map((s) => s.textContent))]);
  assert.equal(await popupLabel(page), null, 'a tap in the gap opens nothing');
  assert.deepEqual(await page.counts(), before.counts, `a ${pointer} tap in the middle of the ${gap.gap.toFixed(1)} px gap between "${gap.near}" and "${gap.far}" changes no count (changed: ${changed.join(', ')})`);
  assert.equal(await levels(), before.levels, 'a tap in the gap changes no word');
}

export async function mouseClickInAGapChangesNothing(ctx) {
  await tapInGap(ctx, 'mouse');
}

export async function fingerTapInAGapChangesNothing(ctx) {
  await tapInGap(ctx, 'touch');
}

export async function markKnownMarksOnlyTheChapterOnScreen(ctx) {
  const page = await spanishBook(ctx);
  await chooseChapter(page, 'El puente');
  // One word of chapter 2 set to learning first.
  const learning = await page.wordRect('sombrero', 0, { scroll: true });
  await page.click(learning.x, learning.y);
  await page.waitFor(() => window.__e2e.levelsOf('sombrero').every((l) => l === '1'), { message: '"sombrero" learning' });
  const snapshot = () =>
    page.evaluate((two, three) => {
      const h = window.__e2e;
      const level = (w) => h.levelsOf(w)[0];
      return {
        two: Object.fromEntries(two.map((w) => [w, level(w)])),
        three: Object.fromEntries(three.map((w) => [w, level(w)])),
        puente: level('puente'),
      };
    }, ONLY_IN_CHAPTER_TWO, ONLY_IN_CHAPTER_THREE);
  const before = await snapshot();

  // Mark known is on the K key (and at the foot of the vocabulary panel), no longer in the toolbar.
  await page.key('k');
  const toast = await page.waitFor(() => document.querySelector('.undo-toast .message-line-text')?.textContent ?? null, { message: 'the undo toast' });
  const after = await snapshot();
  // The first word and a count, with "See N" (R21 design A); the learning word kept is not among them.
  const match = /^(?:Aa)?\S+ and (\d+) more: Known$/.exec(toast);
  assert.ok(match, `the line names the first word and the count: "${toast}"`);
  const count = Number(match[1]) + 1;
  assert.deepEqual(after.two, { sombrero: '1', abrigo: '2', bronce: '2' }, 'chapter 2: unknown words known, the learning word kept');
  assert.deepEqual(after.three, Object.fromEntries(ONLY_IN_CHAPTER_THREE.map((w) => [w, '0'])), 'chapter 3, in the same file, untouched');

  await page.clickButton(`See ${count}`, { within: '.toast-area' });
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.changed-list-word')].some((w) => w.textContent === 'sombrero')), false, 'the learning word kept is not listed');
  await page.clickButton(`Undo all ${count}`, { within: '.changed-list' });
  await page.waitFor(() => window.__e2e.levelsOf('abrigo')[0] === '0', { message: 'Undo applied' });
  assert.deepEqual(await snapshot(), before, 'Undo restores every level');
}

export async function contentsGoesToTheSecondChapterOfAFile(ctx) {
  const page = await spanishBook(ctx);
  await chooseChapter(page, 'La montaña');
  const state = await page.waitFor(() => {
    const h = window.__e2e;
    const heading = h.root().querySelector('#cap3');
    const box = h.scroller().getBoundingClientRect();
    const top = heading.getBoundingClientRect().top - box.top;
    const bar = document.querySelector('#footline').textContent;
    return Math.abs(top) < 40 && bar.includes('La montaña') ? { top, bar } : null;
  }, { message: 'chapter 3 heading at the top and named in the footline' }).catch(async (error) => {
    const seen = await page.evaluate(() => ({
      top: window.__e2e.root().querySelector('#cap3').getBoundingClientRect().top - window.__e2e.scroller().getBoundingClientRect().top,
      bar: document.querySelector('#footline').textContent,
    }));
    throw new Error(`${error.message}\nseen: ${JSON.stringify(seen)}`);
  });
  assert.ok(state);
}

export async function pagingByMarginTaps(ctx) {
  const page = await spanishBook(ctx);
  const scrollTop = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  const geometry = await page.evaluate(() => {
    const h = window.__e2e;
    return { content: h.rect(h.content()), box: h.rect(h.scroller()) };
  });
  // Next to a line: the end of a line that stops short of the paragraph's right edge, inside the right 15 % of the text's width.
  const nearLine = await page.evaluate(() => {
    const h = window.__e2e;
    const content = h.content().getBoundingClientRect();
    const edge = content.left + content.width * 0.85;
    const words = h.words().filter((s) => h.inView(s));
    for (let i = 0; i < words.length; i++) {
      const r = words[i].getBoundingClientRect();
      const next = words[i + 1]?.getBoundingClientRect();
      const lastOnLine = !next || next.top > r.bottom - 2;
      const block = words[i].closest('p')?.getBoundingClientRect();
      const x = r.right + 6;
      if (!block || !lastOnLine || x < edge || x > block.right - 2) continue;
      const hit = h.root().elementFromPoint(x, r.top + r.height / 2);
      if (hit?.closest('.hl-word')) continue;
      return { x, y: r.top + r.height / 2, word: words[i].textContent };
    }
    return null;
  });
  assert.ok(nearLine, 'a line ending inside the right margin zone');
  const start = await scrollTop();
  await page.click(nearLine.x, nearLine.y);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  assert.equal(await scrollTop(), start, `a tap just after "${nearLine.word}" at the end of a line does not page`);

  // In the margin, away from text: the right edge of the screen, mid-height.
  // 12 px in: the outer few pixels can be the scroller's overlay scrollbar for a moment after the page was filled, which takes the tap.
  const x = Math.min(page.width, geometry.content.right) - 12;
  const y = (geometry.box.top + geometry.box.bottom) / 2;
  await page.click(x, y);
  const after = await page.waitFor((s) => window.__e2e.scroller().scrollTop > s + 100 && window.__e2e.scroller().scrollTop, { message: 'the page moved forward' }, start);
  const screen = await page.evaluate(() => window.__e2e.scroller().clientHeight);
  assert.ok(Math.abs(after - start - (screen - 40)) < 5, `paged one screen less 40 px overlap (moved ${after - start}, screen ${screen})`);
}

export async function nameIsSetAside(ctx) {
  const page = await spanishBook(ctx);
  const rect = await page.wordRect('Tomás', 0, { scroll: true });
  assert.ok(rect, 'a span for "Tomás"');
  const info = await page.evaluate((w) => {
    const spans = window.__e2e.words().filter((s) => s.dataset.word === w);
    return { count: spans.length, names: spans.filter((s) => s.dataset.name !== undefined).length };
  }, rect.word);
  assert.equal(info.names, 0, '"Tomás" is not a name before');
  const before = await page.counts();

  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the popup' });
  // The low sheet says "No definition found"; pulled up, the whole panel offers the ways out (story LP2).
  await page.wholeSheet();
  // "This is a name" is in the popup itself under "No definition found", or in its "⋯" menu.
  const direct = await page.buttonCenter('Ignore', { within: '.hl-popup' });
  if (!direct) await page.clickButton('More', { within: '.hl-popup' });
  await page.clickButton('Ignore', { within: '.hl-popup' });
  await page.waitFor((w) => {
    const spans = window.__e2e.words().filter((s) => s.dataset.word === w || s.textContent === 'Tomás');
    return spans.length > 0 && spans.every((s) => s.dataset.name !== undefined);
  }, { message: 'every "Tomás" marked as a name' }, rect.word);
  const style = await page.evaluate(() => {
    const name = window.__e2e.words('Tomás')[0];
    const plain = window.__e2e.words('casa')[0];
    const mark = (s) => {
      const c = getComputedStyle(s);
      return `${c.textDecorationLine} ${c.textDecorationStyle} ${c.textDecorationColor} ${c.backgroundImage}`;
    };
    return { name: mark(name), unknown: mark(plain) };
  });
  assert.notEqual(style.name, style.unknown, `a name is not marked as an unknown word (${style.name})`);
  assert.match(style.name, /dotted/, `a name has a dotted line (${style.name})`);
  const after = await page.counts();
  // Each word is counted once (fix story S10): the name leaves the unknown count as one word.
  assert.equal(after.unknown, before.unknown - 1, 'the unknown count drops by one word');

  await page.openPlace('Vocabulary');
  const text = await page.waitFor(() => document.querySelector('#vocab-panel.open .vocab-names-row')?.textContent ?? null, { message: 'the ignored words row in the word list' });
  assert.match(text, /1 word ignored/);
}

/** A finger drag from (x, y) by dy, in steps; with `pause`, the finger rests before it lifts, so that the release is slow. */
async function fingerDrag(page, x, y, dy, { steps = 16, pause = 200 } = {}) {
  await page.touch('touchStart', [{ x, y }]);
  for (let i = 1; i <= steps; i++) {
    await page.touch('touchMove', [{ x, y: y + (dy * i) / steps }]);
    await page.evaluate(() => new Promise((r) => setTimeout(r, 16)));
  }
  if (pause) await page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), pause);
  await page.touch('touchEnd', []);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 80)));
}

/** The phone sheet: its box, its handle's centre and whether the handle says it is expanded; null when it is closed. */
const sheetState = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    if (!popup) return null;
    const handle = popup.querySelector('.hl-popup-handle');
    const head = document.querySelector('.running-head-title').getBoundingClientRect();
    // A word's low sheet has no handle (Ane, 10 Dec): a finger takes it by its top edge, and it is not expanded.
    const r = popup.getBoundingClientRect();
    const grab = handle ? window.__e2e.rect(handle) : { x: r.left + r.width / 2, y: r.top + 10, width: 0, height: 0 };
    const word = popup.querySelector('.word-panel-low-word');
    return { ...window.__e2e.rect(popup), handle: grab, word: word && window.__e2e.rect(word), expanded: handle ? handle.getAttribute('aria-expanded') : 'false', headBottom: head.bottom };
  });

/**
 * A word's sheet on a phone has two heights since the word panel round (stories WP1, WP7, WP9): low, and the page it
 * grows into. A drag up opens the page, which stops under the word's line; a drag down from it goes low, and a drag
 * down from low closes it. A tap on the low line opens the page; a tap on the page's handle takes it low (the low sheet
 * has no handle since 10 Dec).
 */
export async function sheetHandleDragsBetweenLowAndThePage(ctx) {
  const page = await spanishBook(ctx);
  const open = async () => {
    const rect = await page.wordRect('casa', 0, { scroll: true });
    await page.longPress(rect.x, rect.y);
    await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the sheet with "house"' });
    await expectPopupClear(page, 'the sheet at its height');
    return sheetState(page);
  };
  const low = await open();
  assert.equal(low.expanded, 'false', 'the sheet opens low (story LP1)');

  // Up by 400 px, slowly: the page, below the book's name and under the word's line (WP8).
  await fingerDrag(page, low.handle.x, low.handle.y, -400);
  const large = await page.waitFor(async () => window.__e2e.popup()?.querySelector('[role="tablist"]'), { message: 'the page after a drag up' }).then(() => sheetState(page));
  assert.equal(large.expanded, 'true', 'dragged up, the page');
  // The page is as tall as its tab holds (full word panel round 2, PR 640), so with this short entry it grows less
  // than it once did: taller than low, and the tabs on it.
  assert.ok(large.height > low.height + 100, `the page is taller: ${low.height} → ${large.height}`);
  assert.ok(large.top >= large.headBottom, `the page stays below the book's name (${large.top} ≥ ${large.headBottom})`);
  assert.ok(large.height >= 0.6 * 812 - 120, `the page takes most of the screen (${large.height})`);
  await expectPopupClear(page, 'the page');

  // Down to a little under the low height: low again, with no height in between (WP9). (A drag that carries the
  // sheet a third of the low height under it closes it, as the finger asked: the page is as tall as its tab holds, so
  // a fixed 300 px once landed above low and now lands under it.)
  await fingerDrag(page, large.handle.x, large.handle.y, large.height - low.height + 40);
  const back = await sheetState(page);
  assert.equal(back?.expanded, 'false', 'a drag down from the page goes back low');
  assert.ok(Math.abs(back.height - low.height) < 2, `the low height again: ${low.height} → ${back.height}`);
  // Down by half of that, from the handle: it closes.
  await fingerDrag(page, back.handle.x, back.handle.y, back.height / 2);
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closed by a drag down from low' });

  // A tap on the low line's word opens the page, and a tap on the page's handle takes it low; the word's level is untouched.
  const again = await open();
  const level = (await page.wordRect('casa', 0)).level;
  await page.click(again.word.x, again.word.y);
  const tapped = await sheetState(page);
  assert.equal(tapped?.expanded, 'true', 'a tap on the word opens the page');
  assert.ok(Math.abs(tapped.height - large.height) < 2, `the page, not a height between (${again.height} → ${tapped.height}, the page ${large.height})`);
  await page.click(tapped.handle.x, tapped.handle.y);
  const after = await sheetState(page);
  assert.equal(after?.expanded, 'false', 'a second tap takes it low again');
  assert.ok(Math.abs(after.height - again.height) < 2, `the low height again: ${again.height} → ${after.height}`);
  assert.equal((await page.wordRect('casa', 0)).level, level, 'tapping the line and the handle does not change the word');
}

/**
 * Bug check (4 Dec): the sheet at its large height shows the whole definition and sentence, not three lines of each.
 * Since the word panel round (WP7) the large height is the page that the low panel grows into, and it is the only
 * height with the definition: a tap on the handle opens it, and the definition and sentence are whole there.
 */
export async function thePageShowsTheWholeDefinition(ctx) {
  const page = await spanishBook(ctx);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the sheet' });
  // A phone's sheet opens low (story LP1); a tap on its line opens the page.
  await page.wholeSheet();
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-handle')?.getAttribute('aria-expanded') === 'true', { message: 'the page' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.here-sense'), { message: 'the definition' });
  const clamp = () => page.evaluate(() => ['.here-sense', '.here-context'].map((sel) => getComputedStyle(window.__e2e.popup().querySelector(sel)).webkitLineClamp));
  assert.deepEqual(await clamp(), ['none', 'none'], 'on the page, no cut');
  // Nothing is cut by the box either: each shows all its lines.
  const cut = await page.evaluate(() => ['.here-sense', '.here-context'].filter((sel) => {
    const el = window.__e2e.popup().querySelector(sel);
    return el.scrollHeight > el.clientHeight + 1;
  }));
  assert.deepEqual(cut, [], 'the definition and the sentence are whole');
  // The page's handle goes low with ArrowDown, and a tap on the line opens the page again: still no cut.
  await page.evaluate(() => window.__e2e.popup().querySelector('.hl-popup-handle').focus());
  await page.key('ArrowDown');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low'), { message: 'low again' });
  await page.wholeSheet();
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-handle')?.getAttribute('aria-expanded') === 'true' && window.__e2e.popup().querySelector('.here-sense'), { message: 'the page again' });
  assert.deepEqual(await clamp(), ['none', 'none'], 'on the page again, no cut');
  await page.close();
}

export async function popupSetsTheWordsStatus(ctx) {
  const page = await spanishBook(ctx);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  const before = await page.counts();
  const occurrences = await page.evaluate((w) => window.__e2e.levelsOf(w).length, rect.word);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the sheet with "house"' });
  const current = () => page.evaluate(() => window.__e2e.popup()?.querySelector('.level-band [aria-pressed="true"]')?.getAttribute('aria-label') || null);
  assert.equal(await current(), 'Unknown', 'the popup shows the word as unknown');

  await page.clickButton('Learning', { within: '.hl-popup .level-band' });
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: 'every "casa" repainted as learning' }, rect.word);
  assert.notEqual(await page.evaluate(() => window.__e2e.popup()), null, 'the popup stays open');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band [aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'Learning marked as current' });
  assert.deepEqual(await page.counts(), { ...before, unknown: before.unknown - 1, learning: before.learning + 1 }, 'the counts follow, one word');

  // On a wider screen, from the keyboard: Tab into the card, on to Known, Enter.
  const desk = await spanishBook(ctx, { width: 1280, height: 800, mobile: false });
  const word = await desk.wordRect('casa', 0, { scroll: true });
  await desk.longPress(word.x, word.y);
  await desk.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the card with "house"' });
  await desk.key('Tab');
  for (let i = 0; i < 10; i++) {
    if (await desk.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label') === 'Known')) break;
    await desk.key('Tab');
  }
  assert.equal(await desk.evaluate(() => document.activeElement?.closest('.level-band') !== null && document.activeElement.getAttribute('aria-label')), 'Known', 'Tab reaches Known in the card');
  await desk.key('Enter');
  await desk.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '2'), { message: 'every "casa" known after Enter' }, word.word);
  assert.notEqual(await desk.evaluate(() => window.__e2e.popup()), null, 'the card stays open');
}

/**
 * After a reload (an app update reloads the page) the first word on screen is
 * the one before it, also when the text is laid out again just after the place
 * is restored (a web font arriving late) in a browser without scroll anchoring,
 * as Safari is: here anchoring is turned off and the line spacing changed just
 * after the reload. Changed again once the place is no longer held, the text
 * moves under the fixed offset, which is what Safari showed.
 */
export async function placeKeptAfterAReloadWhenTheTextReflowsLate(ctx) {
  const page = await ctx.newPage();
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.epub-scroller { overflow-anchor: none !important }'; document.head.append(s); });`,
  });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = (s.scrollHeight - s.clientHeight) * 0.6;
    // At the top of a line: a line cut in half at the top is not the place the reader is shown again, its next one is.
    s.scrollTop += Math.round(window.__e2e.firstVisible().getBoundingClientRect().top - s.getBoundingClientRect().top);
  });
  // Saved a second after scrolling stops.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const first = () => page.evaluate(() => window.__e2e.words().indexOf(window.__e2e.firstVisible()));
  const before = await first();
  await page.reload();
  await page.waitForBook();
  await page.evaluate(() => window.__e2e.scroller().style.setProperty('--hl-line-factor', '1.4'));
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.equal(await first(), before, 'the first word on screen is kept through a late reflow');
  // Three seconds on the place is not held: a reflow moves the text (the browser keeps the offset).
  await new Promise((resolve) => setTimeout(resolve, 3000));
  await page.evaluate(() => window.__e2e.scroller().style.setProperty('--hl-line-factor', '1'));
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.notEqual(await first(), before, 'without the hold, the same reflow shows other lines');
}

/** The scroller's offset and range, the first word on screen, and whether the bottom row of chapter buttons is on screen. */
function endState(page) {
  return page.evaluate(() => {
    const h = window.__e2e;
    const s = h.scroller();
    const root = document.querySelector('.epub-scroller > div')?.shadowRoot;
    const row = root?.querySelector('.hl-banner-row-end');
    const box = s.getBoundingClientRect();
    const r = row?.getBoundingClientRect();
    return {
      offset: Math.round(s.scrollTop),
      range: Math.round(s.scrollHeight - s.clientHeight),
      first: h.words().indexOf(h.firstVisible()),
      rowShown: !!r && !row.hidden && r.height > 0 && r.top >= box.top && r.bottom <= box.bottom + 1,
    };
  });
}

/** Tap one of the chapter buttons in the book's shadow root. */
async function tapBanner(page, selector) {
  const rect = await page.waitFor(
    (sel) => {
      const b = document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector(`${sel}:not([hidden])`);
      return b ? window.__e2e.rect(b) : null;
    },
    { message: `the button ${selector}` },
    selector,
  );
  await page.click(rect.x, rect.y);
}

/**
 * Reloaded at the very end of a chapter (the bottom row "Next chapter →" on
 * screen), the page comes back at the end, with the row on screen: the row's
 * room is there when the saved fraction is turned back into an offset. With
 * the browser's scroll anchoring as Chrome has it, and turned off as in Safari.
 */
async function endOfChapterKeptAfterAReload(ctx, anchoring) {
  const page = await ctx.newPage();
  if (!anchoring) {
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.epub-scroller { overflow-anchor: none !important }'; document.head.append(s); });`,
    });
  }
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector('.hl-end-banner:not([hidden])'), { message: 'the Next chapter button' });
  // The chapter's end (its title and Mark the rest) is drawn once the chapter's words are counted.
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-mark-rest'), { message: 'the chapter end' });
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const before = await endState(page);
  assert.equal(before.offset, before.range, 'scrolled to the very end');
  assert.ok(before.rowShown, 'the bottom row is on screen before the reload');
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector('.hl-end-banner:not([hidden])'), { message: 'the Next chapter button after the reload' });
  await new Promise((resolve) => setTimeout(resolve, 600));
  const after = await endState(page);
  assert.deepEqual(after, before, 'the end of the chapter is shown as before the reload');
  // A late reflow (a web font arriving, as on a phone; here the line spacing) keeps the end in view, not the first word on screen.
  await page.evaluate(() => window.__e2e.scroller().style.setProperty('--hl-line-factor', '1.4'));
  await new Promise((resolve) => setTimeout(resolve, 400));
  const reflowed = await endState(page);
  assert.equal(reflowed.offset, reflowed.range, `still at the end after a late reflow (${reflowed.range - reflowed.offset} px short)`);
  assert.ok(reflowed.rowShown, 'the bottom row is still on screen after a late reflow');
  await page.evaluate(() => window.__e2e.scroller().style.removeProperty('--hl-line-factor'));
  await new Promise((resolve) => setTimeout(resolve, 3200));
  // Back into this chapter by paging back from the top of the next one lands at its end too, with the row on
  // screen. (Previous above the text lands at the top, under the finger: press-in-place.e2e.mjs.)
  await page.evaluate(() => window.__e2e.scroller().scrollTop = 0);
  await tapBanner(page, '.hl-start-next');
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words('sombrero').length > 0, { message: 'the next chapter' });
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
  await page.key('ArrowLeft');
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words('sombrero').length === 0, { message: 'back in the first chapter' });
  await new Promise((resolve) => setTimeout(resolve, 600));
  const back = await endState(page);
  assert.equal(back.offset, back.range, 'stepping back lands at the end of the chapter');
  assert.ok(back.rowShown, 'with the bottom row on screen');
}

export async function endOfChapterKeptAfterAReloadWithScrollAnchoring(ctx) {
  await endOfChapterKeptAfterAReload(ctx, true);
}

export async function endOfChapterKeptAfterAReloadWithoutScrollAnchoring(ctx) {
  await endOfChapterKeptAfterAReload(ctx, false);
}
