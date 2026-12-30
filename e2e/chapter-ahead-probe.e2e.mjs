/**
 * A measuring run, not a test: how long the first words of a new chapter wait for their definitions. A new reader
 * reads a chapter of a starter book, taps its first word and steps on with Next word, then goes on to the next chapter
 * with the button under the text, and does the same there, chapter after chapter. Every dictionary answer (and each
 * CORS preflight) is held back PROBE_LATENCY ms (default 400: a phone on a mobile network). Answers come from the
 * recorded dictionary; a request not recorded is answered from Wiktionary's rendered page (PROBE_RECORD, a copy kept in
 * /tmp unless named), so chapters the recording does not cover still get their real answers.
 *   PROBE_LANGUAGE=ar node e2e/run.mjs --files=chapter-ahead-probe.e2e.mjs
 * PROBE_LANGUAGE (a starter, default ar), PROBE_CHAPTERS (default 5), PROBE_WORDS (words per chapter, default 3),
 * PROBE_READ_MS (how long each definition is read, default 1500), PROBE_LOOK_MS (from the new chapter shown to the
 * first tap, default 800), PROBE_STAY_MS (how long the reader stays at a chapter's end before going on, default 2500).
 * Thread "Speed up definitions in a new chapter", 18 Dec 2026.
 */
import { copyFileSync, existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { RecordedDictionary } from './lib/recorded-dictionary.mjs';

export const onlyWhenNamed = true;
export const knownDefects = {};
export const timeouts = { firstWordsOfEachChapter: 1_200_000 };

const LANGUAGE = process.env.PROBE_LANGUAGE ?? 'ar';
const BOOK = new URL(`../public/starters/${LANGUAGE}.epub`, import.meta.url).pathname;
const SEED = new URL('../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;
const RECORD = process.env.PROBE_RECORD ?? '/tmp/chapter-ahead-wiktionary.json.gz';
const LATENCY = Number(process.env.PROBE_LATENCY ?? 400);
const CHAPTERS = Number(process.env.PROBE_CHAPTERS ?? 5);
const WORDS = Number(process.env.PROBE_WORDS ?? 3);
const READ_MS = Number(process.env.PROBE_READ_MS ?? 1500);
const LOOK_MS = Number(process.env.PROBE_LOOK_MS ?? 800);
const STAY_MS = Number(process.env.PROBE_STAY_MS ?? 2500);
/** Languages whose books ask about a language pack: it is taken here, as the question would stop the run. */
const WITH_A_PACK = ['zh', 'ja', 'ko', 'th'];
const PACK_MS = 180_000;
/**
 * Answer every word with an entry of its own from the definition endpoint (PROBE_EVERY_WORD=1), one request a word: the
 * times then show when words are looked up, the same in every language, without each language's own chain of forms.
 */
const EVERY_WORD = process.env.PROBE_EVERY_WORD === '1';
const REST = '/api/rest_v1/page/definition/';
function madeUpAnswer(request) {
  if (request.method === 'OPTIONS') return [204, ''];
  const url = new URL(request.url);
  if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
  const word = decodeURIComponent(url.pathname.slice(REST.length));
  return [200, JSON.stringify({ [LANGUAGE.split('-')[0]]: [{ partOfSpeech: 'Noun', language: 'Any', definitions: [{ definition: `meaning of ${word}` }] }] })];
}

const gloss = () => window.__e2e.popup()?.querySelector('.word-panel-low-gloss:not(:has(.hl-wait-words))')?.textContent || null;

export async function firstWordsOfEachChapter(ctx) {
  if (!existsSync(RECORD)) copyFileSync(SEED, RECORD);
  const dictionary = new RecordedDictionary(RECORD, { fromRenderedPages: true });
  const answer = dictionary.answerer();
  let requests = 0;
  const log = [];
  const page = await ctx.newPage({ width: 375, height: 812, formTables: 'real' });
  page.answerOutside(async (request) => {
    if (new URL(request.url).hostname !== 'en.wiktionary.org') return null;
    requests++;
    if (process.env.PROBE_LOG) log.push(`${Date.now()} ${request.method} ${decodeURIComponent(new URL(request.url).pathname.split('/').pop() + new URL(request.url).search).slice(0, 100)}`);
    const [answered] = await Promise.all([EVERY_WORD ? madeUpAnswer(request) : answer(request), sleep(LATENCY)]);
    return answered;
  });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  if (WITH_A_PACK.includes(LANGUAGE)) {
    await page.evaluate((language) => localStorage.setItem('hilight-analysers', JSON.stringify({ [language]: 'yes' })), LANGUAGE);
    await page.reload();
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  }
  await page.openBook(BOOK, { timeout: PACK_MS });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: PACK_MS, message: 'the language pack ready' });
  await page.settled({ atLeast: 500 });

  async function untilDefinition(start) {
    for (let i = 0; i < 3000; i++) {
      const text = await page.evaluate(gloss);
      if (text) return { ms: Date.now() - start, text };
      await sleep(10);
    }
    return { ms: null, text: '' };
  }

  const rows = [];
  let goneOn = 0;
  for (let chapter = 0; chapter < CHAPTERS; chapter++) {
    await sleep(LOOK_MS);
    const first = await page.evaluate(() => {
      // A word to stop at, below the book's heading and above the bottom bar.
      const span = window.__e2e.words().find((s) => {
        const r = s.getBoundingClientRect();
        return r.height > 0 && r.top > innerHeight * 0.3 && r.bottom < innerHeight * 0.8 && !s.closest('h1,h2,h3') && !s.matches('[data-level="2"],[data-name],[data-grammar],[data-skip],[data-cont]');
      });
      return span ? { ...window.__e2e.rect(span), word: span.textContent } : null;
    });
    if (!first) break;
    if (process.env.PROBE_LOG && chapter > 0) console.log(log.slice(goneOn).map((l) => '      arrived: ' + l.slice(14)).join('\n'));
    let start = Date.now();
    const from = log.length;
    await page.click(first.x, first.y);
    let shown = await untilDefinition(start);
    if (process.env.PROBE_LOG) console.log(`  tap ${first.word}:\n    ${log.slice(from).map((l) => `${Number(l.split(' ')[0]) - start} ${l.slice(l.indexOf(' ') + 1)}`).join('\n    ')}`);
    const waits = [shown.ms ?? 99999];
    for (let i = 1; i < WORDS; i++) {
      await sleep(READ_MS);
      const next = await page.evaluate(() => !!window.__e2e.button('Next word', document, true));
      if (!next) break;
      start = Date.now();
      await page.nextWord({ timeout: 10_000 });
      shown = await untilDefinition(start);
      waits.push(shown.ms ?? 99999);
    }
    await sleep(READ_MS);
    console.log(`chapter ${chapter + 1}: ${waits.map((ms) => `${ms} ms`).join(', ')}`);
    rows.push(...waits.map((ms, i) => ({ chapter, i, ms })));
    // Close the panel, then go to the chapter's end and stay there a moment, then go on.
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
    await page.evaluate(() => {
      const root = document.querySelector('.epub-scroller > div')?.shadowRoot;
      root?.querySelector('.hl-end-banner')?.scrollIntoView({ block: 'center' });
    });
    const stayFrom = log.length;
    await sleep(STAY_MS);
    if (process.env.PROBE_LOG) console.log(log.slice(stayFrom).map((l) => '      end: ' + l.slice(14)).join('\n'));
    if (process.env.PROBE_LOG) console.log(`  at the chapter's end: ${log.slice(stayFrom).filter((l) => l.includes(' GET ')).length} requests, end on screen ${await page.evaluate(() => { const r = document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector('.hl-banner-row-end')?.getBoundingClientRect(); return r ? [r.top, r.bottom, r.height, innerHeight].map(Math.round).join(',') : 'none'; })}`);
    const firstWords = () => window.__e2e.words().slice(0, 8).map((s) => s.textContent).join(' ');
    const before = await page.evaluate(firstWords);
    const goOn = await page.evaluate(() => {
      const button = document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector('.hl-end-banner');
      if (!button) return null;
      button.scrollIntoView({ block: 'center' });
      return window.__e2e.rect(button);
    });
    if (!goOn) break;
    goneOn = log.length;
    await page.click(goOn.x, goOn.y);
    // A book in one long file (its tales one after another) has no next chapter to go on to here: measured so far.
    const next = await page
      .waitFor((b) => window.__e2e.words().slice(0, 8).map((s) => s.textContent).join(' ') !== b && !window.__e2e.busy(), { timeout: 20_000, message: 'the next chapter' }, before)
      .then(() => true, () => false);
    if (!next) {
      console.log('no next chapter reached');
      break;
    }
  }
  dictionary.save();
  const firsts = rows.filter((r) => r.i === 0).map((r) => r.ms).sort((a, b) => a - b);
  const all = rows.map((r) => r.ms).sort((a, b) => a - b);
  const median = (list) => list[Math.floor(list.length / 2)];
  console.log(
    `PROBE ${LANGUAGE}: first word of a chapter median ${median(firsts)} ms (worst ${firsts.at(-1)}), all words median ${median(all)} ms, shown at once (<150 ms) ${all.filter((ms) => ms < 150).length} of ${all.length}, requests ${requests}`,
  );
}
