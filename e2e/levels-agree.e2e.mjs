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
 * Sort and Practice are walked in each language too: the levels given in a sort are the ones saved and shown on the page,
 * and Practice shows each word at its saved level.
 *
 * tests/level-agreement.test.ts plays longer readers without a browser. LEVELS_ONLY=ar,ja takes only those languages;
 * Japanese, Korean and Chinese are read with their language pack where the build has it.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};
export const timeouts = { byTouch: 1_500_000, byMouse: 1_500_000, byKeyboard: 1_500_000, sortAndPracticeAgree: 1_500_000, marksMadeBeforeTheLanguagePackStay: 300_000, aBookOpenedAgainShowsItsLevelsAtOnce: 600_000 };

const LANGUAGES = ['ar', 'da', 'de', 'en', 'es', 'fi', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt', 'ru', 'sv', 'th', 'tr', 'uk', 'vi', 'zh'];
const ONLY = process.env.LEVELS_ONLY?.split(',') ?? LANGUAGES;
/** Languages that ask for their language pack before the first book. */
const PACKED = new Set(['ja', 'ko', 'zh']);
const PHONE = { width: 375, height: 812, mobile: true };
const LAPTOP = { width: 1280, height: 800, mobile: false };
/** The levels given, one word each: Learning (1) and Known (2). */
const MARKS = [1, 2, 1, 2, 2, 1, 1, 2];
const LEVEL_NAME = { 1: 'Learning', 2: 'Known' };
const settle = (page, ms = 250) => page.settled({ atLeast: ms }).catch(() => {});

async function openStarter(ctx, language, size, answer = 'Download and start reading', outside = null) {
  const page = await ctx.newPage({ ...size, formTables: 'real' });
  if (outside) page.answerOutside(outside);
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

async function inEveryLanguage(ctx, input, wrongIn = (language) => wrongLevels(ctx, language, input)) {
  const found = [];
  for (const language of LANGUAGES.filter((code) => ONLY.includes(code))) {
    const wrong = await wrongIn(language).catch((error) => [`stopped: ${error.message.split('\n')[0]}`]);
    console.log(`LEVELS ${language} ${input}: ${wrong.length === 0 ? 'all agree' : wrong.join(' | ')}`);
    found.push(...wrong.map((what) => `${language}: ${what}`));
  }
  assert.deepEqual(found, []);
}

/** A definition for every word looked up, as Practice needs one. */
const definitionsFor = (language) => (request) => {
  const url = new URL(request.url);
  if (!url.hostname.endsWith('wiktionary.org')) return null;
  if (request.method === 'OPTIONS') return [204, ''];
  const REST = '/api/rest_v1/page/definition/';
  if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
  const word = decodeURIComponent(url.pathname.slice(REST.length));
  return [200, JSON.stringify({ [language]: [{ partOfSpeech: 'Noun', language, definitions: [{ definition: `the word ${word}` }] }] })];
};

/** Press the first of these buttons that is there; false when none is. */
const pressFirst = (page, selectors) =>
  page.evaluate((all) => {
    const button = all.map((selector) => [...document.querySelectorAll(selector)].find((b) => !b.disabled && b.getBoundingClientRect().width > 0)).find(Boolean);
    button?.click();
    return Boolean(button);
  }, selectors);

/** A round of Sort, answered Know it and Not sure in turn, each Not sure word then given Learning; returns how many words were given each level. */
async function sortARound(page) {
  await page.openPlace('Sort words');
  await page.clickButton('In the next pages', { partial: true, within: '.sort' }).catch(() => {});
  await page.clickButton('5', { within: '.sort' });
  await page.clickButton('Sort 5 words', { within: '.sort' });
  for (let i = 0; i < 5; i++) {
    await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: `card ${i + 1}` });
    await page.clickButton(i % 2 === 0 ? 'Know it' : 'Not sure', { within: '.sort' });
    await settle(page);
  }
  await page.clickButton('Save, then sort 2', { within: '.sort' });
  for (let i = 0; i < 2; i++) {
    await page.clickButton('Learning', { within: '.sort', timeout: 15_000 });
    await settle(page);
  }
  await page.waitFor(() => document.querySelectorAll('.sort-end-row').length === 5, { message: 'the end of the sort' });
  const end = await page.evaluate(() => [...document.querySelectorAll('.sort-end-level')].map((level) => level.textContent.trim()));
  await page.clickButton('Back to the book', { within: '.sort' });
  await settle(page, 600);
  return { known: end.filter((level) => level === 'Known').length, learning: end.filter((level) => level === 'Learning').length };
}

/** The words of a session of Practice as its end lists them, with the levels they wear there. */
async function practiseToTheEnd(page) {
  await page.openPlace('Practice');
  await page.clickButton('Words due today', { within: '.practice', partial: true, timeout: 15_000 }).catch(() => {});
  await page.clickButton('Start with', { within: '.practice', partial: true });
  for (let press = 0; press < 40; press++) {
    await settle(page);
    if (await page.evaluate(() => document.querySelector('.practice-end-title') !== null)) break;
    await pressFirst(page, ['.practice-show', '.practice-knew', '.practice-actions .btn-primary', '.practice-choice']);
  }
  await page.waitFor(() => document.querySelector('.practice-end'), { message: 'the end of the session' });
  return page.evaluate(() => [...document.querySelectorAll('.practice-end-item [data-level], .step-ladder-chip > [data-level]')].map((word) => [word.dataset.word ?? word.textContent.trim(), Number(word.dataset.level)]));
}

async function wrongInSortAndPractice(ctx, language) {
  const page = await openStarter(ctx, language, PHONE, 'Download and start reading', definitionsFor(language));
  const wrong = [];
  const differs = async (when) => {
    const [shown, saved] = [await shownLevels(page), await savedLevels(page, language)];
    wrong.push(...manyLevels(shown, when), ...Object.entries(saved).filter(([word, level]) => shown[word] !== undefined && shown[word] !== String(level)).map(([word, level]) => `${when}: ${word} is saved at ${level}, shows ${shown[word]}`));
    return Object.entries(saved);
  };
  const given = await sortARound(page);
  if (given.known !== 3 || given.learning !== 2) wrong.push(`the sort's end lists ${given.known} known and ${given.learning} learning, 3 and 2 were given`);
  const saved = await differs('after the sort');
  const at = (level) => saved.filter(([, own]) => own === level).length;
  if (at(2) !== 3 || at(1) !== 2) wrong.push(`the sort saved ${at(2)} known and ${at(1)} learning, 3 and 2 were given`);

  const rows = await practiseToTheEnd(page);
  if (rows.length === 0) wrong.push('Practice listed no words at its end');
  const now = Object.fromEntries(await differs('after Practice'));
  for (const [word, level] of rows) if (now[word] !== level) wrong.push(`Practice shows ${word} at ${level}, saved at ${now[word]}`);
  await page.close();
  return wrong;
}

export async function sortAndPracticeAgree(ctx) {
  await inEveryLanguage(ctx, 'Sort and Practice', (language) => wrongInSortAndPractice(ctx, language));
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
