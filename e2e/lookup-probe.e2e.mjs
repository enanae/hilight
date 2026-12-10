/**
 * A measuring run, not a test: how long a tapped word takes to show its definition in the low word panel, and how
 * many dictionary requests it sends, with nothing saved yet (cold), with the entry in memory, and after a reload
 * (saved on the device). The German starter book, its answers from the recorded dictionary, each answer held back
 * PROBE_LATENCY ms (default 400, a phone on a mobile network), looking up ahead turned off. Not part of a full run:
 *   node e2e/run.mjs --files=lookup-probe.e2e.mjs
 * Thread "Find what made the app slower today", 10 Dec 2026.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { RecordedDictionary } from './lib/recorded-dictionary.mjs';

export const onlyWhenNamed = true;
export const knownDefects = {};
export const timeouts = { tapToDefinition: 600_000 };

const DICT = new URL('../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;
const GERMAN = new URL('../public/starters/de.epub', import.meta.url).pathname;
const LATENCY = Number(process.env.PROBE_LATENCY ?? 400);

export async function tapToDefinition(ctx) {
  const dictionary = new RecordedDictionary(DICT);
  const answer = dictionary.answerer();
  const log = [];
  const page = await ctx.newPage({ width: 375, height: 812, formTables: 'real' });
  page.answerOutside(async (request) => {
    const url = new URL(request.url);
    if (url.hostname !== 'en.wiktionary.org') return null;
    log.push({ at: Date.now(), url: decodeURIComponent(url.pathname.split('/').pop() + url.search).slice(0, 90) });
    await sleep(LATENCY);
    return answer(request);
  });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(GERMAN, { timeout: 60_000 });
  await page.settled({ atLeast: 3000 });

  async function tap(index) {
    await page.evaluate((i) => window.__e2e.words()[i].scrollIntoView({ block: 'center' }), index);
    await page.settled({ atLeast: 400 });
    const at = await page.evaluate((i) => ({ ...window.__e2e.rect(window.__e2e.words()[i]), word: window.__e2e.words()[i].textContent }), index);
    const from = log.length;
    const start = Date.now();
    await page.click(at.x, at.y);
    let shown = null;
    let panel = null;
    for (let i = 0; i < 400; i++) {
      const state = await page.evaluate(() => ({ panel: !!window.__e2e.popup(), gloss: window.__e2e.popup()?.querySelector('.word-panel-low-gloss:not(.hl-wait-words)')?.textContent || null }));
      if (state.panel && panel === null) panel = Date.now() - start;
      if (state.gloss) {
        shown = Date.now() - start;
        break;
      }
      await sleep(20);
    }
    await sleep(1500);
    const requests = log.slice(from);
    const before = requests.filter((r) => shown !== null && r.at - start <= shown).length;
    const text = await page.evaluate(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss')?.textContent ?? '');
    await page.key('Escape');
    await page.settled({ atLeast: 400 });
    return { word: at.word, text, panel, shown, before, after: requests.length - before, urls: requests.map((r) => `${r.at - start}ms ${r.url}`) };
  }

  // The first place of each different word on the chapter's page, up to ten.
  const WORDS = await page.evaluate(() => {
    const seen = new Set();
    return window.__e2e.words().flatMap((s, i) => (seen.has(s.textContent.toLowerCase()) || seen.add(s.textContent.toLowerCase()) === null ? [] : [i])).slice(0, 10);
  });
  const rows = { cold: [], memory: [], saved: [] };
  for (const index of WORDS) rows.cold.push(await tap(index));
  for (const index of WORDS) rows.memory.push(await tap(index));
  await page.reload();
  await sleep(2000);
  if (!(await page.evaluate(() => window.__e2e.words().length > 0))) await page.clickButton('Continue reading', { timeout: 15_000 });
  await page.waitFor(() => window.__e2e.words().length > 0, { timeout: 60_000, message: 'the book again' });
  await page.settled({ atLeast: 3000 });
  for (const index of WORDS) rows.saved.push(await tap(index));

  for (const [name, list] of Object.entries(rows)) {
    console.log(`\n${name.toUpperCase()}`);
    for (const r of list) console.log(`  ${r.word} (${r.text?.slice(0, 30)}): panel ${r.panel} ms, definition ${r.shown} ms, requests before it ${r.before}, after ${r.after}`);
    const shown = list.map((r) => r.shown ?? 99999).sort((a, b) => a - b);
    const req = list.map((r) => r.before).sort((a, b) => a - b);
    console.log(`MEDIAN ${name}: definition ${shown[Math.floor(shown.length / 2)]} ms, requests before it ${req[Math.floor(req.length / 2)]}, total requests ${list.reduce((n, r) => n + r.before + r.after, 0)}`);
  }
  console.log('\nCOLD REQUESTS');
  for (const r of [...rows.cold, ...rows.saved]) console.log(`  ${r.word}:\n    ${r.urls.join('\n    ')}`);
  if (dictionary.missing.size) console.log(`not recorded: ${[...dictionary.missing].slice(0, 20).join(' | ')}`);
}
