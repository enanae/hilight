/** Vertical Japanese (desktop size), right-to-left Arabic (phone size) and the sizes between the phone and the desktop. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { usableVerticalFont } from './lib/vertical-font.mjs';
import { storeLevelNames } from './lib/level-names.mjs';

const DESKTOP = { width: 1000, height: 700, mobile: false };

/** Story V4: the open book read down the columns (on) or across (off), chosen in the Text sheet's Direction row. */
async function setDirection(page, on) {
  await page.openDesk();
  await page.clickButton('Text', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.text-sheet.open .direction-choice'), { message: 'the Direction row' });
  const value = on ? 'down' : 'across';
  await page.evaluate((v) => document.querySelector(`.direction-choice input[value="${v}"]`).click(), value);
  await page.waitFor((v) => Object.values(JSON.parse(localStorage.getItem('hilight-book-directions') ?? '{}')).includes(v), { message: `the book read ${value}` }, value);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.text-sheet.open'), { message: 'the Text sheet closed' });
}

/** The Japanese book, read down its columns as it was made (story V4). The analyser question is answered "no" beforehand, so the browser splits the words. */
async function verticalBook(ctx, size = DESKTOP, book = ctx.books.japanese) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  // The bottom bar shows how much is known only when turned on (story PG1).
  await page.evaluate(() => localStorage.setItem('hilight-bottom-bar-known', 'show'));
  // The level buttons as "字" samples, as a reader who started before the names (level-names.ts) has them.
  await storeLevelNames(page, 'samples');
  await page.reload();
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await page.openBook(book);
  await page.waitFor(() => getComputedStyle(window.__e2e.scroller()).writingMode === 'vertical-rl', { message: 'the scroller set vertical-rl' });
  // The Japanese book face arrives after the first page shows (book fonts, PR 646) and lays the columns out again: a
  // word measured before then is not where the finger lands.
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.settled();
  return page;
}

const scrollLeft = (page) => page.evaluate(() => window.__e2e.scroller().scrollLeft);

export async function verticalJapanese(ctx) {
  const page = await verticalBook(ctx);
  const layout = await page.evaluate(() => {
    const h = window.__e2e;
    const box = h.rect(h.scroller());
    const first = h.firstVisible();
    const words = h.words();
    // The first paragraph's words: one column runs downwards, the next column is to the left.
    const p = h.content().querySelector('p');
    const inP = words.filter((s) => p.contains(s)).map((s) => h.rect(s));
    const xs = new Set(inP.map((r) => Math.round(r.x)));
    return { box, first: h.rect(first), firstText: first.textContent, columns: xs.size, down: inP[1].top > inP[0].top, wide: h.scroller().scrollWidth > box.width * 2 };
  });
  assert.ok(layout.wide, 'the text runs sideways over several screens');
  assert.ok(layout.down, 'words of a line run downwards');
  assert.ok(layout.columns >= 2, `the first paragraph spans ${layout.columns} columns`);
  assert.ok(layout.box.right - layout.first.right < 150, `the first word "${layout.firstText}" is near the right edge (${Math.round(layout.box.right - layout.first.right)} px from it)`);

  // Paging forward (Space; the arrow that points the way the text runs opens the first word since seam fix Q5) moves
  // the view to the left.
  const before = await scrollLeft(page);
  const firstBefore = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[0]).x);
  await page.key(' ');
  const after = await page.waitFor((b) => window.__e2e.scroller().scrollLeft < b - 100 && window.__e2e.scroller().scrollLeft, { message: 'scrolled to the left' }, before);
  const firstAfter = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[0]).x);
  assert.ok(firstAfter > firstBefore, 'the text moved right, so the view moved left');
  const width = await page.evaluate(() => window.__e2e.scroller().clientWidth);
  assert.ok(Math.abs(before - after - (width - 40)) < 5, `one screen less 40 px (moved ${before - after}, screen ${width})`);

  // A long press on a word shows its popup.
  const target = await page.evaluate(() => {
    const h = window.__e2e;
    // A word with a box of its own: one broken across two columns has an empty box, and a press at its middle lands between them.
    const span = h.words().find((s) => h.inView(s) && s.textContent.length >= 2 && s.getClientRects().length === 1 && h.rect(s).height > 0);
    return { ...h.rect(span), word: span.dataset.word };
  });
  await page.longPress(target.x, target.y);
  const popup = await page.waitFor(() => {
    const p = window.__e2e.popup();
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { label: window.__e2e.labelOf(p), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
  }, { message: 'the popup for a pressed word' });
  assert.equal(popup.label, `Definition of ${target.word}`);
  assert.ok(popup.inside, 'the popup is inside the viewport');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });

  // Choosing Across for the book keeps the first word on screen in view: the first word at least half on screen, as the
  // reader takes it (a sliver of the column before, left by paging's 40 px overlap, is not the place).
  const anchor = await page.evaluate(() => {
    const h = window.__e2e;
    const right = h.rect(h.scroller()).right;
    const first = h.words().find((s) => {
      const r = h.rect(s);
      return r.width > 0 && r.left + r.width / 2 < right && h.inView(s, true);
    });
    return { index: h.words().indexOf(first), text: first.textContent };
  });
  await setDirection(page, false);
  const kept = await page.waitFor((i) => {
    const h = window.__e2e;
    if (getComputedStyle(h.scroller()).writingMode !== 'horizontal-tb') return null;
    const span = h.words()[i];
    return { inView: h.inView(span, true), scrollTop: h.scroller().scrollTop };
  }, { message: 'horizontal again' }, anchor.index);
  assert.ok(kept.inView, `the first word on screen, "${anchor.text}" (#${anchor.index}), is still in view (scrollTop ${kept.scrollTop})`);
}

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };

/**
 * Stories VR1 to VR4: in vertical text on a phone the word opens the same low panel as in horizontal text, across the
 * bottom, over the page's foot margin: it covers no word, and no text moves. The step buttons point down the column and
 * name the word they go to; the level samples are 字, the Unknown one with its line beside it on the left.
 */
export async function phoneVerticalLowPanelOverTheFootMargin(ctx) {
  const page = await verticalBook(ctx, PHONE);
  await page.waitFor(() => window.__e2e.scroller().scrollWidth > window.__e2e.scroller().clientWidth * 2, { message: 'columns laid out' });
  // Story V3: an unknown word's line is 2 px wide, on the left of the column.
  const line = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => s.dataset.level === '0' && s.dataset.name === undefined && s.dataset.grammar === undefined);
    const style = getComputedStyle(span);
    return { size: style.backgroundSize.split(',')[0].trim(), at: style.backgroundPosition.split(',')[0].trim() };
  });
  assert.ok(line.size.startsWith('2px'), `the line is 2 px wide (${line.size})`);
  assert.ok(line.at.startsWith('0px') || line.at.startsWith('0%'), `on the column's left (${line.at})`);
  // The word lowest in its column on screen.
  const low = await page.evaluate(() => {
    const h = window.__e2e;
    // A word drawn on the page: a span cut by a column's end can have no height of its own.
    const words = h.words().filter((s) => h.inView(s, true) && s.dataset.word && /\p{Script=Han}/u.test(s.textContent) && s.getBoundingClientRect().height > 0);
    words.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
    const r = words[0].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, bottom: r.bottom };
  });
  const before = await page.evaluate(() => ({ scrollLeft: window.__e2e.scroller().scrollLeft, lowest: Math.max(...window.__e2e.words().filter((s) => window.__e2e.inView(s, true)).map((s) => s.getBoundingClientRect().bottom)) }));
  await page.longPress(low.x, low.y);
  await page.waitFor(() => document.querySelector('.hl-popup.word-panel-low-sheet'), { message: 'the low panel' });
  const open = await page.evaluate(() => {
    const panel = document.querySelector('.hl-popup[role="dialog"]').getBoundingClientRect();
    return {
      panel: panel.toJSON(),
      scrollLeft: window.__e2e.scroller().scrollLeft,
      steps: [...document.querySelectorAll('.hl-popup .panel-nav-arrow')].map((b) => b.getAttribute('aria-label')),
      named: [...document.querySelectorAll('.hl-popup .panel-nav-word')].map((w) => w.textContent),
      samples: [...document.querySelectorAll('.hl-popup .level-band-row > button .level-mark')].map((m) => m.textContent),
      side: document.querySelector('.hl-popup .level-band')?.dataset.markSide,
      menu: document.querySelector('#btn-desk')?.getAttribute('aria-label'),
    };
  });
  assert.equal(Math.round(open.panel.width), 375, 'across the whole width');
  assert.ok(open.panel.top >= before.lowest, `over the foot margin, below every column (panel ${open.panel.top}, lowest text ${before.lowest})`);
  assert.equal(open.scrollLeft, before.scrollLeft, 'no text moved');
  assert.deepEqual(open.steps, ['Previous word', 'Next word'], '˄ before, ˅ after');
  assert.ok(open.named.length >= 1 && open.named.every((w) => w.length > 0), `the step buttons name their words (${open.named.join(', ')})`);
  const kept = await page.evaluate(() => localStorage.getItem('hilight-level-names'));
  assert.ok(open.samples.every((t) => t === '字'), `字 samples (${open.samples.join(' ')}; stored: ${kept})`);
  assert.equal(open.side, 'left', 'the Unknown sample wears its line on the left, as the page does');
  assert.equal(open.menu, 'Menu', 'the bottom line keeps its menu');
}

/** A definition the low panel cuts at three lines, its most (word-panel-low.css). */
const JAPANESE_USUAL_SENSES = readFileSync(new URL('../src/dictionary/usual-senses/ja.txt', import.meta.url), 'utf8').split('\n').map((line) => line.split('\t')[0]);
const THREE_LINES = "to read, to peruse, to recite (a sutra), to chant; to read aloud from a text; to guess, to predict, to read someone's mind, to fathom";

export async function phoneVerticalLowPanelLongDefinitionOverTheFootMargin(ctx) {
  // The low panel is as tall as its definition (focus group, 9 Dec). The foot margin is kept from the panel drawn with a
  // one-line definition ("No definition found"); a word with a three-line definition after it must still cover no text
  // and move none.
  const fixtures = ctx.fixtures;
  const definitions = fixtures.definitions;
  const state = { long: false };
  const longFor = (word) =>
    state.long && typeof word === 'string' && /\p{Script=Han}/u.test(word) ? { ja: [{ partOfSpeech: 'Noun', language: 'Japanese', definitions: [{ definition: THREE_LINES, examples: [] }] }] } : undefined;
  fixtures.definitions = new Proxy(definitions, {
    get: (all, word) => all[word] ?? longFor(word),
    // The network asks for own entries only (Object.hasOwn in network.mjs).
    getOwnPropertyDescriptor: (all, word) => {
      const value = all[word] ?? longFor(word);
      return value && { value, configurable: true, enumerable: true, writable: true };
    },
  });
  try {
    const page = await verticalBook(ctx, PHONE);
    await page.waitFor(() => window.__e2e.scroller().scrollWidth > window.__e2e.scroller().clientWidth * 2, { message: 'columns laid out' });
    // The lowest word that shows the definition given here: a word in the list of usual senses shows that one instead.
    const lowWord = () =>
      page.evaluate((usual) => {
        const h = window.__e2e;
        const words = h.words().filter((s) => h.inView(s, true) && s.dataset.word && !usual.includes(s.dataset.word) && /\p{Script=Han}/u.test(s.textContent) && s.getBoundingClientRect().height > 0);
        words.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
        const r = words[0].getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, JAPANESE_USUAL_SENSES);
    const definitionHas = (text, message) => page.waitFor((t) => document.querySelector('.hl-popup.word-panel-low-sheet .word-panel-low-row > .word-panel-low-gloss')?.textContent.includes(t), { message }, text);
    const margin = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--hl-low-panel'));
    let at = await lowWord();
    await page.longPress(at.x, at.y);
    await definitionHas('No definition', 'a one-line definition');
    await page.settled();
    const short = await margin();
    // Back in the book, the page laid out with the margin kept from that panel.
    state.long = true;
    await page.reload();
    await page.waitForBook();
    await page.waitFor(() => window.__e2e.scroller().scrollWidth > window.__e2e.scroller().clientWidth * 2, { message: 'columns laid out again' });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.settled();
    const before = await page.evaluate(() => ({ scrollLeft: window.__e2e.scroller().scrollLeft, lowest: Math.max(...window.__e2e.words().filter((s) => window.__e2e.inView(s, true)).map((s) => s.getBoundingClientRect().bottom)) }));
    at = await lowWord();
    await page.longPress(at.x, at.y);
    await definitionHas('peruse', 'a three-line definition');
    await page.settled();
    const open = await page.evaluate(() => ({ top: document.querySelector('.hl-popup[role="dialog"]').getBoundingClientRect().top, scrollLeft: window.__e2e.scroller().scrollLeft }));
    assert.ok(open.top >= before.lowest, `the taller panel is below every column (panel ${open.top}, lowest text ${before.lowest})`);
    assert.equal(await margin(), short, 'the foot margin kept room for it already');
    assert.equal(open.scrollLeft, before.scrollLeft, 'no text moved');
  } finally {
    fixtures.definitions = definitions;
  }
}

/** A finger swiped across the page from x0 to x1, at height y. */
async function swipe(page, x0, x1, y) {
  await page.touch('touchStart', [{ x: x0, y }]);
  for (let k = 1; k <= 6; k++) await page.touch('touchMove', [{ x: x0 + ((x1 - x0) * k) / 6, y }]);
  await page.touch('touchEnd', []);
  await page.settled();
}

/** The pieces of words on screen that the page's edges cut: a word partly shown, not hidden by the page's mask (vertical-pages.ts). */
const cutWords = (page) =>
  page.evaluate(() => {
    const scroller = window.__e2e.scroller();
    const box = scroller.getBoundingClientRect();
    const hideLeft = parseFloat(scroller.style.getPropertyValue('--hl-page-hide-left')) || 0;
    const hideRight = parseFloat(scroller.style.getPropertyValue('--hl-page-hide-right')) || 0;
    const from = box.left + hideLeft;
    const to = box.right - hideRight;
    return window.__e2e
      .words()
      // Each piece of a word: a word that runs on into the next column is two pieces, not one cut word.
      .flatMap((s) => [...s.getClientRects()])
      .filter((r) => r.width > 0 && r.right > from + 0.5 && r.left < to - 0.5 && (r.left < from - 0.5 || r.right > to + 0.5)).length;
  });

/** Story VR7: vertical text on a phone turns whole pages; a swipe from left to right goes forward, and no column is cut. */
export async function phoneVerticalTurnsWholePages(ctx) {
  const page = await verticalBook(ctx, PHONE);
  await page.waitFor(() => window.__e2e.scroller().scrollWidth > window.__e2e.scroller().clientWidth * 3, { message: 'columns laid out' });
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  assert.equal(await cutWords(page), 0, 'no word cut on the first page');
  const levels = () => page.evaluate(() => window.__e2e.words().map((s) => s.dataset.level).join());
  const before = await levels();
  await swipe(page, 80, 300, 400);
  const forward = await scrollLeft(page);
  assert.ok(forward < -100, `left to right went forward, to the left (${forward})`);
  assert.equal(await cutWords(page), 0, 'no word cut on the next page');
  assert.equal(await levels(), before, 'a swipe marks no word');
  await swipe(page, 300, 80, 400);
  assert.equal(await scrollLeft(page), 0, 'right to left came back to the first page');
}

/** Stories VR8 to VR10: the round ‹ in the bottom line, the reading order once, then how far through the book. */
export async function phoneVerticalFootShowsTheWayAndHowFar(ctx) {
  const page = await verticalBook(ctx, PHONE);
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  const order = await page.waitFor(() => document.querySelector('.vertical-foot .reading-order')?.textContent, { message: 'the reading order, the first time' });
  assert.match(order, /Start here/);
  const named = await page.evaluate(() => document.querySelector('.footline-page')?.textContent);
  assert.equal(named, 'Next page', 'the page button says what it does the first time');
  await page.evaluate(() => document.querySelector('.reading-order-close').click());
  const progress = await page.waitFor(() => document.querySelector('.vertical-foot .book-progress-page')?.textContent, { message: 'how far through the book' });
  assert.match(progress, /^Page 1 of \d+ in the book$/);
  await page.evaluate(() => document.querySelector('.footline-page').click());
  await page.waitFor(() => window.__e2e.scroller().scrollLeft < -100, { message: 'the button turned the page' });
  const after = await page.evaluate(() => ({ button: document.querySelector('.footline-page')?.textContent, label: document.querySelector('.footline-page')?.getAttribute('aria-label') }));
  assert.equal(after.button, '', 'after the first press, the arrow alone');
  assert.equal(after.label, 'Next page');
  await page.reload();
  await page.waitFor(() => document.querySelector('.vertical-foot .book-progress'), { message: 'the reading order is shown once' });
}

/** At the end of a vertical book on a phone the bar says Finished, with no "Next page" beside it (readers finding 11). */
export async function phoneVerticalEndHasNoNextPage(ctx) {
  const page = await verticalBook(ctx, PHONE);
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  const finished = () => page.evaluate(() => document.querySelector('#footline .footline-place')?.textContent === 'Finished');
  for (let i = 0; i < 60 && !(await finished()); i++) {
    await page.evaluate(() => document.querySelector('.footline-page')?.click() ?? document.querySelector('.hl-end-banner:not([hidden])')?.click());
    await page.settled({ atLeast: 150 });
  }
  assert.ok(await finished(), 'reading on reached the end: the bar says Finished');
  assert.equal(await page.evaluate(() => document.querySelector('.footline-page')), null, 'no Next page beside Finished');
}

/** Turns pages with the bottom bar's button or the spread's ‹ until `selector` in the end is whole on screen. */
async function turnTo(page, selector) {
  const shown = () =>
    page.evaluate((sel) => {
      const el = window.__e2e.root().querySelector(sel);
      const box = window.__e2e.scroller().getBoundingClientRect();
      const r = el?.getBoundingClientRect();
      return !!r && r.width > 0 && r.left >= box.left - 1 && r.right <= box.right + 1;
    }, selector);
  for (let i = 0; i < 60 && !(await shown()); i++) {
    await page.evaluate(() => (document.querySelector('.footline-page') ?? document.querySelector('.spread-turn-forward button'))?.click());
    await page.settled({ atLeast: 150 });
  }
  assert.ok(await shown(), `turning pages reached ${selector}`);
  await page.settled({ atLeast: 300 });
}

/** The centres of the end's ornament and of what stands above and below it, in px across the screen. */
const ornamentCentres = (page) =>
  page.evaluate(() => {
    const end = window.__e2e.root().querySelector('.hl-chapter-end');
    const centre = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return Math.round(r.left + r.width / 2);
    };
    return { ornament: centre(end.querySelector('.hl-end-ornament')), title: centre(end.querySelector('.hl-end-title')), fin: end.querySelector('.hl-end-fin') ? centre(end.querySelector('.hl-end-fin')) : null };
  });

/**
 * The end of a vertical book (readers finding 11): no button lies out of reach under the pinned band, as the end
 * scrolls up and down inside its strip; the ornament is centred under "The End"; the reading-order tip, which belongs
 * at the start of the book, is not shown there.
 */
async function bookEndIsWhole(page, scrollEnd) {
  await turnTo(page, '.hl-book-end');
  const centres = await ornamentCentres(page);
  assert.ok(Math.abs(centres.ornament - centres.fin) <= 2 && Math.abs(centres.ornament - centres.title) <= 2, `the ornament centred under The End (${JSON.stringify(centres)})`);
  const across = await page.evaluate(() => window.__e2e.scroller().scrollLeft);
  await scrollEnd();
  await page.waitFor(() => {
    const end = window.__e2e.root().querySelector('.hl-book-end');
    // On a computer the end can fit its strip whole: then there is nothing to scroll.
    return end.scrollTop >= end.scrollHeight - end.clientHeight - 1;
  }, { message: 'the end scrolled to its foot inside its strip' });
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => window.__e2e.scroller().scrollLeft), across, 'scrolling the end turned no page');
  const foot = await page.evaluate(() => {
    const root = window.__e2e.root();
    const band = root.querySelector('.hl-book-end .hl-end-band').getBoundingClientRect();
    const box = window.__e2e.scroller().getBoundingClientRect();
    const last = [...root.querySelectorAll('.hl-book-end .hl-end-open button')].at(-1);
    const r = last.getBoundingClientRect();
    const hit = root.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { name: last.textContent.trim(), bottom: r.bottom, bandTop: band.top, bandBottom: band.bottom, screenBottom: box.bottom, reached: last.contains(hit) };
  });
  assert.ok(foot.bottom <= foot.bandTop + 1 && foot.reached, `"${foot.name}" is whole above the band and takes a press (${JSON.stringify(foot)})`);
  assert.ok(foot.bandBottom <= foot.screenBottom + 1, `the band is whole on screen (${JSON.stringify(foot)})`);
}

export async function phoneVerticalBookEndIsWhole(ctx) {
  const page = await verticalBook(ctx, PHONE);
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  await page.waitFor(() => document.querySelector('.vertical-foot .reading-order'), { message: 'the reading order at the start' });
  await bookEndIsWhole(page, async () => {
    const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.root().querySelector('.hl-book-known')));
    for (let i = 0; i < 3; i++) {
      await page.touch('touchStart', [{ x: at.x, y: at.y + 150 }]);
      for (let step = 1; step <= 10; step++) await page.touch('touchMove', [{ x: at.x, y: at.y + 150 - 40 * step }]);
      await page.touch('touchEnd', []);
      await page.settled({ atLeast: 200 });
    }
  });
  assert.equal(await page.evaluate(() => document.querySelector('.vertical-foot .reading-order')), null, 'no reading-order tip at the end of the book');
  assert.ok(await page.evaluate(() => document.querySelector('.vertical-foot .book-progress')), 'the foot says how far through the book');
}

/** At laptop size the spread turns as far as the book's end, and the wheel over it scrolls the end, not the spread. */
export async function desktopVerticalBookEndIsWhole(ctx) {
  const page = await verticalBook(ctx, DESKTOP);
  await bookEndIsWhole(page, async () => {
    const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.root().querySelector('.hl-book-known')));
    for (let i = 0; i < 4; i++) {
      await page.mouse('mouseWheel', at.x, at.y, { deltaX: 0, deltaY: 200 });
      await page.settled({ atLeast: 100 });
    }
  });
}

/** The end of a chapter in a vertical book: its ornament stands centred over its title, as in a horizontal book. */
export async function phoneVerticalChapterEndOrnamentCentred(ctx) {
  const page = await verticalBook(ctx, PHONE, ctx.books.japaneseChapters);
  await turnTo(page, '.hl-chapter-end .hl-end-title');
  const centres = await ornamentCentres(page);
  assert.ok(Math.abs(centres.ornament - centres.title) <= 2, `the ornament centred over the title (${JSON.stringify(centres)})`);
}

/** Story VR5: in vertical Chinese the Unknown line stands on the column's right, where a line on the left would mean a name. */
export async function verticalChineseUnknownLineOnTheRight(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ zh: 'no' })));
  await page.reload();
  await page.openBook(ctx.books.chineseVertical);
  await page.waitFor(() => getComputedStyle(window.__e2e.scroller()).writingMode === 'vertical-rl', { message: 'the scroller set vertical-rl' });
  const at = await page.waitFor(() => {
    const span = window.__e2e.words().find((s) => s.dataset.level === '0' && s.dataset.name === undefined && s.dataset.grammar === undefined);
    return span && getComputedStyle(span).backgroundPosition.split(',')[0].trim();
  }, { message: 'an unknown word' });
  assert.ok(at.startsWith('100%'), `on the column's right (${at})`);
}

/**
 * On a touch-screen laptop a finger's tap on ‹ after the mouse turns the spread: the keys under the buttons go when a
 * finger is used, and the buttons stay where they are (17 Dec: they moved 13 px down as the finger came down, and a tap
 * near the button's top edge missed it).
 */
export async function desktopSpreadTurnTakesAFingerAfterTheMouse(ctx) {
  const page = await verticalBook(ctx, { width: 1280, height: 800, mobile: false });
  // The reader last used the mouse: a click on the margin below the spread.
  await page.click(640, 790, { pointer: 'mouse' });
  await page.settled({ atLeast: 300 });
  const button = () => page.evaluate(() => document.querySelector('.spread-turn-forward button').getBoundingClientRect().top);
  const top = await button();
  const x = await page.evaluate(() => { const r = document.querySelector('.spread-turn-forward button').getBoundingClientRect(); return r.left + r.width / 2; });
  await page.click(x, top + 4, { pointer: 'touch' });
  await page.waitFor(() => window.__e2e.scroller().scrollLeft < -200, { message: 'the spread turned by the finger' });
  assert.equal(await button(), top, 'the button stays where it was');
  await page.close();
}

/** Story VR11 (after V5): on a computer a two-page spread of about 20 columns in the middle; Contents steps it left. */
export async function desktopVerticalTextIsATwoPageSpread(ctx) {
  const page = await verticalBook(ctx, { width: 1280, height: 800, mobile: false });
  const block = () =>
    page.evaluate(() => {
      const scroller = window.__e2e.scroller();
      const box = scroller.getBoundingClientRect();
      const column = parseFloat(getComputedStyle(window.__e2e.content()).lineHeight);
      return { left: box.left, right: box.right, window: document.documentElement.clientWidth, columns: box.width / column };
    });
  const shut = await block();
  assert.ok(Math.abs(shut.left - (shut.window - shut.right)) <= 1, `the block is in the middle (${shut.left} px left, ${shut.window - shut.right} px right)`);
  assert.ok(Math.abs(shut.columns - 20) < 0.5, `the spread is 20 columns wide (${shut.columns.toFixed(1)})`);
  const rule = await page.waitFor(() => {
    const line = document.querySelector('.hl-spread-rule:not([hidden])');
    return line && line.getBoundingClientRect().left;
  }, { message: 'a line between the two pages' });
  assert.ok(Math.abs(rule - (shut.left + shut.right) / 2) < (shut.right - shut.left) / 6, `the line is near the middle (${rule})`);
  assert.equal(await cutWords(page), 0, 'no column cut');
  const turns = await page.evaluate(() => [...document.querySelectorAll('.spread-turn-button')].map((b) => b.getAttribute('aria-label')));
  assert.deepEqual(turns, ['Next page', 'Previous page'], '‹ at the left turns forward, › at the right goes back');
  await page.evaluate(() => document.querySelector('.spread-turn-forward button').click());
  await page.waitFor(() => window.__e2e.scroller().scrollLeft < -200 && !window.__e2e.scroller().getAnimations().length, { message: 'the spread turned' });
  assert.equal(await cutWords(page), 0, 'no column cut on the next spread');
  await page.evaluate(() => document.querySelector('.spread-turn-back button').click());
  await page.waitFor(() => window.__e2e.scroller().scrollLeft === 0, { message: 'back to the first spread' });

  await page.key('t');
  await page.waitFor(() => document.querySelector('.toc-panel.open'), { message: 'Contents open' });
  const open = await page.waitFor(
    () => {
      const box = window.__e2e.scroller().getBoundingClientRect();
      const column = document.querySelector('.toc-panel.open').getBoundingClientRect();
      return box.right <= column.left && !window.__e2e.scroller().getAnimations().length && { right: box.right, column: column.left };
    },
    { message: 'the block stepped left of the column' },
  );
  assert.ok(open.right <= open.column, `the block ends at ${open.right}, the column starts at ${open.column}`);
  const host = await page.evaluate(() => getComputedStyle(window.__e2e.scroller().querySelector('.book-host')).translate);
  assert.equal(host, 'none', 'the page in the block does not move as well');

  await page.key('Escape');
  await page.waitFor((left) => Math.abs(window.__e2e.scroller().getBoundingClientRect().left - left) < 1, { message: 'the block back in the middle' }, shut.left);
}

/** Story VR11: on a computer the card opens beside its column over the columns read, its edges in the gaps between columns. */
export async function desktopVerticalCardBesideTheColumnInTheGaps(ctx) {
  const page = await verticalBook(ctx, { width: 1280, height: 800, mobile: false });
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'pages' });
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const box = h.scroller().getBoundingClientRect();
    // A word drawn on the page: a span cut by a column's end can have no height of its own.
    const words = h.words().filter((s) => h.inView(s, true) && s.dataset.word && /\p{Script=Han}/u.test(s.textContent) && s.getBoundingClientRect().height > 0);
    words.sort((a, b) => Math.abs(a.getBoundingClientRect().left - (box.left + box.width * 0.45)) - Math.abs(b.getBoundingClientRect().left - (box.left + box.width * 0.45)));
    const r = words[0].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, right: r.right };
  });
  await page.rightClick(word.x, word.y);
  const card = await page.waitFor(() => {
    const c = document.querySelector('.hl-popup[role="dialog"]');
    return c && c.getBoundingClientRect().width > 0 && c.getBoundingClientRect().toJSON();
  }, { message: 'the card' });
  assert.ok(card.left >= word.right, `the card is right of the word, over the columns read (card ${card.left}, word ${word.right})`);
  const cut = await page.evaluate(([l, r]) => window.__e2e.words().flatMap((s) => [...s.getClientRects()]).filter((w) => w.width > 0 && ((w.left < l - 0.5 && w.right > l + 0.5) || (w.left < r - 0.5 && w.right > r + 0.5))).length, [card.left, card.right]);
  assert.equal(cut, 0, 'neither edge of the card cuts a column');
}

export async function verticalMarginTapPagesForward(ctx) {
  const page = await verticalBook(ctx);
  const before = await scrollLeft(page);
  // Vertical columns run to the screen's edges: in the outer 8 % of the reader a tap that is not on a word pages,
  // also beside a column. A point on the left (the side the text runs towards), 4 px or more from every word and
  // within 12 px of one, between the columns.
  const found = await page.evaluate(() => {
    const h = window.__e2e;
    const box = h.scroller().getBoundingClientRect();
    const words = h.words().filter((s) => h.inView(s, true)).flatMap((s) => [...s.getClientRects()]);
    const within = (x, y, d) => words.some((r) => x > r.left - d && x < r.right + d && y > r.top - d && y < r.bottom + d);
    for (let x = box.left + 4; x < box.left + box.width * 0.08; x += 2) {
      for (let y = box.top + 20; y < box.bottom - 20; y += 4) {
        if (!within(x, y, 4) && within(x, y, 12)) return { x, y, at: (x - box.left) / box.width };
      }
    }
    return null;
  });
  assert.ok(found, 'a point in the left 8 % of the reader beside a column and off the words');
  await page.click(found.x, found.y);
  await page.waitFor((b) => window.__e2e.scroller().scrollLeft < b - 100, { timeout: 2000, message: `a tap at (${found.x.toFixed(0)}, ${found.y.toFixed(0)}), ${(found.at * 100).toFixed(1)} % from the reader's left edge, paged forward` }, before);
}

export async function rightToLeftArabic(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  const layout = await page.evaluate(() => {
    const h = window.__e2e;
    const ps = [...h.content().querySelectorAll('p')].slice(0, 4);
    return ps.map((p) => {
      const words = h.words().filter((s) => p.contains(s));
      const first = words[0].getBoundingClientRect();
      const box = p.getBoundingClientRect();
      const style = getComputedStyle(p);
      return { direction: style.direction, textAlign: style.textAlign, firstRight: first.right, pRight: box.right, firstLeft: first.left, pLeft: box.left };
    });
  });
  for (const [i, p] of layout.entries()) {
    assert.equal(p.direction, 'rtl', `paragraph ${i + 1} runs right to left`);
    assert.ok(p.pRight - p.firstRight < 3, `paragraph ${i + 1} starts at its right edge (${(p.pRight - p.firstRight).toFixed(1)} px from it)`);
  }

  const scrollTop = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  const box = await page.evaluate(() => window.__e2e.rect(window.__e2e.scroller()));
  const start = await scrollTop();
  // The right margin is the back margin here: at the top of the only chapter it does nothing.
  await page.click(box.right - 4, box.top + box.height / 2);
  await page.settled({ atLeast: 300 });
  assert.equal(await scrollTop(), start, 'a tap in the right margin does not page forward');
  await page.click(box.left + 4, box.top + box.height / 2);
  const after = await page.waitFor((s) => window.__e2e.scroller().scrollTop > s + 100 && window.__e2e.scroller().scrollTop, { message: 'a tap in the left margin paged forward' }, start);
  assert.ok(after > start);
}

// ─── Sizes between the phone and the desktop (story 23.7) ──────────────

const SIX_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 4, name: 'Almost there', color: 'blue', style: 'highlight' },
  { id: 5, name: 'Tricky', color: 'red', style: 'underline' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/**
 * In the page: whether a bar's controls stay inside its row. A bar must not scroll sideways, none of its buttons may
 * stand beyond the window's edges, and no two may overlap. Returns the complaints, empty when all is well.
 */
function barProblems(selector, controls) {
  const bar = document.querySelector(selector);
  const problems = [];
  if (bar.scrollWidth > bar.clientWidth + 1) problems.push(`scrolls sideways by ${bar.scrollWidth - bar.clientWidth} px`);
  const boxes = [...bar.querySelectorAll(controls)].map((el) => ({ name: (el.getAttribute('aria-label') || el.textContent || el.className).trim().slice(0, 24), r: el.getBoundingClientRect() })).filter((b) => b.r.width > 0 && b.r.height > 0);
  for (const b of boxes) if (b.r.left < -1 || b.r.right > innerWidth + 1) problems.push(`"${b.name}" reaches past the window (${Math.round(b.r.left)} to ${Math.round(b.r.right)} of ${innerWidth})`);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].r;
      const b = boxes[j].r;
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) problems.push(`"${boxes[i].name}" and "${boxes[j].name}" overlap`);
    }
  }
  return problems;
}
const HEAD_PARTS = '.running-head-name';
const FOOT_PARTS = '.footline-place, .footline-bar, .footline-end';

async function assertBars(page, where) {
  const head = await page.evaluate(barProblems, '.running-head', HEAD_PARTS);
  assert.deepEqual(head, [], `${where}: the book's name fits its line`);
  const foot = await page.evaluate(barProblems, '#footline .footline-row', FOOT_PARTS);
  assert.deepEqual(foot, [], `${where}: the footline fits its line`);
}

/** On a phone, the arrow after a book's name is on screen however long the name is, as far from the edge as the name (red team, 27 Dec 2026). */
export async function longBookNameLeavesItsArrow(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const side = await page.evaluate(() => {
    document.querySelector('.running-head-name').textContent = 'Mucho ruido y pocas nueces en la ciudad y otros cuentos '.repeat(3);
    const head = document.querySelector('.running-head').getBoundingClientRect();
    const [name, arrow] = ['.running-head-name', '.running-head-caret'].map((part) => document.querySelector(part).getBoundingClientRect());
    return { beforeName: Math.round(name.left - head.left), afterArrow: Math.round(head.right - arrow.right) };
  });
  assert.ok(side.beforeName > 0 && side.afterArrow >= 16, `the arrow keeps the page's margin beside a long name: ${JSON.stringify(side)}`);
}

/** The book's name and the footline fit, a dialog's close button is on screen, and the definition leaves a third of the page. */
export async function sizesBetweenPhoneAndDesktop(ctx) {
  for (const size of [{ width: 667, height: 375, mobile: true }, { width: 768, height: 1024, mobile: true }]) {
    for (const levels of [3, 6]) {
      const where = `${size.width} × ${size.height}, ${levels} levels`;
      const page = await ctx.newPage(size);
      await page.goto(ctx.appUrl);
      if (levels === 6) {
        await page.evaluate((json) => localStorage.setItem('hilight-levels', json), JSON.stringify(SIX_LEVELS));
        await page.reload();
      }
      await page.waitFor(() => window.__e2e.button('Open a book'), { message: 'the start screen' });
      await page.openBook(ctx.books.spanish);
      await assertBars(page, `${where}, reading`);

      // The word-by-word mode, started from Review: the bars are as when reading, and the popup's moves fit it.
      await page.startStepping();
      await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-moves'), { message: 'the mode on, with its moves' });
      await assertBars(page, `${where}, word by word`);
      const moves = await page.evaluate(() => {
        const popup = window.__e2e.popup().getBoundingClientRect();
        return [...document.querySelectorAll('.hl-popup-moves button')].filter((b) => {
          const r = b.getBoundingClientRect();
          return r.left < popup.left - 1 || r.right > popup.right + 1 || r.width === 0;
        }).map((b) => b.textContent);
      });
      assert.deepEqual(moves, [], `${where}: the popup's moves are inside it`);
      await page.clickButton('Close', { within: '.hl-popup' });
      if (levels === 6) {
        await page.evaluate(() => localStorage.removeItem('hilight-levels'));
        await page.close();
        continue;
      }

      // A dialog's close button, and the dialog itself, are inside the window.
      for (const name of ['Settings', 'Help']) {
        await page.openPlace(name);
        const dialog = await page.waitFor(() => {
          const modal = document.querySelector('.modal[open]');
          if (!modal) return null;
          // Its Close: in the frame's last row, or in the column on a wider screen the footline's (round E).
          const own = modal.querySelector('.frame-last .frame-close');
          const close = own && own.getBoundingClientRect().width > 0 ? own : document.querySelector('#footline [aria-label="Close"]');
          if (!close) return null;
          const c = close.getBoundingClientRect();
          const m = modal.getBoundingClientRect();
          return { close: [c.left, c.top, c.right, c.bottom], modal: [m.left, m.top, m.right, m.bottom], width: innerWidth, height: innerHeight };
        }, { message: `${name} open` });
        assert.ok(dialog.close[0] >= 0 && dialog.close[1] >= 0 && dialog.close[2] <= dialog.width && dialog.close[3] <= dialog.height, `${where}: the close button of ${name} is inside the window (${dialog.close.map(Math.round)})`);
        assert.ok(dialog.modal[1] >= 0 && dialog.modal[3] <= dialog.height + 1, `${where}: ${name} is no taller than the window (${dialog.modal.map(Math.round)})`);
        await page.key('Escape');
        await page.waitFor(() => document.querySelector('.modal[open]') === null, { message: `${name} closed` });
      }

      // The definition (a card from 600 px wide, capped at 60 % of the height) leaves at least a third of the page.
      const target = await page.evaluate(() => {
        const h = window.__e2e;
        const span = h.words().find((s) => h.inView(s) && s.textContent.length >= 4);
        return h.rect(span);
      });
      await page.longPress(target.x, target.y);
      await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the definition popup' });
      await page.settled();
      const popup = await page.evaluate(() => {
        const r = window.__e2e.popup().getBoundingClientRect();
        return { height: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right, window: innerHeight };
      });
      // A phone on its side (fix story S5) has too little room above and below the word: the card stands beside it
      // and may take the full height, leaving the word and the text on its other side in view.
      const beside = target.x < popup.left || target.x > popup.right;
      assert.ok(beside || popup.height <= popup.window * (2 / 3), `${where}: the popup is ${Math.round(popup.height)} of ${popup.window} px tall: a third of the page stays free`);
      assert.ok(popup.top >= 0 && popup.bottom <= popup.window, `${where}: the popup is inside the window`);
      await page.close();
    }
  }
}
