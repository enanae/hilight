/** Levels stay as they were given when a language pack comes into use, and when a book is opened again (lib/levels-agree.mjs). */
import assert from 'node:assert/strict';
import { MARK_BY, MARKS, ONLY, openStarter, PACKED, PHONE, savedLevels, settle, shownLevels, wordToMark } from './lib/levels-agree.mjs';

export const knownDefects = {};
export const timeouts = { marksMadeBeforeTheLanguagePackStay: 300_000, aBookOpenedAgainShowsItsLevelsAtOnce: 600_000 };

/** Korean and Japanese words marked as printed, before the language pack is in use, show their level with it too. */
export async function marksMadeBeforeTheLanguagePackStay(ctx) {
  const found = [];
  for (const language of ['ko', 'ja'].filter((code) => ONLY.includes(code))) {
    const page = await openStarter(ctx, language, PHONE, 'Start without it');
    // The pack has been in use before: the first start moves every saved word, later ones only those marked without it.
    await page.evaluate((code) => localStorage.setItem('hilight-analysers-converted', JSON.stringify([code])), language);
    const printed = new Map();
    for (const [i, level] of MARKS.entries()) {
      const target = await wordToMark(page, i);
      if (!target) continue;
      const text = await page.evaluate((word) => window.__e2e.words().find((s) => s.dataset.word === word).textContent, target.word);
      await MARK_BY.touch(page, target, level);
      printed.set(text, String(level));
    }
    await page.evaluate((code) => localStorage.setItem('hilight-analysers', JSON.stringify({ [code]: 'yes' })), language);
    await page.reload();
    await page.waitForBook({ timeout: 60_000 });
    await page.waitFor(() => localStorage.getItem('hilight-marked-without-pack') === '{}' || null, { timeout: 60_000, message: 'the words marked without the pack gone through' });
    await settle(page, 2500);
    const shown = await page.evaluate((texts) => texts.map((text) => [text, [...new Set(window.__e2e.words(text).map((s) => s.dataset.level))]]), [...printed.keys()]);
    // Printed with an ending the pack takes apart ("책을" is 책 and 을), a word is no longer on the page as a whole.
    const wrong = shown.filter(([text, levels]) => levels.length > 0 && !levels.includes(printed.get(text)));
    console.log(`PACK ${language}: ${JSON.stringify(shown)} given ${JSON.stringify([...printed])}`, JSON.stringify(await savedLevels(page, language)));
    found.push(...wrong.map(([text, levels]) => `${language}: ${text} was given ${printed.get(text)}, shows ${levels}`));
    await page.close();
  }
  assert.deepEqual(found, []);
}

/** Saves these words in the database, for the page to find at its next start. */
const saveWords = (page, rows) =>
  page.evaluate(
    (all) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const change = open.result.transaction('words', 'readwrite');
          for (const row of all) change.objectStore('words').put(row);
          change.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    rows,
  );

/** The languages whose books are opened again: tables of each kind (LEVELS_ONLY takes any without a language pack; all 18 agreed on 24 Dec 2026). */
const REOPENED = process.env.LEVELS_ONLY ? ONLY.filter((code) => !PACKED.has(code)) : ['ar', 'de', 'es', 'nb', 'ru', 'tr'];

/** The device takes its time to read a table of word forms: `window.__letTablesIn()` lets it. */
const HOLD_THE_TABLES = `{
  const letIn = new Promise((resolve) => (window.__letTablesIn = resolve));
  const match = Cache.prototype.match;
  Cache.prototype.match = async function (request, options) {
    if (String(request.url ?? request).includes('.txt.gz')) await letIn;
    return match.call(this, request, options);
  };
}`;

/** Words whose level is another one before the table of word forms is in use than after it. */
async function levelsShownLate(ctx, language) {
  const page = await openStarter(ctx, language, PHONE);
  const words = Object.keys(await shownLevels(page));
  // Learning and Known in turn, on half of the words, each saved as the page has it: with the table, on its dictionary form.
  await saveWords(page, words.filter((_, i) => i % 2 === 0).map((word, i) => ({ language, word, level: 1 + (i % 2) })));
  await page.reload();
  await page.waitForBook({ timeout: 60_000 });
  await page.waitFor((code) => caches.open('hilight-form-tables').then((cache) => cache.match(new URL(`forms/answers.${code}.txt`, document.baseURI).href)).then(Boolean), { message: 'the answers kept for next time', timeout: 20_000 }, language).catch(() => {});
  await settle(page, 1000);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: HOLD_THE_TABLES });
  await page.reload();
  await page.waitForBook({ timeout: 60_000 });
  await settle(page, 600);
  const first = await shownLevels(page);
  await page.evaluate(() => window.__letTablesIn());
  await settle(page, 3000);
  const last = await shownLevels(page);
  await page.close();
  return Object.entries(last).filter(([word, level]) => first[word] !== undefined && first[word] !== level).map(([word, level]) => `${word} shows ${first[word]}, then ${level}`);
}

/**
 * A book opened again shows its words' levels from the start, the ones known by another form too, and not only once the
 * table of word forms is unpacked: "estaba" was underlined as Unknown for 3.5 s on a phone (24 Dec 2026).
 */
export async function aBookOpenedAgainShowsItsLevelsAtOnce(ctx) {
  const wrong = [];
  for (const language of REOPENED) {
    const late = await levelsShownLate(ctx, language);
    console.log(`REOPENED ${language}: ${late.length} words change${late.length > 0 ? `: ${late.slice(0, 5).join(' | ')}` : ''}`);
    wrong.push(...late.map((what) => `${language}: ${what}`));
  }
  assert.deepEqual(wrong, []);
}
