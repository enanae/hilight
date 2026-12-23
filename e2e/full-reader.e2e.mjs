/**
 * Real use with a full-size book (Ane, 8 Dec 2026: "these are bugs you should have found"). The other tests open
 * short books with a handful of saved words, so a list never grows past its screen, and a laptop only ever got
 * screenshots. Here a reader with months of use (4,000 saved words, phrases, notes, two months of reading) opens a
 * 17-chapter novel (fixtures/full-book.mjs) at a phone's size and a laptop's, and uses every place the menu opens:
 *
 * - Scroll it, with a finger on a phone and the wheel on a laptop, to its end and back. The part that scrolls must
 *   get most of the height once the reader scrolls (a header that stays put leaves a list half the screen), its last
 *   item must come into view uncovered, and the top must come back on the way up.
 * - Nothing in it is cut short, with a long book's long names and big numbers in it.
 * - Drag every edge that can be dragged, both ways.
 * - Close it, and the book is where it was.
 *
 * The same checks run nightly on the Mac with the rest of the suite (tools/nightly.mjs).
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { closeAll, cutShort, lastItemHidden, LAPTOP, SMALL_LAPTOP, mainScroller, openFullReader, openPlace, PHONE, PLACES, scrollBy, scrollerState, settle } from './lib/full-reader.mjs';

/** A list or page holds more than this many screens: then the reader scrolls it, and it must use the height it has. */
const LONG = 2;
/** The share of a place's height the scrolling part must have once the reader has scrolled down a long list. */
const MOST = 0.6;

export const knownDefects = {};

/**
 * Open a place, scroll it to its end and back, and say what went wrong: the list kept a small share of the height,
 * the end could not be reached or was covered, the top did not come back, something was cut short.
 */
async function placeProblems(page, [name, selector], shot = async () => {}) {
  await openPlace(page, name, selector);
  await shot('open');
  const problems = (await cutShort(page, selector)).map((p) => `on opening: ${p}`);
  let start = await mainScroller(page, selector);
  /**
   * Where the scroller is after a gesture. A sheet pulled up to a full page draws its scroller again: it is found
   * again. Null when the place closed.
   */
  const stateAfter = async (way) => {
    if (await page.evaluate((s) => document.querySelector(s) === null, selector)) {
      problems.push(`closed while scrolling ${way}`);
      return null;
    }
    const state = await scrollerState(page);
    if (state) return state;
    start = (await mainScroller(page, selector)) ?? start;
    return scrollerState(page);
  };
  if (start) {
    const long = start.scrollHeight > LONG * start.clientHeight;
    // Down to the end, a screen at a time, as far as 60 screens (a list of thousands of words is not walked whole).
    let state = await scrollerState(page);
    for (let i = 0; i < 60 && state && !state.atEnd; i++) {
      await scrollBy(page, start, start.clientHeight * 0.9);
      const after = await stateAfter('down');
      if (after && after.scrollTop === state.scrollTop) {
        problems.push(`stopped scrolling at ${after.scrollTop} px of ${start.scrollHeight} px (${start.name})`);
        break;
      }
      state = after;
    }
    if (state) {
      // Most of the height, once scrolled.
      if (long && state.height < MOST * start.placeHeight)
        problems.push(
          `after scrolling, the part that scrolls (${start.name}) has ${state.height} px of the ${start.placeHeight} px the place has (${Math.round((100 * state.height) / start.placeHeight)}%; at least ${MOST * 100}% expected)`,
        );
      if (state.atEnd) {
        const hidden = await lastItemHidden(page);
        if (hidden) problems.push(`at the end: ${hidden}`);
      }
      await shot('scrolled');
      for (const p of await cutShort(page, selector)) problems.push(`after scrolling: ${p}`);
      // And back up to the top, not much further: a long pull down at the top of a sheet closes it, as on an iPhone.
      // A finger moves at least 40 px: a shorter drag is not a scroll.
      for (let i = 0; i < 80 && state && state.scrollTop > 0; i++) {
        await scrollBy(page, start, -Math.max(40, Math.min(state.scrollTop, start.clientHeight * 3)));
        state = await stateAfter('up');
      }
      if (state && state.scrollTop > 0) problems.push(`did not scroll back to the top (${state.scrollTop} px down)`);
      const back = state && (await mainScroller(page, selector));
      if (back && Math.abs(back.height - start.height) > 2)
        problems.push(`back at the top the part that scrolls is ${back.height} px high; it opened ${start.height} px high`);
    }
  }
  await closeAll(page);
  const closed = await page.evaluate((s) => document.querySelector(s) === null, selector);
  if (!closed) problems.push('did not close');
  return problems;
}

async function scrollsWell(ctx, size, place) {
  const page = await openFullReader(ctx, size);
  assert.deepEqual(await placeProblems(page, place), [], `${place[0]} at ${size.width} × ${size.height}`);
}

const placeNamed = (name) => PLACES.find(([n]) => n === name);

export async function phoneVocabularyScrolls(ctx) {
  await scrollsWell(ctx, PHONE, placeNamed('Vocabulary'));
}

export async function phonePracticeScrolls(ctx) {
  await scrollsWell(ctx, PHONE, placeNamed('Practice'));
}

export async function phoneHistoryScrolls(ctx) {
  await scrollsWell(ctx, PHONE, placeNamed('Reading log'));
}

export async function phoneContentsScrolls(ctx) {
  await scrollsWell(ctx, PHONE, placeNamed('Contents'));
}

export async function phoneSettingsScrolls(ctx) {
  await scrollsWell(ctx, PHONE, placeNamed('Settings'));
}

export async function phoneHelpScrolls(ctx) {
  await scrollsWell(ctx, PHONE, placeNamed('Help'));
}

export async function phoneSortScrolls(ctx) {
  await scrollsWell(ctx, PHONE, placeNamed('Sort words'));
}

export async function phoneTextScrolls(ctx) {
  await scrollsWell(ctx, PHONE, placeNamed('Text'));
}

export async function laptopVocabularyScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, placeNamed('Vocabulary'));
}

export async function laptopPracticeScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, placeNamed('Practice'));
}

export async function laptopHistoryScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, placeNamed('Reading log'));
}

export async function laptopContentsScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, placeNamed('Contents'));
}

export async function laptopSettingsScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, placeNamed('Settings'));
}

export async function laptopHelpScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, placeNamed('Help'));
}

export async function laptopSortScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, placeNamed('Sort words'));
}

export async function laptopTextScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, placeNamed('Text'));
}

// ─── The laptop scan ─────────────────────────────────────────────────

/** Screenshots of the scan go here when set (the nightly run sets it), in light, sepia and dark. */
const SHOTS = process.env.HILIGHT_FULL_SHOTS ?? null;
const THEMES = SHOTS ? ['light', 'sepia', 'dark'] : ['light'];

/** Every place at the laptop sizes other than the one above, and a large screen, in every theme when shots are kept. */
const SCAN_SIZES = [
  ['laptop-1280', SMALL_LAPTOP],
  ['laptop-1024', { width: 1024, height: 768, mobile: false }],
  ['desktop-1920', { width: 1920, height: 1080, mobile: false }],
];

/**
 * The laptop scan (Ane, 8 Dec: "let's do the nightly run also on full laptop scan"): each place at each laptop size,
 * scrolled to its end and back, cut-short checked, and in the nightly run photographed at its top and scrolled.
 */
export async function laptopScanEveryPlaceAtEverySize(ctx) {
  const problems = [];
  for (const [label, size] of SCAN_SIZES) {
    const page = await openFullReader(ctx, size);
    for (const theme of THEMES) {
      if (theme !== 'light') {
        await page.evaluate((t) => localStorage.setItem('hilight-theme', t), theme);
        await page.reload();
        await page.waitForBook({ timeout: 30_000 });
        await settle(page, 800);
      }
      for (const place of PLACES) {
        const shot = async (moment) => {
          if (!SHOTS) return;
          mkdirSync(SHOTS, { recursive: true });
          await page.screenshot(join(SHOTS, `${label}-${theme}-${place[0].toLowerCase()}-${moment}.png`));
        };
        // The checks once, in the light theme; the other themes only photographed.
        const found = await placeProblems(page, place, shot);
        if (theme === 'light') problems.push(...found.map((p) => `${label} ${place[0]}: ${p}`));
      }
    }
  }
  assert.deepEqual(problems, [], 'every place at every laptop size');
}

// ─── A word's page in Vocabulary ─────────────────────────────────────

/** Open the first word of the list on its own page (a click beside the word, not on it, which changes its level). */
async function openFirstWordPage(page) {
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row'), { message: 'the list' });
  const row = await page.evaluate(() => {
    const r = document.querySelector('#vocab-panel .vb-row .vb-row-btn').getBoundingClientRect();
    return { x: r.right - 12, y: r.top + r.height / 2 };
  });
  await page.click(row.x, row.y);
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: "the word's page" });
  await settle(page, 600);
}

/** A saved word's own page, scrolled to its end. */
async function wordPageScrolls(ctx, size) {
  const page = await openFullReader(ctx, size);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  // The most frequent word: the longest page, with hundreds of sentences in many chapters.
  await page.clickButton('Most frequent', { within: '#vocab-panel' });
  await settle(page, 600);
  await openFirstWordPage(page);
  // A word's page opens on Define (PR 722, 10 Dec); its long part, the sentences in every chapter, is on Context.
  await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
  await settle(page, 600);
  // The word's page: beside the list on a laptop, in its place on a phone. Its part of the panel is marked to be found.
  await page.evaluate(() => {
    let pane = document.querySelector('#vocab-panel .vt-word-head');
    while (pane.parentElement && pane.parentElement.id !== 'vocab-panel') pane = pane.parentElement;
    pane.dataset.e2eWordPage = '1';
  });
  const problems = (await cutShort(page, '#vocab-panel.open')).map((p) => `on opening: ${p}`);
  const start = await mainScroller(page, '[data-e2e-word-page]');
  if (!start) problems.push("the most frequent word's page has nothing to scroll: is it the word's page?");
  else {
    let state = await scrollerState(page);
    for (let i = 0; i < 20 && !state.atEnd; i++) {
      await scrollBy(page, start, start.clientHeight * 0.9);
      const after = await scrollerState(page);
      if (after.scrollTop === state.scrollTop) break;
      state = after;
    }
    if (!state.atEnd) problems.push(`the word's page did not reach its end: ${state.scrollTop} px down of ${start.scrollHeight} px (${start.name})`);
    else {
      const hidden = await lastItemHidden(page);
      if (hidden) problems.push(`at the end: ${hidden}`);
    }
    for (const p of await cutShort(page, '#vocab-panel.open')) problems.push(`after scrolling: ${p}`);
  }
  assert.deepEqual(problems, [], `a word's page at ${size.width} × ${size.height}`);
}

export async function phoneWordPageScrolls(ctx) {
  await wordPageScrolls(ctx, PHONE);
}

export async function laptopWordPageScrolls(ctx) {
  await wordPageScrolls(ctx, LAPTOP);
}

// ─── Edges that can be dragged ───────────────────────────────────────

/** The edges that can be dragged in what is open: every separator with a size on screen. */
const edges = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[role="separator"], .panel-resizer')]
      .filter((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== 'none')
      .map((el) => {
        const r = el.getBoundingClientRect();
        const panel = el.closest('aside, [role="dialog"], .frame, section') ?? el.parentElement;
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, of: panel.id || panel.className.toString().split(' ')[0], width: Math.round(panel.getBoundingClientRect().width) };
      }),
  );

async function drag(page, from, dx) {
  await page.mouse('mouseMoved', from.x, from.y);
  await page.mouse('mousePressed', from.x, from.y, { button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 10; i++) await page.mouse('mouseMoved', from.x + (dx * i) / 10, from.y, { button: 'left', buttons: 1 });
  await page.mouse('mouseReleased', from.x + dx, from.y, { button: 'left', buttons: 0, clickCount: 1 });
  await settle(page, 300);
}

/**
 * Drag each edge of the open place out by 150 px and back in by 250: a reader who wants more of the list drags it
 * out, one who wants more of the book beside it drags it in. Both must work. With `narrowerThanOpened`, the place
 * opened wider than it has to be (a word's page beside the list), so the drag in must also take it narrower than it
 * opened (Ane, 8 Dec: Vocabulary could not be dragged narrower). Returns what went wrong.
 */
async function dragEachEdge(page, name, { narrowerThanOpened = false } = {}) {
  const problems = [];
  for (const edge of await edges(page)) {
    const widthOf = async () => (await edges(page)).find((e) => e.of === edge.of)?.width ?? 0;
    await drag(page, edge, -150);
    const wider = await widthOf();
    if (wider <= edge.width) problems.push(`${name} (${edge.of}): dragged 150 px out, it stayed ${wider} px (opened at ${edge.width} px)`);
    const moved = (await edges(page)).find((e) => e.of === edge.of) ?? edge;
    await drag(page, moved, 250);
    const narrower = await widthOf();
    if (narrower >= wider) problems.push(`${name} (${edge.of}): dragged 250 px back in, it stayed ${narrower} px`);
    if (narrowerThanOpened && narrower >= edge.width)
      problems.push(`${name} (${edge.of}): dragged 100 px in past where it opened, it is ${narrower} px (opened at ${edge.width} px)`);
  }
  return problems;
}

export async function laptopVocabularyEdgeDragsBothWays(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  assert.ok((await edges(page)).length > 0, 'Vocabulary has an edge to drag on a laptop');
  const problems = await dragEachEdge(page, 'Vocabulary, the list');
  // With a word's page open beside the list.
  await openFirstWordPage(page);
  problems.push(...(await dragEachEdge(page, "Vocabulary, a word's page", { narrowerThanOpened: true })));
  assert.deepEqual(problems, [], 'the edge of Vocabulary');
}

/** Every other place: an edge it has drags both ways too. */
export async function laptopOtherEdgesDragBothWays(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  const problems = [];
  for (const [name, selector] of PLACES.filter(([n]) => n !== 'Vocabulary')) {
    await openPlace(page, name, selector);
    problems.push(...(await dragEachEdge(page, name)));
    await closeAll(page);
  }
  assert.deepEqual(problems, [], 'the edges of every place');
}

// ─── Opening and closing keeps the place ─────────────────────────────

/** The first word at the top of the page and the bottom bar's chapter: where the reader is. */
const place = (page) =>
  page.evaluate(() => {
    const top = window.__e2e.scroller().getBoundingClientRect().top;
    const words = window.__e2e.words();
    const index = words.findIndex((w) => {
      const r = w.getBoundingClientRect();
      return r.height > 0 && r.top + r.height / 2 > top;
    });
    return { index, word: words[index]?.textContent, chapter: document.querySelector('#footline')?.textContent.split('·')[0].trim() };
  });

async function placesKeepTheBookWhereItWas(ctx, size) {
  const page = await openFullReader(ctx, size);
  const before = await place(page);
  const problems = [];
  for (const [name, selector] of PLACES) {
    await openPlace(page, name, selector);
    await closeAll(page);
    const after = await place(page);
    if (after.chapter !== before.chapter || Math.abs(after.index - before.index) > 2)
      problems.push(`after ${name}: the book shows "${after.word}" (word ${after.index}) in ${after.chapter}; before, "${before.word}" (word ${before.index}) in ${before.chapter}`);
  }
  assert.deepEqual(problems, [], 'opening and closing each place leaves the book where it was');
}

export async function phonePlacesKeepTheBookWhereItWas(ctx) {
  await placesKeepTheBookWhereItWas(ctx, PHONE);
}

export async function laptopPlacesKeepTheBookWhereItWas(ctx) {
  await placesKeepTheBookWhereItWas(ctx, LAPTOP);
}

/**
 * Each test restores 4,000 words and walks long lists: longer than the usual 90 s. Two take longer still: the scan of
 * every place, and a finger going 60 screens down the phone's Vocabulary and back up in over 300 swipes (3 to 3.5
 * minutes on a fast computer, over 4 on GitHub's).
 */
const LONGEST = { laptopScanEveryPlaceAtEverySize: 1_800_000, phoneVocabularyScrolls: 600_000 };
export const timeouts = Object.fromEntries(
  [
    ...['phone', 'laptop'].flatMap((size) => PLACES.map(([name]) => `${size}${name}Scrolls`)),
    'phoneWordPageScrolls',
    'laptopScanEveryPlaceAtEverySize',
    'laptopWordPageScrolls',
    'laptopVocabularyEdgeDragsBothWays',
    'laptopOtherEdgesDragBothWays',
    'phonePlacesKeepTheBookWhereItWas',
    'laptopPlacesKeepTheBookWhereItWas',
    'laptopAContentsEntryPressedStaysUnderThePointer',
  ].map((name) => [name, LONGEST[name] ?? 240_000]),
);

/**
 * R21 design A (graham-5): after a restore, every old word said "Learning since 9 Dec, from the 7 Dec backup", as if
 * the reader's November dates were gone. A word from a backup keeps its own date, and its line says that date and no
 * backup (the restore is told once, in Backups).
 */
export async function laptopARestoredWordKeepsItsOwnDate(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await openFirstWordPage(page);
  const seen = await page.waitFor(
    () => {
      const head = document.querySelector('#vocab-panel .vt-word-head');
      const word = head?.querySelector('.vt-word-word .level-mark')?.textContent;
      return word ? { word, line: head.querySelector('.vt-word-marked-by')?.textContent ?? null } : null;
    },
    { message: "the word's page head" },
  );
  const own = await page.evaluate(
    (word) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const request = open.result.transaction('words').objectStore('words').getAll();
          request.onsuccess = () => {
            const row = request.result.find((r) => r.language === 'es' && r.word === word);
            open.result.close();
            resolve(row?.changed ? new Date(row.changed).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : null);
          };
        };
      }),
    seen.word,
  );
  assert.ok(own, `${seen.word} has a date of its own`);
  assert.ok(seen.line, `${seen.word}: a line under the word`);
  assert.ok(!/backup/i.test(seen.line), `no backup on the word: "${seen.line}"`);
  assert.match(seen.line, new RegExp(` since ${own}\\.$`), `${seen.word}: its own date (${own})`);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/restored-word-date.png`);
}

/**
 * A chapter chosen in Contents on a laptop stays under the pointer (style guide 2.1): Contents stays open beside the
 * page, Back to my place comes in above the list and the entry grows a line for its progress. The list was scrolled
 * 4 px further to show that line whole (surprise probe, 10 Dec); a just-pressed entry's place now comes first.
 */
export async function laptopAContentsEntryPressedStaysUnderThePointer(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  await openPlace(page, 'Contents', '#toc-panel.open');
  const entry = () =>
    page.evaluate(() => {
      const link = document.querySelector('[data-e2e-entry]');
      const r = link.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + 20, top: r.top };
    });
  // An entry low in the list, where a line more reaches past the list's foot.
  await page.evaluate(() => {
    const links = [...document.querySelectorAll('#toc-panel .toc-link')].filter((l) => l.getBoundingClientRect().bottom < innerHeight - 60);
    links.at(-1).dataset.e2eEntry = '1';
  });
  const before = await entry();
  await page.click(before.x, before.y);
  await settle(page, 1200);
  const after = await entry();
  assert.ok(Math.abs(after.top - before.top) <= 1, `the entry pressed stays where it was (${before.top} -> ${after.top})`);
}
