/**
 * The safe start screen (index.html, docs/keeping-words-safe.md threat 1): a version of HiLight whose script fails
 * leaves the reader a plain screen, not a blank or endless loading page. "Save my words to a file" saves the words
 * marked before, and once the app's script loads again the app starts as usual with the words still there.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

const shown = () => document.querySelector('#safe-start-screen')?.textContent ?? '';

export async function aScriptThatFailsLeavesAWayToSaveTheWords(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.textContent.length > 4 && s.dataset.level === '0');
    return { word: span.dataset.word, text: span.textContent };
  });
  await page.markWord(word.text, 'Learning');
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" learning` }, word.word);
  await page.settled({ atLeast: 500 });
  assert.equal(await page.evaluate(shown), '', 'no safe start screen while the app works');

  // The next version's main script is broken: the site answers it with something that is not a script.
  const html = readFileSync(join(ctx.buildDir, 'index.html'), 'utf8');
  const main = /<script type="module"[^>]*src="([^"]+)"/.exec(html)[1];
  page.answerWith(new URL(main, ctx.appUrl).pathname, { broken: true });
  // Past the service worker, which would otherwise serve this version's working copy.
  await page.evaluate(async () => {
    for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister();
    for (const key of await caches.keys()) await caches.delete(key);
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#safe-start-screen')?.textContent.includes('HiLight could not start'), { timeout: 8000, message: 'the safe start screen' });
  assert.match(await page.evaluate(shown), /Your words, phrases and places in books are still saved on this device\./);
  // SAFE_START_SHOTS=<dir>: pictures of the screen in light and dark, for a review.
  if (process.env.SAFE_START_SHOTS) {
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => localStorage.setItem('hilight-theme', t), theme);
      await page.reload();
      await page.waitFor(() => document.querySelector('#safe-start-screen'), { timeout: 8000, message: 'the safe start screen' });
      await page.screenshot(join(process.env.SAFE_START_SHOTS, `safe-start-${theme}.png`));
    }
  }

  const downloads = ctx.tempDir('downloads');
  await page.allowDownloads(downloads);
  await page.clickButton('Save my words to a file', { within: '#safe-start-screen' });
  let file = null;
  for (const deadline = Date.now() + 10_000; !file && Date.now() < deadline; await sleep(100)) file = readdirSync(downloads).find((f) => f.endsWith('.json'));
  assert.ok(file, 'the words were saved to a file');
  assert.match(file, /^HiLight words, /, 'a name Backups takes as a backup');
  await sleep(200);
  const saved = JSON.parse(readFileSync(join(downloads, file), 'utf8'));
  assert.equal(saved.app, 'hilight');
  assert.ok(saved.words.some((w) => w.language === 'es' && w.word === word.word && w.level === 1), `"${word.word}" is in the file`);
  assert.ok(Object.keys(saved.storage).length > 0, 'the stored settings are in the file');
  await page.waitFor(() => document.querySelector('#safe-start-screen [data-said]')?.textContent.startsWith('The file “HiLight words'), { message: 'it says where the words are' });

  // The script loads again (a fixed version): the app starts and the word is still learning.
  page.answers.clear();
  await page.clickButton('Try again', { within: '#safe-start-screen' });
  await page.waitForBook();
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" still learning` }, word.word);
  assert.equal(await page.evaluate(shown), '', 'no safe start screen once the app starts');
}

/**
 * The device keeps the last version that started well (src/service-worker.js): when the next version cannot start,
 * its safe start screen offers "Open the previous version", which opens the earlier one with the reader's words, and
 * the earlier version stays in use until a newer one takes over.
 */
export async function aVersionThatCannotStartLeavesTheLastGoodOne(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => navigator.serviceWorker?.controller != null, { timeout: 15_000, message: "version A's worker controls the page" });
  const worker = join(ctx.buildDir, 'sw.js');
  const versionA = readFileSync(worker, 'utf8');
  const cacheA = versionA.match(/hilight-app-[0-9a-f]+/)[0];
  const cacheB = `${cacheA.slice(0, -4)}e0e0`;
  // Version A has started: the page told its worker (main.tsx, after the book from last time is open).
  await page.reload();
  await page.waitForBook();
  await page.waitFor(
    (a) => caches.open('hilight-versions').then((c) => c.match(new URL('versions.json', location.href.replace(/[^/]*$/, '')).href)).then((r) => r?.json()).then((s) => s?.good === a),
    { timeout: 10_000, message: 'version A kept as the one that started well' },
    cacheA,
  );
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.textContent.length > 4 && s.dataset.level === '0');
    return { word: span.dataset.word, text: span.textContent };
  });
  await page.markWord(word.text, 'Learning');
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" learning` }, word.word);
  await page.settled({ atLeast: 500 });

  // Version B comes out, and its main script throws as it starts. Written into the served files, as a deploy would:
  // B's worker stores its page from the site itself.
  const index = join(ctx.buildDir, 'index.html');
  const html = readFileSync(index, 'utf8');
  const broken = join(ctx.buildDir, 'assets', 'broken-start.js');
  try {
    writeFileSync(broken, "throw new Error('version B cannot start');\n");
    writeFileSync(index, html.replace(/(<script type="module"[^>]*src=")[^"]+(")/, '$1./assets/broken-start.js$2'));
    writeFileSync(worker, versionA.replaceAll(cacheA, cacheB));
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await page.clickButton('Reload to update', { timeout: 20_000 });
    await page.waitFor(() => document.querySelector('#safe-start-screen')?.textContent.includes('HiLight could not start'), { timeout: 15_000, message: "version B's safe start screen" });
    assert.ok(await page.evaluate((a) => caches.has(a), cacheA), "version A's files are still on the device");

    await page.clickButton('Open the previous version', { within: '#safe-start-screen', timeout: 5000 });
    await page.waitForBook();
    await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" still learning in version A` }, word.word);
    assert.equal(await page.evaluate(() => document.querySelector('#safe-start-screen')), null, 'version A started');
    // It stays in use: a reload opens version A again, not the broken B.
    await page.reload();
    await page.waitForBook();
    assert.equal(await page.evaluate(() => document.querySelector('#safe-start-screen')), null, 'version A again after a reload');
  } finally {
    writeFileSync(worker, versionA);
    writeFileSync(index, html);
    rmSync(broken, { force: true });
  }
}
