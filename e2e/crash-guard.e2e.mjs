/**
 * After the page is closed while it is on screen, as iOS closes a page that holds too much memory (src/app/crash-guard.ts):
 * the next visit is light and says so; after two in a row, the start page opens instead of the book, with a button
 * to open it again. A reload, or a second tab, is not an unexpected close. The renderer is crashed with DevTools'
 * Page.crash, which, like iOS, lets the page run no more script.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { epub, paragraphs } from './fixtures/books.mjs';
import { longChapters } from './fixtures/long-books.mjs';

export const knownDefects = {};
export const timeouts = {
  aLongKoreanBookGetsFurtherWithEachClose: 600_000,
  marksStayAfterACloseWhileTheKoreanPackRan: 300_000,
  marksStayAfterACloseWhileTheChinesePackRan: 300_000,
  marksStayAfterACloseWhileTheSmallerJapanesePackRan: 300_000,
};

const toast = () => document.querySelector('.action-toast')?.textContent ?? '';

async function crashAndReopen(page, ctx) {
  // The tab can only load again once its process is gone, which takes a while where the system first saves a report.
  const crashed = page.session.once('Inspector.targetCrashed', { timeout: 30_000 });
  // Never answered: the page is gone.
  void page.session.send('Page.crash').catch(() => {});
  await crashed;
  await page.goto(ctx.appUrl);
}

export async function aPageClosedWhileReadingOpensLightThenOnTheStartPage(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 300 });

  // A reload is no unexpected close.
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.settled({ atLeast: 1000 });
  assert.doesNotMatch(await page.evaluate(toast), /closed unexpectedly/, 'nothing said after a reload');

  await crashAndReopen(page, ctx);
  await page.waitForBook({ timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.action-toast')?.textContent.includes('closed unexpectedly') || null, { timeout: 15_000, message: 'the message after the first close' });
  assert.match(await page.evaluate(toast), /HiLight closed unexpectedly\. To use less memory, HiLight has turned off language packs and voices\./);
  assert.match(await page.evaluate(toast), /Turn them back on/);

  await crashAndReopen(page, ctx);
  await page.waitFor(() => document.querySelector('.action-toast')?.textContent.includes('twice') || null, { timeout: 15_000, message: 'the message after the second close' });
  assert.match(await page.evaluate(toast), /HiLight closed unexpectedly twice while you were reading .+\. Your words are saved\./);
  assert.equal(await page.evaluate(() => window.__e2e.words().length), 0, 'the start page, not the book');

  // A message that came up on its own takes no press in its first half second (unasked.ts): read first, as a reader does.
  await page.settled({ atLeast: 600 });
  await page.clickButton('Open the book again');
  await page.waitForBook({ timeout: 30_000 });
}

export async function aSecondTabIsNoUnexpectedClose(ctx) {
  const first = await ctx.newPage();
  await first.goto(ctx.appUrl);
  await first.openBook(ctx.books.spanish);
  await first.settled({ atLeast: 300 });
  const second = await ctx.newPage();
  await second.goto(ctx.appUrl);
  await second.settled({ atLeast: 2000 });
  assert.doesNotMatch(await second.evaluate(toast), /closed unexpectedly/, 'the first tab is still open');
}

/** The big worker this page's tab holds, as crash-guard.ts keeps it. */
const holders = () => Object.values(JSON.parse(localStorage.getItem('hilight-in-use') ?? '{"tabs":{}}').tabs).map((tab) => tab.holder?.kind ?? null);
const packRuns = () => Object.values(JSON.parse(localStorage.getItem('hilight-in-use') ?? '{"tabs":{}}').tabs).some((tab) => tab.holder?.kind === 'pack') || null;

/** The parts of Korean splits kept on the device (kept-splits.ts), and whether the book's dictionary forms are among them. */
async function keptKorean() {
  const cache = await caches.open('hilight-book-splits');
  const parts = (await cache.keys()).filter((request) => /\/ko\/kiwi-[^/]+\/[^/]+\/\d+$/.test(request.url));
  let complete = false;
  for (const request of parts) if ((await (await cache.match(request)).json()).forms === 'all') complete = true;
  return { parts: parts.length, complete };
}

async function koreanReader(ctx) {
  const page = await ctx.newPage();
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    const REST = '/api/rest_v1/page/definition/';
    if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
    const word = decodeURIComponent(url.pathname.slice(REST.length));
    return [200, JSON.stringify({ ko: [{ partOfSpeech: 'Noun', language: 'ko', definitions: [{ definition: `the word ${word}` }] }] })];
  });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  return page;
}

const toasts = () => document.querySelector('.toast-area')?.textContent ?? '';

export async function aCloseWhileTheKoreanPackRunsReopensWithoutIt(ctx) {
  const page = await koreanReader(ctx);
  await page.openBook(new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname);
  // Closed in the book's first split, before any of it was kept: the pack got no further, so it is held back.
  await page.waitFor(packRuns, { message: 'the Korean pack holding the turn', timeout: 30_000 });
  assert.equal((await page.evaluate(keptKorean)).parts, 0, 'nothing of the book kept yet');

  await crashAndReopen(page, ctx);
  await page.waitForBook({ timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.action-toast')?.textContent.includes('closed unexpectedly') || null, { timeout: 15_000, message: 'the message' });
  assert.match(await page.evaluate(toast), /HiLight closed unexpectedly while the Korean language pack was in use\. To use less memory, HiLight has turned the language pack off\./);
  // Reading on starts no pack.
  const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w))));
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  await sleep(3000);
  assert.ok(!(await page.evaluate(holders)).includes('pack'), 'no language pack runs on a light visit');

  await page.key('Escape');
  await page.waitFor(() => [...document.querySelectorAll('.action-toast button')].some((b) => b.textContent.includes('Turn it back on')) || null, { message: 'the offer back' });
  // A message that came up on its own takes no press in its first half second (unasked.ts): read first, as a reader does.
  await page.settled({ atLeast: 600 });
  await page.clickButton('Turn it back on');
  await page.waitFor(packRuns, { message: 'the Korean pack running again', timeout: 60_000 });
}

/**
 * The Korean pack split a book and the reader marked words; later HiLight closed while the pack ran and got no further.
 * The visit after uses the splits kept on the device without starting the pack, so the marked words keep their
 * highlights: split the simpler way, 5 of 5 showed none (22 Dec 2026).
 */
export async function marksStayAfterACloseWhileTheKoreanPackRan(ctx) {
  const page = await koreanReader(ctx);
  await page.openBook(new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname);
  await page.waitFor(`(async () => (await (${keptKorean})()).complete || null)()`, { message: 'the book split and kept', timeout: 120_000 });
  const marked = await page.evaluate(() => [...new Set(window.__e2e.words().filter((w) => window.__e2e.inView(w) && w.dataset.word && w.dataset.word !== w.textContent).map((w) => w.textContent))].slice(0, 5));
  assert.equal(marked.length, 5, 'five words printed other than their dictionary form');
  for (const text of marked) await page.markWord(text, 'Learning');
  await page.key('Escape');
  const levels = () => page.evaluate((texts) => texts.map((text) => window.__e2e.words(text)[0]?.dataset.level ?? '0'), marked);
  const before = await levels();
  assert.ok(before.every((level) => level !== '0'), `marked: ${before}`);

  // Put away as usual, opened again; then closed while the pack holds the turn, with nothing more of a book kept.
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.settled({ atLeast: 1000 });
  await page.evaluate(() => {
    const inUse = JSON.parse(localStorage.getItem('hilight-in-use'));
    for (const tab of Object.values(inUse.tabs)) if (tab.open) tab.holder = { kind: 'pack', language: 'ko' };
    localStorage.setItem('hilight-in-use', JSON.stringify(inUse));
  });
  await crashAndReopen(page, ctx);
  await page.waitForBook({ timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.action-toast')?.textContent.includes('closed unexpectedly') || null, { timeout: 15_000, message: 'the message' });
  await page.settled({ atLeast: 2000 });
  assert.deepEqual(await levels(), before, 'the marked words keep their highlights');
  assert.ok(!(await page.evaluate(holders)).includes('pack'), 'the pack does not start');
}

/**
 * The same for the Chinese pack and the smaller Japanese one (IPADIC), which keep their splits on the device too (23 Dec
 * 2026): without the pack, the browser's own splitting cuts the words otherwise (Chinese) or leaves them as printed
 * (Japanese), and the words marked showed no highlight after a close.
 */
async function marksStayAfterAClose(ctx, { language, settings = {}, book, marked: pick }) {
  const page = await ctx.newPage();
  page.answerOutside((request) => {
    if (!new URL(request.url).hostname.endsWith('wiktionary.org')) return null;
    return request.method === 'OPTIONS' ? [204, ''] : [200, JSON.stringify({ error: { code: 'missingtitle' } })];
  });
  await page.goto(ctx.appUrl);
  await page.evaluate(
    (code, more) => {
      localStorage.setItem('hilight-analysers', JSON.stringify({ [code]: 'yes' }));
      for (const [key, value] of Object.entries(more)) localStorage.setItem(key, value);
    },
    language,
    settings,
  );
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book, { timeout: 30_000 });
  await page.waitFor(
    `(async () => (await (await caches.open('hilight-book-splits')).keys()).some((r) => r.url.includes('/${language}/')) && !document.querySelector('.language-pack-progress, [data-hl-finishing]') && !(${packRuns})() || null)()`,
    { message: 'the book split and kept', timeout: 120_000 },
  );
  const marked = await page.evaluate(`(${pick})()`);
  assert.equal(marked.length, 5, `five words to mark: ${marked}`);
  for (const text of marked) await page.markWord(text, 'Learning');
  await page.key('Escape');
  const levels = () => page.evaluate((texts) => texts.map((text) => window.__e2e.words(text)[0]?.dataset.level ?? '0'), marked);
  const before = await levels();
  assert.ok(before.every((level) => level !== '0'), `marked: ${before}`);

  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.settled({ atLeast: 1000 });
  await page.evaluate((code) => {
    const inUse = JSON.parse(localStorage.getItem('hilight-in-use'));
    for (const tab of Object.values(inUse.tabs)) if (tab.open) tab.holder = { kind: 'pack', language: code };
    localStorage.setItem('hilight-in-use', JSON.stringify(inUse));
  }, language);
  await crashAndReopen(page, ctx);
  await page.waitForBook({ timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.action-toast')?.textContent.includes('closed unexpectedly') || null, { timeout: 15_000, message: 'the message' });
  await page.settled({ atLeast: 2000 });
  assert.deepEqual(await levels(), before, 'the marked words keep their highlights');
  assert.ok(!(await page.evaluate(holders)).includes('pack'), 'the pack does not start');
}

export async function marksStayAfterACloseWhileTheChinesePackRan(ctx) {
  return marksStayAfterAClose(ctx, {
    language: 'zh',
    book: new URL('../public/starters/zh.epub', import.meta.url).pathname,
    // Words of two or more characters, which the browser's splitting cuts otherwise more often than not.
    marked: () => [...new Set(window.__e2e.words().filter((w) => window.__e2e.inView(w) && [...w.textContent].length >= 2).map((w) => w.textContent))].slice(0, 5),
  });
}

export async function marksStayAfterACloseWhileTheSmallerJapanesePackRan(ctx) {
  return marksStayAfterAClose(ctx, {
    language: 'ja',
    settings: { 'hilight-japanese-word-data': 'ipadic' },
    book: new URL('../tests/fixtures/rashomon.epub', import.meta.url).pathname,
    // Verbs and adjectives printed other than their dictionary form (待っていた, 待つ), not grammar words, which take no
    // level, and on one line, so that a tap at the middle of the word lands on it.
    marked: () => [...new Set(window.__e2e.words().filter((w) => window.__e2e.inView(w) && w.getClientRects().length === 1 && /^\p{Script=Han}+\p{Script=Hiragana}+$/u.test(w.textContent) && w.dataset.word && w.dataset.word !== w.textContent).map((w) => w.textContent))].slice(0, 5),
  });
}

/**
 * A long Korean book whose first split is cut short by HiLight closing, again and again: each visit carries on from
 * the parts kept, gets further, and the book opens each time, until it is split whole.
 */
export async function aLongKoreanBookGetsFurtherWithEachClose(ctx) {
  // Every paragraph its own text, so that the split is kept in parts of 1,000 (prepared.ts PART_TEXTS).
  const texts = longChapters('ko').flat().slice(0, 3_200).map((text, i) => `${i + 1}. ${text.replace(/[<>&]/g, ' ')}`);
  const chapters = Array.from({ length: Math.ceil(texts.length / 400) }, (_, i) => texts.slice(i * 400, (i + 1) * 400));
  const path = join(tmpdir(), 'hilight-long-korean-distinct.epub');
  writeFileSync(
    path,
    epub({
      id: 'e2e-long-korean-distinct',
      title: '긴 책',
      author: 'Crash check',
      lang: 'ko',
      toc: chapters.map((_, i) => ({ label: `${i + 1}`, href: `c${i}.xhtml` })),
      sections: chapters.map((chapter, i) => ({ file: `c${i}.xhtml`, title: `${i + 1}`, body: `<h2>${i + 1}</h2>\n${paragraphs(chapter)}` })),
    }),
  );
  const page = await koreanReader(ctx);
  await page.openBook(path);
  let kept = 0;
  const seen = [];
  for (let visit = 1; visit <= 6; visit++) {
    const now = await page.waitFor(`(async () => { const found = await (${keptKorean})(); return found.complete || found.parts > ${kept} ? found : null; })()`, {
      message: `visit ${visit}: more of the book kept`,
      timeout: 180_000,
    });
    seen.push(now.parts);
    if (now.complete) break;
    // Between the book's texts and its dictionary forms the pack can let go of the turn for a moment: a close then is
    // no close while it splits, so the rest is waited for as it is kept.
    if (!(await page.evaluate(packRuns))) break;
    kept = now.parts;
    await crashAndReopen(page, ctx);
    await page.waitForBook({ timeout: 30_000 });
    await page.waitFor(() => (document.querySelector('.toast-area')?.textContent ?? '').includes('carries on from where it stopped') || null, { timeout: 15_000, message: `visit ${visit + 1}: the message` }).catch(async () => {
      throw new Error(`visit ${visit + 1}: no message that HiLight carries on; toasts: ${await page.evaluate(toasts)}`);
    });
    assert.notEqual(await page.evaluate(() => window.__e2e.words().length), 0, `visit ${visit + 1}: the book opens`);
  }
  console.log(`kept parts after each visit: ${seen.join(', ')}`);
  await page.waitFor(`(async () => (await (${keptKorean})()).complete || null)()`, { message: 'the book is split whole in the end', timeout: 180_000 });
  assert.ok(seen.length >= 3, `the book was closed partway at least twice (${seen.join(', ')})`);
}
