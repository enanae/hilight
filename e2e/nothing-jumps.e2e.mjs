/**
 * What the films of the most used actions showed to flash, jump or go missing for a moment (Ane, 29 Dec 2026: "still
 * quite glitchy ... make sure everything works smoothly"), each looked at in every frame that is drawn.
 */
import assert from 'node:assert/strict';
import { frames, openBook, pause, PHONE } from './lib/drawn-frames.mjs';
import * as marked from './lib/marked-phrase.mjs';

const spread = (values) => Math.max(...values) - Math.min(...values);

/** Opens the word panel on a word at least `top` px down the screen. */
async function openWord(page, top) {
  const at = await page.evaluate((y) => window.__e2e.rect(window.__e2e.words().find((word) => word.getBoundingClientRect().top > y)), top);
  await page.click(at.x, at.y);
  await page.settled({ atLeast: 600 });
}

/** The definition and the lines under it come out from behind the buttons; the word over them is never behind anything. */
export async function phoneWordStaysInSightAsItsDefinitionArrives(ctx) {
  const page = await openBook(ctx, PHONE);
  await openWord(page, 250);
  // How far the word's line is under the panel's edge, and how much of its foot is cut off.
  const look = `() => { const panel = document.querySelector('.hl-popup[role=dialog]'); const moved = getComputedStyle(panel, '::before').transform; const line = panel.querySelector('.word-panel-low-line'); const cut = /inset\\((.*)\\)/.exec(getComputedStyle(line).clipPath)?.[1].split(' ') ?? ['0']; return { under: line.getBoundingClientRect().top - panel.getBoundingClientRect().top - (moved === 'none' ? 0 : new DOMMatrix(moved).m42), cut: parseFloat(cut[2] ?? cut[0]) }; }`;
  const { seen } = await frames(page, look, () =>
    page.evaluate(() => requestAnimationFrame(() => document.querySelector('.word-panel-low-line').insertAdjacentHTML('afterend', '<div class="word-panel-low-parts" style="height: 60px"></div>'))));
  assert.ok(spread(seen.map(({ under }) => under)) < 2, "the word's line goes with the edge");
  assert.ok(Math.max(...seen.map(({ cut }) => cut)) <= 0, 'and none of it is cut off');
}

async function comesInUnderItsOwnTitle(page) {
  // The title that stands still over the page while it slides up: its own, or the list's, drawn as a copy.
  const look = `() => document.querySelector('.card-band')?.innerText.trim() ?? null`;
  const { seen } = await frames(page, look, () => page.clickButton('Open in Vocabulary', { within: '.hl-popup' }));
  assert.equal(await page.evaluate(() => document.querySelector('.vt-word-top') !== null), true, 'the page is open');
  assert.deepEqual(seen.filter((title) => title !== null && title.startsWith('Vocabulary')), [], 'the title of the list is never shown over it');
}

export async function phoneWordPageComesInUnderItsOwnTitle(ctx) {
  const page = await openBook(ctx, PHONE);
  await openWord(page, 250);
  await comesInUnderItsOwnTitle(page);
}

export async function phonePhrasePageComesInUnderItsOwnTitle(ctx) {
  const page = await marked.openBook(ctx, marked.TRANSLATOR, PHONE);
  await marked.markPattern(page);
  await marked.openWord(page, 'volvió');
  await page.settled({ atLeast: 600 });
  await comesInUnderItsOwnTitle(page);
}

/** Marks the first words of the page as being learned, so that there is something to practise. */
async function learnSomeWords(page) {
  await openWord(page, 250);
  for (let i = 0; i < 5; i++) {
    await page.key('2');
    await pause(150);
    await page.clickButton('Next word', { within: '.hl-popup', partial: true });
    await pause(250);
  }
  await page.key('Escape');
  await page.settled({ atLeast: 300 });
}

export async function phonePracticeStandsStill(ctx) {
  const page = await openBook(ctx, PHONE);
  await learnSomeWords(page);
  const rows = `() => { const start = document.querySelector('.practice'); return start && getComputedStyle(start).opacity !== '0' ? start.querySelectorAll('.practice-source').length : null; }`;
  const { seen: counts } = await frames(page, rows, () => page.openPlace('Practice'));
  const shown = new Set(counts.filter((count) => count !== null));
  assert.equal(shown.size, 1, `no row is put in once Practice is seen (${[...shown]} rows)`);

  await page.clickButton('Warm up with', { partial: true });
  await page.waitFor(() => document.querySelector('.practice-show'));
  await page.settled({ atLeast: 300 });
  // Where the word of each card stands, by the word.
  const wordAt = `() => { const word = document.querySelector('.practice-word'); return word && [word.textContent, Math.round(word.getBoundingClientRect().top)]; }`;
  const { seen: places } = await frames(page, wordAt, async () => {
    await page.key(' ');
    await pause(300);
    await page.key('2');
  });
  const byWord = Map.groupBy(places.filter(Boolean), ([word]) => word);
  assert.ok(byWord.size > 1, 'the next card has come');
  for (const [word, at] of byWord) assert.ok(spread(at.map(([, top]) => top)) < 2, `"${word}" stays where it is first shown`);
}
