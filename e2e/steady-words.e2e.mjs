/**
 * Words stay put while the reader steps through a chapter with Next word (Ane, 14 Dec 2026: on her iPhone, words
 * in the Korean starter moved a pixel sideways and back at each step). The cause: each step looked a word up, the
 * Korean language pack answered for it, and the page split the whole chapter again and put every paragraph back as
 * new nodes, which Safari laid out anew. Chrome lays such lines out the same, so these tests watch both what Safari
 * reacts to (a word span or text taken off the page) and where each word on screen sits on its line.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};
export const timeouts = { koreanWordsStayPutWhileStepping: 240_000 };

// 방정환's tales: long pages with many set phrases. The starter's picture-book stories (since #861) are a few lines a page.
const KOREAN = new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname;
const STEPS = 10;

/** Every word has a short entry of its own, so each step shows a definition and looks the next words up. */
function anEntryForEveryWord(language) {
  return (request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    const REST = '/api/rest_v1/page/definition/';
    if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
    const word = decodeURIComponent(url.pathname.slice(REST.length));
    return [200, JSON.stringify({ [language]: [{ partOfSpeech: 'Noun', language, definitions: [{ definition: `the word ${word}` }] }] })];
  };
}

/** In the page: note every word span or text taken out of a paragraph, and where each word on screen sits. */
function watchTheWords() {
  const h = window.__e2e;
  const content = h.content();
  const removed = [];
  new MutationObserver((list) => {
    for (const change of list) {
      if (change.target === content || !content.contains(change.target) || change.target.closest?.('.hl-app-text')) continue;
      for (const node of change.removedNodes) if (node.nodeType === Node.TEXT_NODE || node.classList?.contains('hl-word')) removed.push(node.textContent);
    }
  }).observe(content, { subtree: true, childList: true });
  const places = () => {
    const box = content.getBoundingClientRect();
    const out = new Map();
    for (const word of h.words()) {
      if (!h.inView(word, true)) continue;
      const r = word.getBoundingClientRect();
      out.set(word, { left: r.left - box.left, top: r.top - box.top, width: r.width, text: word.textContent });
    }
    return out;
  };
  let before = places();
  const moved = [];
  const look = () => {
    for (const [word, now] of places()) {
      const was = before.get(word);
      if (was && (Math.abs(now.left - was.left) > 0.2 || Math.abs(now.top - was.top) > 0.2 || Math.abs(now.width - was.width) > 0.2)) {
        moved.push(`${now.text} by ${(now.left - was.left).toFixed(1)} px`);
      }
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
  window.__steady = {
    removed,
    moved,
    again: () => {
      before = places();
    },
  };
}

async function stepAndWatch(page) {
  const first = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w))));
  await page.click(first.x, first.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  await page.settled();
  await page.evaluate(watchTheWords);
  const steps = [];
  for (let i = 0; i < STEPS; i++) {
    await page.evaluate(() => window.__steady.again());
    const word = await page.evaluate(() => window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent);
    await page.clickButton('Next word', { partial: true });
    // Long enough for the next definition, the lookups ahead and an analyser's answer (it is told 300 ms after).
    await sleep(900);
    const { removed, moved } = await page.evaluate(() => ({ removed: window.__steady.removed.splice(0), moved: [...new Set(window.__steady.moved.splice(0))] }));
    if (removed.length > 0 || moved.length > 0) steps.push(`after ${word}: ${removed.length} words or texts put back${moved.length ? `, moved: ${moved.slice(0, 5).join(', ')}` : ''}`);
  }
  assert.deepEqual(steps, [], 'the words of the page stay as they are, where they are, while stepping with Next word');
}

export async function koreanWordsStayPutWhileStepping(ctx) {
  const page = await ctx.newPage({ width: 393, height: 852, motion: true });
  page.answerOutside(anEntryForEveryWord('ko'));
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(KOREAN, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the Korean language pack ready' });
  await page.settled({ atLeast: 800 });
  await stepAndWatch(page);
}

export async function spanishWordsStayPutWhileStepping(ctx) {
  const page = await ctx.newPage({ width: 393, height: 852, motion: true });
  page.answerOutside(anEntryForEveryWord('es'));
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 500 });
  await stepAndWatch(page);
}

/**
 * The line that fills while a chapter's words are marked shows while a book opens, not again and again while the
 * reader reads (Ane, 14 Dec 2026: "flashing thing at the top saying marking words going off every few seconds").
 */
export async function koreanMarkingLineDoesNotComeBackWhileReading(ctx) {
  const page = await ctx.newPage({ width: 393, height: 852, motion: true });
  page.answerOutside(anEntryForEveryWord('ko'));
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(KOREAN, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the Korean language pack ready' });
  await page.settled({ atLeast: 800 });
  await page.evaluate(() => {
    window.__markingShown = 0;
    let shown = false;
    const look = () => {
      const now = document.querySelector('.hl-marking') !== null;
      if (now && !shown) window.__markingShown++;
      shown = now;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  // Reading: a few screens down, a word tapped and a few steps with Next word, then a pause.
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => window.__e2e.scroller().scrollBy(0, 500));
    await sleep(700);
  }
  const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w))));
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  for (let i = 0; i < 5; i++) {
    await sleep(800);
    await page.clickButton('Next word', { partial: true });
  }
  await sleep(4000);
  const shown = await page.evaluate(() => window.__markingShown);
  assert.ok(shown <= 1, `the marking line came back ${shown} times while reading`);
}

/**
 * A phrase opened with Show the whole phrase stays open (Ane, 14 Dec 2026: the button seemed laggy; her first two
 * presses opened the phrase and the panel went back to the word a moment later, when the language pack answered for
 * the phrase and the page was split again).
 */
export async function koreanWholePhraseStaysOpen(ctx) {
  const page = await ctx.newPage({ width: 393, height: 852, motion: true });
  page.answerOutside(anEntryForEveryWord('ko'));
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(KOREAN, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the Korean language pack ready' });
  await page.settled({ atLeast: 800 });
  const first = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w))));
  await page.click(first.x, first.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  // A fixed expression offers Show the whole phrase; a grammar pattern is a card that shows it (pattern panel round, 17 Dec).
  const offer = () => window.__e2e.button('Show the whole phrase', window.__e2e.popup(), true) !== null || !!window.__e2e.popup()?.querySelector('button.pattern-card');
  let tried = 0;
  for (; tried < 80 && !(await page.evaluate(offer)); tried++) {
    await page.clickButton('Next word', { partial: true });
    await sleep(350);
  }
  assert.ok(tried < 80, 'a word of a phrase within 80 words');
  const before = await page.evaluate(() => window.__e2e.popupLabel());
  const pressed = Date.now();
  const card = await page.evaluate(() => {
    const button = window.__e2e.popup()?.querySelector('button.pattern-card');
    return button ? window.__e2e.rect(button) : null;
  });
  if (card) await page.click(card.x, card.y);
  else await page.clickButton('Show the whole phrase', { partial: true });
  await page.waitFor((b) => window.__e2e.popupLabel() !== b, { timeout: 5000, interval: 10, message: 'the phrase open' }, before);
  const ms = Date.now() - pressed;
  ctx.measure('Show the whole phrase, press to phrase shown', ms, 'ms');
  const labels = [];
  for (let i = 0; i < 25; i++) {
    const label = await page.evaluate(() => window.__e2e.popupLabel());
    if (labels.at(-1) !== label) labels.push(label);
    await sleep(100);
  }
  assert.ok(labels.length === 1 && /^Phrase/.test(labels[0] ?? ''), `the phrase opens and stays open (the panel showed ${labels.join(', then ')})`);
  assert.ok(ms < 400, `the phrase shows within 400 ms of the press (took ${ms} ms)`);
}
