/**
 * A long reading session, compressed (safety epic, S12). An iPhone closes a
 * tab that uses too much memory, and a slow leak only shows after an hour of
 * use. The test opens the big book, turns 300 pages, opens and closes the
 * vocabulary panel 100 times, opens 200 definitions and runs a practice
 * session, and compares the JavaScript heap and the DOM nodes at the start
 * and the end (each measured after a garbage collection, with nothing open).
 * Desktop size, mouse and keys, for speed; the memory is the same code's.
 * Takes a few minutes: it runs with the full suite on the Mac.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};
export const timeouts = { memoryStaysFlatOverALongSession: 15 * 60_000 };

const PAGES = 300;
const PANELS = 100;
const DEFINITIONS = 200;
/** The growth allowed over the whole session. */
const HEAP_GROWTH_MB = 20;
const NODES_GROWTH = 0.1;

const MB = 2 ** 20;

async function showBigSection(page) {
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.clickButton('La parte larga', { within: '#toc-panel' });
  await page.waitFor(() => window.__e2e.root().querySelector('#larga') !== null && !window.__e2e.busy() && window.__e2e.words().length > 25_000, {
    timeout: 30_000,
    message: 'the 30,000-word section shown',
  });
}

/** Garbage collected, nothing open: what the page holds. */
async function holding(page) {
  await sleep(500);
  const memory = await page.memory();
  await page.session.send('HeapProfiler.collectGarbage').catch(() => {});
  const again = await page.memory();
  return { heapMb: Math.min(memory.usedSize, again.usedSize) / MB, nodes: Math.min(memory.nodes, again.nodes) };
}

async function turnPages(page, count) {
  for (let i = 0; i < count; i++) {
    const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
    // At the end of the section, back to its top: the pages are turned all the same.
    if (await page.evaluate(() => {
      const s = window.__e2e.scroller();
      return s.scrollTop + s.clientHeight >= s.scrollHeight - 4;
    })) {
      await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
      continue;
    }
    await page.key(' ');
    await page.waitFor((b) => window.__e2e.scroller().scrollTop !== b, { message: `page ${i + 1} turned` }, before);
  }
}

async function openAndCloseThePanel(page, count) {
  for (let i = 0; i < count; i++) {
    await page.openPlace('Vocabulary');
    await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: `the vocabulary panel, time ${i + 1}` });
    await page.key('Escape');
    await page.waitFor(() => !document.querySelector('#vocab-panel.open') && !document.querySelector('#desk'), { message: `the panel closed, time ${i + 1}` });
  }
}

async function openDefinitions(page, count) {
  for (let i = 0; i < count; i++) {
    const word = await page.evaluate((n) => {
      const h = window.__e2e;
      // Not under a tip or notice that stands over the page (the beginner's tip comes after a few lookups).
      const uncovered = (s) => {
        const r = h.rect(s);
        return document.elementFromPoint(r.x, r.y)?.closest('.epub-scroller') != null;
      };
      const shown = h.words().filter((s) => h.inView(s) && s.textContent.length > 3 && uncovered(s));
      const span = shown[n % shown.length];
      return span ? { ...h.rect(span), text: span.textContent } : null;
    }, i);
    assert.ok(word, 'a word on screen');
    await page.longPress(word.x, word.y, { ms: 550 });
    await page.waitFor(() => window.__e2e.popup() !== null, { message: `definition ${i + 1} (${word.text})` });
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: `definition ${i + 1} closed` });
    // Now and then another screen, so that the words differ.
    if (i % 20 === 19) await turnPages(page, 1);
  }
}

async function practise(page) {
  await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the practice start' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a practice session' });
  for (let card = 0; card < 40; card++) {
    if (await page.evaluate(() => document.querySelector('.practice-end-title') !== null)) break;
    await page.key(' ');
    await page.key('2');
    await sleep(150);
  }
  await page.waitFor(() => document.querySelector('.practice-end-title'), { timeout: 10_000, message: 'the end of the session' });
  // Escape at a session's end steps back to Practice's start (PR 1135), and a second Escape closes Practice.
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.practice-end-title'), { message: "back at Practice's start" });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.practice-content:is([open], .practice-column)'), { message: 'practice closed' });
}

/** A few words marked Learning, so that practice has cards. */
async function markSome(page, count) {
  const marked = [];
  while (marked.length < count) {
    const next = await page.evaluate((done) => {
      const h = window.__e2e;
      const span = h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.textContent.length > 3 && !done.includes(s.dataset.word));
      return span ? { ...h.rect(span), word: span.dataset.word } : null;
    }, marked);
    assert.ok(next, 'an unknown word on screen');
    await page.click(next.x, next.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${next.word}" learning` }, next.word);
    marked.push(next.word);
  }
}

export async function memoryStaysFlatOverALongSession(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.large);
  await showBigSection(page);
  await markSome(page, 6);
  // One round of everything first, so that lazy parts of the app are loaded before the start is measured.
  await turnPages(page, 3);
  await openAndCloseThePanel(page, 1);
  await openDefinitions(page, 1);
  await practise(page);
  const start = await holding(page);

  const began = Date.now();
  await turnPages(page, PAGES);
  await openAndCloseThePanel(page, PANELS);
  await openDefinitions(page, DEFINITIONS);
  // Words not practised yet, so that the second session has cards too.
  await markSome(page, 6);
  await practise(page);
  const end = await holding(page);

  ctx.measure('long session | JS heap at the start, after a garbage collection', start.heapMb, 'MB');
  ctx.measure('long session | JS heap at the end', end.heapMb, 'MB');
  ctx.measure('long session | DOM nodes at the start / end', `${start.nodes} / ${end.nodes}`, '');
  ctx.measure('long session | time for the session', (Date.now() - began) / 1000, 's');
  assert.ok(end.heapMb - start.heapMb <= HEAP_GROWTH_MB, `the heap grew ${(end.heapMb - start.heapMb).toFixed(1)} MB (at most ${HEAP_GROWTH_MB})`);
  assert.ok(end.nodes <= start.nodes * (1 + NODES_GROWTH), `DOM nodes went from ${start.nodes} to ${end.nodes} (at most ${Math.round(NODES_GROWTH * 100)}% more)`);
}
