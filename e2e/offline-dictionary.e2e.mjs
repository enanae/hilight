/**
 * A language's dictionary downloaded in Settings, Data, Downloads (src/dictionary/offline-dictionary.ts): with
 * Wiktionary out of reach, a word never looked up before still shows its definition. These tests use the real Spanish
 * dictionary in public/dictionaries/es/ (tools/build-dictionary.py), served by the test server like the app's files.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { longChapterBook } from './fixtures/long-books.mjs';
import { cutRequests, UNREACHABLE } from './lib/network.mjs';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

/** Chinese words of the made-up book below; the free Chinese book brings definitions of its own. */
const CHINESE_WORDS = [['農民', /farmer|peasant/], ['決定', /decide|decision/]];

/** A short Chinese book that is none of the free ones. */
function chineseBook() {
  const path = join(tmpdir(), 'hilight-offline-zh.epub');
  writeFileSync(path, longChapterBook('zh', 20_000));
  return path;
}

/** The Spanish book (or another) on a phone, with fetch-ahead off so that no word is looked up before the test asks. */
async function openOnPhone(ctx, { book = ctx.books.spanish, settings = {} } = {}) {
  const page = await ctx.newPage();
  const wiktionary = { reachable: true };
  page.answerOutside((request) => {
    if (new URL(request.url).hostname !== 'en.wiktionary.org') return null;
    return wiktionary.reachable ? null : UNREACHABLE;
  });
  await page.goto(ctx.appUrl);
  await page.evaluate((stored) => Object.entries({ 'hilight-fetch-ahead': 'off', ...stored }).forEach(([key, value]) => localStorage.setItem(key, value)), settings);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  return { page, wiktionary };
}

async function closeSettings(page) {
  for (let i = 0; i < 3 && (await page.evaluate(() => document.querySelector('.modal') !== null)); i++) await page.key('Escape');
}

async function definitionOf(page, word, expected) {
  if (await page.evaluate(() => window.__e2e.popup() !== null)) await page.tapOutsidePopup();
  const rect = await page.wordRect(word, 0, { scroll: true });
  assert.ok(rect, `"${word}" is in the book`);
  await page.longPress(rect.x, rect.y);
  return page.waitFor(
    (pattern) => {
      const text = window.__e2e.popup()?.textContent ?? '';
      return new RegExp(pattern).test(text) ? text : null;
    },
    { message: `the word panel shows "${expected.source}" for ${word}`, timeout: 8000 },
    expected.source,
  );
}

/** Press Download for the language's dictionary in the Downloads list, wait for it, and close Settings. */
async function downloadHere(page, language) {
  await page.waitFor((name) => {
    const button = window.__e2e.button(`Download ${name} dictionary`, '.modal');
    button?.scrollIntoView({ block: 'center' });
    return button !== null;
  }, { message: `a Download button for the ${language} dictionary` }, language);
  await page.clickButton(`Download ${language} dictionary`, { within: '.modal' });
  await page.waitFor((name) => window.__e2e.button(`Remove ${name} dictionary`, '.modal') !== null, { message: 'the dictionary downloaded and listed with its size', timeout: 60_000 }, language);
  await closeSettings(page);
}

/**
 * With the dictionary downloaded, a new word waits for no one (Ane, 1 Jan 2027: "even if i download wiktionary i still
 * have to wait"): Wiktionary is in reach here and never answers.
 */
async function answersWhileWiktionaryIsSilent(ctx, page, language, words) {
  await openSettingsAt(page, 'storage');
  await downloadHere(page, language);
  page.holdRequests('en.wiktionary.org');
  for (const [word, expected] of words) {
    const pressed = Date.now();
    await definitionOf(page, word, expected);
    ctx.measure(`downloaded dictionary | press to definition, ${word}`, Date.now() - pressed, 'ms');
  }
}

export async function aDownloadedDictionaryAnswersBeforeWiktionary(ctx) {
  const { page } = await openOnPhone(ctx);
  await answersWhileWiktionaryIsSilent(ctx, page, 'Spanish', [['ventana', /window/], ['abría', /open/]]);
}

/** Chinese with its language pack off, as it also is after HiLight closed unexpectedly: the pack brings definitions of its own. */
export async function aDownloadedDictionaryAnswersInChineseWithoutThePack(ctx) {
  const { page } = await openOnPhone(ctx, { book: chineseBook(), settings: { 'hilight-analysers': JSON.stringify({ zh: 'no' }) } });
  await answersWhileWiktionaryIsSilent(ctx, page, 'Chinese', CHINESE_WORDS);
}

export async function aDownloadedDictionaryAnswersWithoutWiktionary(ctx) {
  const { page, wiktionary } = await openOnPhone(ctx);

  // Before the download: a word with no connection to Wiktionary says so, as it always has.
  wiktionary.reachable = false;
  await definitionOf(page, 'ventana', /Could not reach the dictionary/);
  await page.tapOutsidePopup();

  await openSettingsAt(page, 'storage');
  const row = await page.waitFor(
    () => {
      const button = window.__e2e.button('Download Spanish dictionary', '.modal');
      button?.scrollIntoView({ block: 'center' });
      return button?.closest('.stored-row')?.textContent ?? null;
    },
    { message: 'a Download button for the Spanish dictionary' },
  );
  assert.match(row, /\d+(\.\d)?\sMB.*For looking up words without the internet/);
  await downloadHere(page, 'Spanish');

  // A word never looked up: from the downloaded dictionary. A verb form leads to its dictionary form there too.
  await definitionOf(page, 'ventana', /window/);
  await definitionOf(page, 'abría', /open/);
  await page.close();
}

/**
 * A dictionary downloaded before the site rebuilt it (Arabic and Chinese were rebuilt on 17 Dec 2026, Arabic in a new
 * format): it keeps answering, and opening a book online replaces it with the site's build in the background.
 */
export async function aDictionaryDownloadedBeforeARebuildIsReplaced(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  // An earlier build, stored as a download leaves it: its one part, then its index.
  await page.evaluate(async () => {
    const folder = new URL('dictionaries/es/', location.href).href;
    const text = 'ventana\tNoun\twindow (an earlier build)\n';
    const gzipped = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const cache = await caches.open('hilight-dictionaries');
    await cache.put(`${folder}old000000000.txt.gz`, new Response(gzipped));
    const index = { format: 1, language: 'es', entries: 1, bytes: gzipped.byteLength, parts: [{ first: 'ventana', file: 'old000000000.txt.gz', bytes: gzipped.byteLength }] };
    await cache.put(`${folder}index.json`, new Response(JSON.stringify(index)));
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  const stored = await page.waitFor(
    async () => {
      const folder = new URL('dictionaries/es/', location.href).href;
      const cache = await caches.open('hilight-dictionaries');
      const index = await (await cache.match(`${folder}index.json`))?.json();
      if (!index || index.parts.some((part) => part.file.startsWith('old'))) return null;
      const urls = (await cache.keys()).map((request) => request.url);
      // The app stores the new index first and then removes the parts it does not name.
      if (urls.some((url) => url.includes('old000'))) return null;
      return { parts: index.parts.length, stored: urls.length };
    },
    { message: 'the site’s build of the Spanish dictionary stored, and the earlier one’s part removed', timeout: 60_000 },
  );
  assert.ok(stored.parts > 1, 'the whole dictionary is stored');
  assert.equal(stored.stored, stored.parts + 1, 'every part and the index, nothing else');
  await page.close();
}

/**
 * The connection is lost near the end of the download (25 Dec 2026: everything that had arrived was thrown away): the
 * row says so, and Download fetches only what is missing.
 */
export async function aDictionaryDownloadCutOffGoesOnFromWhereItStopped(ctx) {
  const index = JSON.parse(readFileSync(new URL('../public/dictionaries/es/index.json', import.meta.url), 'utf8'));
  const last = index.parts.at(-1).file;
  const { page } = await openOnPhone(ctx);
  const cut = cutRequests(page, last);
  await openSettingsAt(page, 'storage');
  const pressDownload = async () => {
    await page.waitFor(
      () => {
        const button = window.__e2e.button('Download Spanish dictionary', '.modal');
        button?.scrollIntoView({ block: 'center' });
        return button !== null;
      },
      { message: 'a Download button for the Spanish dictionary' },
    );
    await page.clickButton('Download Spanish dictionary', { within: '.modal' });
  };
  await pressDownload();
  await page.waitFor(() => /Could not download the Spanish dictionary\./.test(document.querySelector('.modal')?.textContent ?? ''), { message: 'the row says that the download failed', timeout: 60_000 });
  const parts = () => page.evaluate(async () => (await (await caches.open('hilight-dictionaries')).keys()).filter(({ url }) => url.endsWith('.txt.gz')).length);
  const kept = await parts();
  assert.ok(kept >= index.parts.length - 4, `what arrived is kept: ${kept} of ${index.parts.length} parts`);

  // Opened again: the row says that a part is there, which can be removed too, and Download goes on from it.
  await page.reload();
  await openSettingsAt(page, 'storage');
  await page.waitFor(() => /Part of it is on this .*Press Download to get the rest/.test(document.querySelector('.modal')?.textContent ?? ''), { message: 'the row says that a part is there' });
  assert.ok(await page.evaluate(() => window.__e2e.button('Remove Spanish dictionary', '.modal') !== null), 'what is there can be removed');

  cut.restore();
  await pressDownload();
  await page.waitFor(() => window.__e2e.button('Remove Spanish dictionary', '.modal') !== null && window.__e2e.button('Download Spanish dictionary', '.modal') === null && !/Downloading/.test(document.querySelector('.modal')?.textContent ?? ''), { message: 'the dictionary downloaded', timeout: 60_000 });
  assert.equal(await parts(), index.parts.length, 'every part is stored');
  await page.close();
}
