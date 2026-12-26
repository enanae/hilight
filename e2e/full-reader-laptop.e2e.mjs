/** A laptop with a full-size book: every place scrolled with the wheel, every edge dragged, and the book where it was (lib/full-reader-walk.mjs). */
import assert from 'node:assert/strict';
import { closeAll, LAPTOP, openFullReader, openPlace, PLACES, settle } from './lib/full-reader.mjs';
import { openFirstWordPage, placesKeepTheBookWhereItWas, scrollsWell, wordPageScrolls } from './lib/full-reader-walk.mjs';

export const knownDefects = {};
/** Each test restores 4,000 words and walks long lists: longer than the usual 90 s. */
const LONG_TEST_MS = 240_000;
export const timeouts = {
  laptopVocabularyScrolls: LONG_TEST_MS,
  laptopPracticeScrolls: LONG_TEST_MS,
  laptopHistoryScrolls: LONG_TEST_MS,
  laptopContentsScrolls: LONG_TEST_MS,
  laptopSettingsScrolls: LONG_TEST_MS,
  laptopHelpScrolls: LONG_TEST_MS,
  laptopSortScrolls: LONG_TEST_MS,
  laptopTextScrolls: LONG_TEST_MS,
  laptopWordPageScrolls: LONG_TEST_MS,
  laptopPlacesKeepTheBookWhereItWas: LONG_TEST_MS,
  laptopVocabularyEdgeDragsBothWays: LONG_TEST_MS,
  laptopOtherEdgesDragBothWays: LONG_TEST_MS,
  laptopAContentsEntryPressedStaysUnderThePointer: LONG_TEST_MS,
};

export async function laptopVocabularyScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, 'Vocabulary');
}

export async function laptopPracticeScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, 'Practice');
}

export async function laptopHistoryScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, 'Reading log');
}

export async function laptopContentsScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, 'Contents');
}

export async function laptopSettingsScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, 'Settings');
}

export async function laptopHelpScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, 'Help');
}

export async function laptopSortScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, 'Sort words');
}

export async function laptopTextScrolls(ctx) {
  await scrollsWell(ctx, LAPTOP, 'Text');
}

export async function laptopWordPageScrolls(ctx) {
  await wordPageScrolls(ctx, LAPTOP);
}

export async function laptopPlacesKeepTheBookWhereItWas(ctx) {
  await placesKeepTheBookWhereItWas(ctx, LAPTOP);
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
