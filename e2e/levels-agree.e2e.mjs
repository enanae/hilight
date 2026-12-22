/**
 * The level a reader gives a word is the level they see, everywhere and from then on, in every language and by touch,
 * mouse and keyboard (Ane, 22 Dec 2026: "what could be causes that a word shows the wrong level marking? we never want
 * this to happen to a reader"). In each language's starter book, with the real tables of word forms, a reader marks
 * words from the moment the page is shown, and then:
 *
 * - the word pressed shows the level given, on every place of the page where it is printed;
 * - the level is among the saved words;
 * - Vocabulary's rows show the levels that are saved;
 * - after a reload every word of the page shows what it showed before.
 *
 * tests/level-agreement.test.ts plays longer readers without a browser. LEVELS_ONLY=ar,ja takes only those languages;
 * Japanese, Korean and Chinese are read with their language pack where the build has it.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};
export const timeouts = { byTouch: 1_500_000, byMouse: 1_500_000, byKeyboard: 1_500_000, marksMadeBeforeTheLanguagePackStay: 300_000 };

const LANGUAGES = ['ar', 'da', 'de', 'en', 'es', 'fi', 'fr', 'hi', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt', 'ru', 'sv', 'th', 'tr', 'vi', 'zh'];
const ONLY = process.env.LEVELS_ONLY?.split(',') ?? LANGUAGES;
/** Languages that ask for their language pack before the first book. */
const PACKED = new Set(['ja', 'ko', 'zh']);
const PHONE = { width: 375, height: 812, mobile: true };
const LAPTOP = { width: 1280, height: 800, mobile: false };
/** The levels given, one word each: Learning (1) and Known (2). */
const MARKS = [1, 2, 1, 2, 2, 1, 1, 2];
const LEVEL_NAME = { 1: 'Learning', 2: 'Known' };
const settle = (page, ms = 250) => page.settled({ atLeast: ms }).catch(() => {});

async function openStarter(ctx, language, size, answer = 'Download and start reading') {
  const page = await ctx.newPage({ ...size, formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('input[type="file"][accept*=".epub"]'), { message: 'the start page' });
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [new URL(`../public/starters/${language}.epub`, import.meta.url).pathname]);
  if (PACKED.has(language)) await page.clickButton(answer, { within: '.word-list-question', timeout: 20_000 });
  await page.waitForBook({ timeout: 120_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: 'the book ready to read' });
  return page;
}

/** An unmarked word of three letters or more on screen (two where words are short), clear of anything over it: the nth of them. */
const wordToMark = (page, nth) =>
  page.evaluate((n) => {
    const h = window.__e2e;
    const seen = new Set();
    const words = h.words().filter((s) => {
      if (s.dataset.level !== '0' || s.dataset.name !== undefined || s.dataset.skip !== undefined || seen.has(s.dataset.word) || !h.inView(s) || s.textContent.length < 2) return false;
      const b = s.getBoundingClientRect();
      if (!s.contains(h.root().elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))) return false;
      seen.add(s.dataset.word);
      return true;
    });
    const span = words[(n * 7) % Math.max(1, words.length)];
    return span ? { ...h.rect(span), word: span.dataset.word } : null;
  }, nth);

const MARK_BY = {
  async touch(page, target, level) {
    await page.click(target.x, target.y);
    await page.clickButton(LEVEL_NAME[level], { within: '.hl-popup .level-band', partial: true, timeout: 10_000 });
    await settle(page);
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
    return target.word;
  },
  async mouse(page, target, level) {
    // A click gives the first level, a second one the next.
    for (let press = 0; press < level; press++) {
      await page.click(target.x, target.y, { pointer: 'mouse' });
      await page.waitFor((w, l) => window.__e2e.levelsOf(w)[0] === l, { message: `the click gave ${target.word} level ${press + 1}` }, target.word, String(press + 1));
      // Apart: two clicks at once count as one (a double click).
      await settle(page, 600);
    }
    await page.key('Escape');
    return target.word;
  },
  async keyboard(page, _target, level) {
    // Tab starts at the first word, N goes to the next one not known; a word that shows a level already is passed over.
    for (let step = 0; step < 6; step++) {
      const from = await page.evaluate(() => window.__e2e.words().findIndex((s) => s.classList.contains('hl-pressed')));
      await page.key(from < 0 ? 'Tab' : 'n');
      const word = await page.waitFor(
        (i) => {
          const words = window.__e2e.words();
          const at = words.findIndex((s) => s.classList.contains('hl-pressed'));
          return at >= 0 && at !== i && window.__e2e.popup() ? { word: words[at].dataset.word, level: words[at].dataset.level } : null;
        },
        { message: 'the next word' },
        from,
      ).catch(() => null);
      // A short chapter (Thai) has no word left that is not known.
      if (!word) return null;
      if (word.level !== '0') continue;
      await settle(page);
      // The digits are the level buttons in their order: 1 is Unknown.
      await page.key(String(level + 1));
      await settle(page);
      return word.word;
    }
    return null;
  },
};

/** Every word of the page with the levels its places show, but for one the open card reads as another word there. */
const shownLevels = (page) =>
  page.evaluate(() => {
    const shown = {};
    for (const span of window.__e2e.words()) {
      if (span.dataset.follows !== undefined || span.dataset.word === undefined) continue;
      (shown[span.dataset.word] ??= new Set()).add(span.dataset.level);
    }
    return Object.fromEntries(Object.entries(shown).map(([word, levels]) => [word, [...levels].join(' and ')]));
  });

/** The saved words, as they are in the database. */
const savedLevels = (page, language) =>
  page.evaluate(
    (code) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction('words').objectStore('words').getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve(Object.fromEntries(all.result.filter((row) => row.language === code).map((row) => [row.word, row.level])));
          };
        };
      }),
    language,
  );

/** What Vocabulary's rows show, against what is saved. */
async function vocabularyDiffers(page, language) {
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row .vb-row-word'), { message: 'the list', timeout: 20_000 });
  await settle(page, 600);
  const rows = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row[data-key]')].map((row) => [row.dataset.key, Number(row.querySelector('.vb-row-word')?.dataset.level ?? 0)]));
  const saved = await savedLevels(page, language);
  return rows.filter(([word, level]) => saved[word] !== undefined && level !== saved[word]).map(([word, level]) => `Vocabulary shows ${word} at ${level}, saved at ${saved[word]}`);
}

const manyLevels = (shown, when) => Object.entries(shown).filter(([, levels]) => levels.includes(' and ')).map(([word, levels]) => `${when}: ${word} shows ${levels}`);

async function wrongLevels(ctx, language, input) {
  const page = await openStarter(ctx, language, input === 'touch' ? PHONE : LAPTOP);
  const wrong = [];
  /** The marks given: each on a word that showed none, so no later one is for the same word. */
  const given = new Map();
  for (const [i, level] of MARKS.entries()) {
    const target = input === 'keyboard' ? null : await wordToMark(page, i);
    if (!target && input !== 'keyboard') continue;
    const word = await MARK_BY[input](page, target, level);
    const shown = await shownLevels(page);
    wrong.push(...manyLevels(shown, `mark ${i + 1}`));
    if (word && shown[word] !== undefined && shown[word] !== String(level)) wrong.push(`${word} was given ${level}, shows ${shown[word]}`);
    if (word) given.set(word, String(level));
  }
  if (given.size < MARKS.length / 2) wrong.push(`only ${given.size} of ${MARKS.length} words could be marked`);
  await page.key('Escape');
  await settle(page, 1500);
  const before = await shownLevels(page);
  wrong.push(...manyLevels(before, 'before the reload'));
  for (const [word, level] of given) if (before[word] !== undefined && before[word] !== level) wrong.push(`${word} was given ${level}, shows ${before[word]} at the end`);
  const saved = Object.values(await savedLevels(page, language));
  if (saved.length === 0) wrong.push('nothing is saved');

  await page.reload();
  await page.waitForBook({ timeout: 60_000 });
  // The table of word forms comes a moment after the words: what the page comes to rest at counts.
  await settle(page, 2500);
  const after = await shownLevels(page);
  for (const [word, level] of Object.entries(before)) if (after[word] !== undefined && after[word] !== level) wrong.push(`after a reload ${word} shows ${after[word]}, showed ${level}`);
  wrong.push(...(await vocabularyDiffers(page, language)));
  await page.close();
  return wrong;
}

async function inEveryLanguage(ctx, input) {
  const found = [];
  for (const language of LANGUAGES.filter((code) => ONLY.includes(code))) {
    const wrong = await wrongLevels(ctx, language, input).catch((error) => [`stopped: ${error.message.split('\n')[0]}`]);
    console.log(`LEVELS ${language} ${input}: ${wrong.length === 0 ? 'all agree' : wrong.join(' | ')}`);
    found.push(...wrong.map((what) => `${language}: ${what}`));
  }
  assert.deepEqual(found, []);
}

export async function byTouch(ctx) {
  await inEveryLanguage(ctx, 'touch');
}

export async function byMouse(ctx) {
  await inEveryLanguage(ctx, 'mouse');
}

export async function byKeyboard(ctx) {
  await inEveryLanguage(ctx, 'keyboard');
}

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
