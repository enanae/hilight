/**
 * A measuring run, not a test: how long each press of Next word waits for its word's definition, for a reader who
 * steps through a new chapter reading each definition for a moment. The German starter, answers from the recorded
 * dictionary, each answer (and each CORS preflight) held back PROBE_LATENCY ms (default 400: a phone on a mobile
 * network to Wiktionary). PROBE_READ_MS: how long the reader reads each definition (default 1500).
 *   node e2e/run.mjs --files=step-probe.e2e.mjs
 * Thread "Make books load faster", 12 Dec 2026.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { RecordedDictionary } from './lib/recorded-dictionary.mjs';

export const onlyWhenNamed = true;
export const knownDefects = {};
export const timeouts = { stepThroughAChapter: 600_000 };

const DICT = new URL('../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;
const GERMAN = new URL('../public/starters/de.epub', import.meta.url).pathname;
const LATENCY = Number(process.env.PROBE_LATENCY ?? 400);
const READ_MS = Number(process.env.PROBE_READ_MS ?? 1500);
const STEPS = Number(process.env.PROBE_STEPS ?? 15);
/** Wiktionary's own time on a word it has not served lately: up to this many ms more, spread evenly (seeded). */
const SERVER_MS = Number(process.env.PROBE_SERVER_MS ?? 0);
/** The Contents entry of the chapter to step through (PROBE_CHAPTER); the first shown when not given. */
const CHAPTER = process.env.PROBE_CHAPTER ?? '';
/** Answer every word with an entry of its own (PROBE_EVERY_WORD=1), for chapters the recording does not cover. */
const EVERY_WORD = process.env.PROBE_EVERY_WORD === '1';
const REST = '/api/rest_v1/page/definition/';
function madeUpAnswer(request) {
  if (request.method === 'OPTIONS') return [204, ''];
  const url = new URL(request.url);
  if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
  const word = decodeURIComponent(url.pathname.slice(REST.length));
  return [200, JSON.stringify({ de: [{ partOfSpeech: 'Noun', language: 'German', definitions: [{ definition: `meaning of ${word}` }] }] })];
}
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const gloss = () => window.__e2e.popup()?.querySelector('.word-panel-low-gloss:not(.hl-wait-words)')?.textContent || null;

export async function stepThroughAChapter(ctx) {
  const dictionary = new RecordedDictionary(DICT);
  const answer = dictionary.answerer();
  let requests = 0;
  const page = await ctx.newPage({ width: 375, height: 812, formTables: 'real' });
  page.answerOutside(async (request) => {
    if (new URL(request.url).hostname !== 'en.wiktionary.org') return null;
    requests++;
    await sleep(LATENCY + (request.method === 'OPTIONS' ? 0 : random() * SERVER_MS));
    return EVERY_WORD ? madeUpAnswer(request) : answer(request);
  });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(GERMAN, { timeout: 60_000 });
  await page.settled({ atLeast: 500 });
  if (CHAPTER) {
    await page.goToChapter(CHAPTER);
    await page.settled({ atLeast: 500 });
  }

  async function untilDefinition(start) {
    for (let i = 0; i < 1500; i++) {
      const text = await page.evaluate(gloss);
      if (text) return { ms: Date.now() - start, text };
      await sleep(10);
    }
    return { ms: null, text: '' };
  }
  const first = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[0]));
  let start = Date.now();
  await page.click(first.x, first.y);
  const waits = [];
  let shown = await untilDefinition(start);
  console.log(`tap: ${shown.ms} ms`);
  for (let i = 0; i < STEPS; i++) {
    await sleep(READ_MS);
    const word = await page.evaluate(() => window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent?.slice(0, 20));
    start = Date.now();
    await page.clickButton('Next word', { partial: true });
    // Wait for the panel to show another word than before, then for its definition.
    await page.waitFor((before) => window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent?.slice(0, 20) !== before, { timeout: 10_000, message: 'the next word' }, word);
    shown = await untilDefinition(start);
    waits.push(shown.ms ?? 99999);
    console.log(`next ${i + 1}: ${shown.ms} ms  ${shown.text.slice(0, 40)}`);
  }
  const sorted = [...waits].sort((a, b) => a - b);
  const instant = waits.filter((ms) => ms < 150).length;
  console.log(`PROBE steps ${waits.length}, median ${sorted[Math.floor(sorted.length / 2)]} ms, worst ${sorted.at(-1)} ms, shown at once (<150 ms) ${instant}, requests ${requests}`);
  if (dictionary.missing.size) console.log(`not recorded: ${[...dictionary.missing].slice(0, 10).join(' | ')}`);
}
