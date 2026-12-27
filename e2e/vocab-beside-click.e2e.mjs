/**
 * With Vocabulary open beside the page on a laptop, a click on a word marks it and finds it in the list (story W5). The
 * list stays on the level filter the reader chose, and the word's row comes into view below the list's title bar and
 * the day's heading, which both stick at the top of the list (red team, 24 Dec 2026: the row sat hidden under the two,
 * and the list turned to the Unknown filter, because it looked for the word before the click's mark was there).
 */
import assert from 'node:assert/strict';
import { SMALL_LAPTOP, mainScroller, openFullReader, openPlace, scrollBy, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

/** An unmarked word of the book in sight, left of Vocabulary, and where it is. */
const unmarkedWordInSight = () => {
  const edge = document.querySelector('#vocab-panel').getBoundingClientRect().left;
  const span = window.__e2e.words().find((s) => {
    const box = s.getBoundingClientRect();
    return box.top > 150 && box.bottom < innerHeight - 150 && box.left > 0 && box.right < edge - 20 && (s.dataset.level ?? '0') === '0';
  });
  if (!span) return null;
  const box = span.getBoundingClientRect();
  return { word: span.dataset.word, x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

/** The word's row in the list and what covers the top of the list. */
const rowInList = (word) => {
  const scroller = document.querySelector('#vocab-panel .vocab-scroll');
  const row = [...scroller.querySelectorAll('.vb-row')].find((r) => r.dataset.key === word);
  // The list's title bar and the heading of the row's own day.
  const heads = [scroller.querySelector(':scope > .vocab-header'), row?.closest('.vt-day')?.querySelector('.vt-day-head')].filter((h) => h && getComputedStyle(h).position === 'sticky');
  const covered = Math.max(scroller.getBoundingClientRect().top, ...heads.map((h) => h.getBoundingClientRect().bottom));
  const box = row?.getBoundingClientRect();
  return {
    found: Boolean(row),
    top: box ? Math.round(box.top) : null,
    bottom: box ? Math.round(box.bottom) : null,
    covered: Math.round(covered),
    listBottom: Math.round(scroller.getBoundingClientRect().bottom),
    all: document.querySelector('#vocab-panel .vt-level-all')?.getAttribute('aria-pressed'),
  };
};

export async function aWordClickedBesideVocabularyIsShownInTheListTheReaderChose(ctx) {
  const page = await openFullReader(ctx, SMALL_LAPTOP);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await settle(page, 800);
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .vt-level-all')?.getAttribute('aria-pressed')), 'true', 'the list shows all words');
  await mainScroller(page, 'body');
  await scrollBy(page, { x: 300, y: 400 }, 3000);
  await settle(page, 500);
  for (let i = 0; i < 2; i++) {
    const word = await page.evaluate(unmarkedWordInSight);
    assert.ok(word, 'an unmarked word in sight');
    await page.click(word.x, word.y);
    await page.waitFor(`document.querySelector('#vocab-panel .vb-row[data-key=${JSON.stringify(JSON.stringify(word.word)).slice(1, -1)}]') || null`, { message: `${word.word} listed` });
    await settle(page, 600);
    const row = await page.evaluate(rowInList, word.word);
    assert.equal(row.all, 'true', `the list still shows all words after clicking ${word.word}`);
    assert.ok(row.top >= row.covered - 1, `${word.word}: its row (${row.top}) is below the headings at the top of the list (${row.covered})`);
    assert.ok(row.bottom <= row.listBottom, `${word.word}: its row is in sight`);
  }
  await page.close();
}
