/**
 * Memory over a long session of word-by-word reading (red-team crash list, 21 Dec 2026). long-session.e2e.mjs turns
 * pages, opens panels and definitions; this one is the way most readers use HiLight on a phone: Next word, a level now
 * and then, and two chapters read in turn, for 2,000 words. Measured at the start of the same chapter each time,
 * what the page holds must level off after the first 500 words: a slow leak per word shows as a steady climb.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { FULL_CHAPTERS } from './fixtures/full-book.mjs';
import { openFullReader, PHONE, settle } from './lib/full-reader.mjs';

export const timeouts = { memoryLevelsOffOverLongWordByWordReading: 15 * 60_000 };

const WORDS = 2_000;
/** Two long chapters, read in turn, 250 words at a time. */
const JUMP_EVERY = 250;
const MEASURED = FULL_CHAPTERS[3].title;
const OTHER = FULL_CHAPTERS[9].title;
/** Growth allowed from the first measure (after 500 words, when what is kept for the book is built) to the last. */
const HEAP_GROWTH_MB = 15;
const ELEMENTS_GROWTH = 0.05;

const MB = 2 ** 20;

/** Garbage collected, with the word's panel closed: what the page holds. */
async function holding(page) {
  await page.key('Escape');
  await sleep(300);
  const first = await page.memory();
  await sleep(300);
  const again = await page.memory();
  // The elements in the page and its book, not Chrome's own count of nodes, which holds those of pages parsed and not
  // yet collected (a heap snapshot after 1,200 words found 372 nodes kept after leaving the page, all of them Preact's own).
  const elements = await page.evaluate(() => {
    const count = (root) => [...root.querySelectorAll('*')].reduce((n, el) => n + 1 + (el.shadowRoot ? count(el.shadowRoot) : 0), 0);
    return count(document);
  });
  return { heapMb: Math.round(Math.min(first.usedSize, again.usedSize) / MB), elements };
}

export async function memoryLevelsOffOverLongWordByWordReading(ctx) {
  const page = await openFullReader(ctx, PHONE);
  const samples = [];
  await page.startStepping();
  for (let word = 1; word <= WORDS; word++) {
    await page.key('ArrowRight');
    // A level now and then, as a reader marks what they meet.
    if (word % 7 === 0) await page.key(word % 2 ? '1' : '2');
    if (word % JUMP_EVERY !== 0) continue;
    // To the other chapter: the one before is let go, with its words and marks.
    const [title, measured] = (word / JUMP_EVERY) % 2 ? [OTHER, false] : [MEASURED, true];
    await page.key('Escape');
    await page.openPlace('Contents');
    await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents open' });
    await page.clickButton(title, { within: '#toc-panel', reveal: true });
    await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: `${title} shown`, timeout: 15_000 });
    await settle(page, 600);
    // Measured at the same place each time: the start of the same chapter.
    if (measured) samples.push({ word, ...(await holding(page)) });
    await page.startStepping();
  }
  console.log(`       held at the start of ${MEASURED}, after ${samples.map((s) => `${s.word} words: ${s.heapMb} MB, ${s.elements} elements`).join('; ')}`);
  const [warm, last] = [samples[0], samples.at(-1)];
  assert.ok(last.heapMb - warm.heapMb <= HEAP_GROWTH_MB, `the heap grew ${last.heapMb - warm.heapMb} MB from word ${warm.word} to word ${last.word} (${samples.map((s) => s.heapMb).join(' → ')} MB)`);
  assert.ok(last.elements <= warm.elements * (1 + ELEMENTS_GROWTH), `the page's elements grew from ${warm.elements} to ${last.elements}`);
}
