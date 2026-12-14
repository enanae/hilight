/**
 * Definitions ready before the reader asks in Sort (Ane, 14 Dec 2026: "can we prefetch the definitions for the words
 * we are sorting so we don't have to wait so long for each lookup"). Every dictionary answer is held back as on a
 * phone on a mobile network to Wiktionary (LATENCY ms each, a CORS preflight too), and the reader spends a moment on
 * each word, as a reader does. Two places show definitions:
 * - the Not sure cards after the pass: the time from "Show the definition" to the definition;
 * - Give levels, the words a tap marked: the time from a level press to the next word's short definition.
 * Each card's wait is printed as a PROBE line and must be under SHOWN_AT_ONCE_MS: the words are looked up while the
 * reader answers the pass and while they read the card before. No more than AT_ONCE lookups' requests are out together.
 *   node e2e/run.mjs --files=sort-ahead.e2e.mjs
 * PROBE_LATENCY (ms per request, default 600) and PROBE_READ_MS (ms on each card before answering, default 1500).
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

/** A tap changes the level (the settings tests started with before 7 Dec 2026): see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};
export const timeouts = { phoneNotSureCardsShowTheirDefinitionAtOnce: 120_000, phoneGiveLevelsShowsEachDefinitionAtOnce: 120_000 };

const LATENCY = Number(process.env.PROBE_LATENCY ?? 600);
const READ_MS = Number(process.env.PROBE_READ_MS ?? 1500);
/** A card that did not wait for the dictionary: its own work on the phone slowed 4× and the test's polling, well under one request (LATENCY). */
const SHOWN_AT_ONCE_MS = 450;
const REST = '/api/rest_v1/page/definition/';
/** Unknown, New, Seen, Almost, Known: with more than three levels, the words a tap marked wait for their own level (QM4). */
const FIVE = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'New', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Seen', color: 'teal', style: 'highlight' },
  { id: 4, name: 'Almost', color: 'blue', style: 'highlight' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/** Every word has an entry of its own ("meaning of casa"), so that each lookup is one request, held back LATENCY ms. */
function slowDictionary(page) {
  const stats = { requests: 0, running: 0, peak: 0, words: [] };
  page.answerOutside(async (request) => {
    if (new URL(request.url).hostname !== 'en.wiktionary.org') return null;
    if (request.method === 'OPTIONS') {
      await sleep(LATENCY);
      return [204, ''];
    }
    const url = new URL(request.url);
    stats.requests++;
    stats.running++;
    stats.peak = Math.max(stats.peak, stats.running);
    await sleep(LATENCY);
    stats.running--;
    if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
    const word = decodeURIComponent(url.pathname.slice(REST.length));
    stats.words.push(word);
    return [200, JSON.stringify({ es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: `meaning of ${word}` }] }] })];
  });
  return stats;
}

async function openSpanish(ctx, { levels = null, ...options } = {}) {
  const page = await ctx.newPage(options);
  const stats = slowDictionary(page);
  if (levels) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-levels', ${JSON.stringify(JSON.stringify(levels))}); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return { page, stats };
}

/** Wait, polling, until `check` in the page is true; the milliseconds it took from `start`. */
async function msUntil(page, start, check, ...args) {
  for (let i = 0; i < 2000; i++) {
    if (await page.evaluate(check, ...args)) return Date.now() - start;
    await sleep(10);
  }
  return null;
}

function report(ctx, name, waits, stats) {
  const sorted = [...waits].sort((a, b) => a - b);
  const instant = waits.filter((ms) => ms !== null && ms < SHOWN_AT_ONCE_MS).length;
  console.log(`PROBE ${name}: cards ${waits.length}, waits ${waits.join(' ')} ms, median ${sorted[Math.floor(sorted.length / 2)]} ms, worst ${sorted.at(-1)} ms, shown at once ${instant}, requests ${stats.requests}, most at once ${stats.peak}`);
  ctx.measure?.(`sort ahead | ${name}: median wait per card`, sorted[Math.floor(sorted.length / 2)], 'ms');
  ctx.measure?.(`sort ahead | ${name}: worst wait per card`, sorted.at(-1), 'ms');
}

const definitionShown = () => {
  const box = document.querySelector('.sort-definition');
  return box !== null && !box.querySelector('.hl-placeholder') && /meaning of|No definition/.test(box.textContent ?? '');
};

export async function phoneNotSureCardsShowTheirDefinitionAtOnce(ctx) {
  const { page, stats } = await openSpanish(ctx);
  await page.openPlace('Sort words');
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('12');
  await page.clickButton('Sort 12 words', { partial: true });
  // The pass: each word answered Not sure after a short look, as a reader who knows none of them.
  for (let i = 0; i < 12; i++) {
    await page.waitFor(() => /Not sure/.test(document.querySelector('.sort')?.innerText ?? ''), { message: 'a word of the pass' });
    await sleep(600);
    const done = await page.evaluate(() => /Review before saving/.test(document.querySelector('.sort')?.innerText ?? ''));
    if (done) break;
    await page.clickButton('Not sure');
  }
  await page.waitFor(() => /Review before saving/.test(document.querySelector('.sort')?.innerText ?? ''), { message: 'the check' });
  await sleep(800);
  await page.clickButton('Save, then sort', { partial: true });
  // The phone slowed 4×: the lookups ahead must not hold up the card the reader is looking at.
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const waits = [];
  const nextCard = [];
  for (let card = 0; card < 12; card++) {
    const ok = await page.waitFor(() => document.querySelector('.sort-show button') || /words sorted/.test(document.querySelector('.sort')?.innerText ?? ''), { message: 'a Not sure card' });
    if (!ok || (await page.evaluate(() => /words sorted/.test(document.querySelector('.sort')?.innerText ?? '')))) break;
    await sleep(READ_MS);
    const start = Date.now();
    await page.clickButton('Show the definition');
    waits.push(await msUntil(page, start, definitionShown));
    await sleep(400);
    const word = await page.evaluate(() => document.querySelector('.sort-word')?.textContent);
    const pressed = Date.now();
    await page.clickButton('Learning', { within: '.sort-band' });
    nextCard.push(await msUntil(page, pressed, (w) => document.querySelector('.sort-word')?.textContent !== w, word));
  }
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  report(ctx, 'Not sure cards', waits, stats);
  console.log(`PROBE Not sure cards: level press to the next card, slowed 4×: ${nextCard.join(' ')} ms`);
  assert.ok(waits.length >= 5, `at least five Not sure cards (${waits.length})`);
  // Never more requests out at once than the look-ahead's lookups and a card's own.
  assert.ok(stats.peak <= 3, `at most 3 requests at once (${stats.peak})`);
  for (const [i, ms] of waits.entries()) assert.ok(ms !== null && ms < SHOWN_AT_ONCE_MS, `card ${i + 1}: the definition shows at once (${ms} ms)`);
  await page.close();
}

export async function phoneGiveLevelsShowsEachDefinitionAtOnce(ctx) {
  const { page, stats } = await openSpanish(ctx, { gestures: 'ring', levels: FIVE });
  // Words a tap marked New, in a stretch of the page: Sort opens on them as Give levels.
  const words = await page.evaluate(() => {
    const seen = new Set();
    for (const span of window.__e2e.words()) {
      const word = span.dataset.word;
      const box = span.getBoundingClientRect();
      const onScreen = box.top > 80 && box.bottom < window.innerHeight - 200;
      if (onScreen && word && word.length > 3 && span.textContent === word) seen.add(word);
      if (seen.size === 8) break;
    }
    return [...seen];
  });
  for (const word of words) {
    const at = await page.evaluate((w) => window.__e2e.rect(window.__e2e.words().find((s) => s.dataset.word === w)), word);
    await page.click(at.x, at.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `${word} marked New` }, word);
  }
  // Fetch-ahead on the page has had no still moment to look them up: the page was tapped all along.
  await page.openPlace('Sort words');
  await page.clickButton('12');
  await page.clickButton(`Sort ${words.length} words`, { partial: true });
  await page.waitFor(() => document.querySelector('.give-count')?.textContent?.startsWith('1 of'), { message: 'the first card' });
  const glossShown = () => /meaning of|No definition/.test(document.querySelector('.give-gloss')?.textContent ?? '');
  const waits = [await msUntil(page, Date.now(), glossShown)];
  for (let card = 2; card <= words.length; card++) {
    await sleep(READ_MS);
    const start = Date.now();
    await page.clickButton('Seen', { within: '.give-levels' });
    await page.waitFor((n) => document.querySelector('.give-count')?.textContent?.startsWith(`${n} of`), { message: `card ${card}` }, card);
    waits.push(await msUntil(page, start, glossShown));
  }
  report(ctx, 'Give levels', waits, stats);
  assert.ok(stats.peak <= 3, `at most 3 requests at once (${stats.peak})`);
  // The first card is opened as Sort opens; from the second on, each was looked up while the one before was read.
  for (const [i, ms] of waits.slice(1).entries()) assert.ok(ms !== null && ms < SHOWN_AT_ONCE_MS, `card ${i + 2}: the definition shows at once (${ms} ms)`);
  await page.close();
}
