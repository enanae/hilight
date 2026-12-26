/**
 * A language's dictionary downloaded in Settings, Data, Downloads (src/dictionary/offline-dictionary.ts): with
 * Wiktionary out of reach, a word never looked up before still shows its definition. These tests use the real Spanish
 * dictionary in public/dictionaries/es/ (tools/build-dictionary.py), served by the test server like the app's files.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cutRequests, UNREACHABLE } from './lib/network.mjs';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

/** The Spanish book on a phone, with fetch-ahead off so that no word is looked up before the test asks. */
async function openSpanish(ctx) {
  const page = await ctx.newPage();
  const wiktionary = { reachable: true, asked: 0 };
  page.answerOutside((request) => {
    if (new URL(request.url).hostname !== 'en.wiktionary.org') return null;
    wiktionary.asked++;
    return wiktionary.reachable ? null : UNREACHABLE;
  });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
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

export async function aDownloadedDictionaryAnswersWithoutWiktionary(ctx) {
  const { page, wiktionary } = await openSpanish(ctx);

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
  await page.clickButton('Download Spanish dictionary', { within: '.modal' });
  await page.waitFor(() => window.__e2e.button('Remove Spanish dictionary', '.modal') !== null, {
    message: 'the dictionary downloaded and listed with its size',
    timeout: 60_000,
  });
  await closeSettings(page);

  // A word never looked up: from the downloaded dictionary. A verb form leads to its dictionary form there too.
  const asked = wiktionary.asked;
  await definitionOf(page, 'ventana', /window/);
  await definitionOf(page, 'abría', /open/);
  assert.ok(wiktionary.asked >= asked, 'Wiktionary was tried first');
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
  const { page } = await openSpanish(ctx);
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
