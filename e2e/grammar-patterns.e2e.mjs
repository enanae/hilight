/**
 * Grammar patterns (src/phrases/grammar-patterns.ts). Ane, 12 Dec 2026: a pattern such as 〜なければならない ("must")
 * is one phrase in any of its forms, with the word it is built around tappable on its own. With E2E_SHOTS=<dir>, it
 * leaves pictures of the panel and the phrase's sheet, for a before-and-after.
 */
import assert from 'node:assert/strict';
import { pointsAlong } from './lib/points.mjs';

export const knownDefects = {};

async function openWithAnalyser(ctx, book, language, options = {}) {
  const page = options.page ?? (await ctx.newPage({ newReaderDefaults: true, ...options }));
  if (!options.page) await page.goto(ctx.appUrl);
  await page.evaluate((lang) => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
    localStorage.setItem('hilight-analysers', JSON.stringify({ [lang]: 'yes' }));
  }, language);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book, { timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: 'the language pack ready' });
  await page.waitForBook();
  return page;
}

async function closePanel(page) {
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => !window.__e2e.popup(), { message: 'the panel closed', timeout: 5_000 });
}

const panelText = (page) => page.evaluate(() => window.__e2e.popup()?.textContent ?? '');

/** The pattern's card in a word's panel (pattern panel round, 17 Dec 2026): its text, and a press on it opens the pattern. */
const cardText = (page) => page.evaluate(() => window.__e2e.popup()?.querySelector('.pattern-card')?.textContent ?? '');
async function openPattern(page) {
  const where = () => page.evaluate(() => {
    const card = window.__e2e.popup()?.querySelector('button.pattern-card');
    return card ? window.__e2e.rect(card) : null;
  });
  // Pressed once it stays put: the panel's top edge follows what the line holds as the lookups arrive.
  let last = null;
  for (let i = 0; i < 60; i++) {
    const now = await where();
    if (now && last && now.x === last.x && now.y === last.y) break;
    last = now ?? last;
    await new Promise((done) => setTimeout(done, 100));
  }
  assert.ok(last, "the pattern's card");
  await page.click(last.x, last.y);
}

export async function phoneTheVerbAPatternEndsInNamesThePatternInItsRowOfEndings(ctx) {
  // The coordinator's screenshot, 17 Dec 2026: 変えなければ of 変えなければならない showed its endings 〜ない + 〜ば
  // ("if not"), not "must". The verb stays its own word (Ane, 12 Dec); the row under it names the pattern its end is.
  const page = await ctx.newPage({ newReaderDefaults: false });
  // 行く with a definition, as a reader online has it: a word without one asks whether it is a name instead.
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (url.hostname !== 'en.wiktionary.org' || request.method !== 'GET' || !url.pathname.startsWith('/api/rest_v1/page/definition/')) return null;
    if (decodeURIComponent(url.pathname.split('/').pop()) !== '行く') return null;
    return [200, JSON.stringify({ ja: [{ partOfSpeech: 'Verb', language: 'Japanese', definitions: [{ definition: 'to go' }] }] })];
  });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes' }));
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.japanesePattern, { timeout: 30_000 });
  await page.waitFor(() => window.__e2e.words('行かなければ').length > 0, { message: 'the page read with the language pack', timeout: 30_000 });
  const verb = await page.wordRect('行かなければ', 0, { scroll: true });
  await page.longPress(verb.x, verb.y);
  await page.waitFor(() => /〜なければならない/.test(window.__e2e.popup()?.querySelector('.word-panel-low-parts')?.textContent ?? ''), { message: 'the row of endings names the pattern', timeout: 10_000 });
  const row = await page.evaluate(() => window.__e2e.popup()?.querySelector('.word-panel-low-parts')?.textContent ?? '');
  assert.match(row, /must/, 'with what it means');
  assert.doesNotMatch(row, /〜ば/, 'not the ending 〜ば, "if", it is written with');
  assert.equal(await cardText(page), '', 'the verb shows its own word, not the pattern');
}

export async function phoneAWordWithNoDefinitionKeepsItsRowOfEndings(ctx) {
  // Coordinator, 17 Dec 2026: the grammar help matters most where the dictionary has nothing. Here no definition
  // arrives for 行く, so the line asks whether 行かなければ is a name, and the row under it still names the pattern.
  const page = await ctx.newPage({ newReaderDefaults: false });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes' }));
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.japanesePattern, { timeout: 30_000 });
  await page.waitFor(() => window.__e2e.words('行かなければ').length > 0, { message: 'the page read with the language pack', timeout: 30_000 });
  const verb = await page.wordRect('行かなければ', 0, { scroll: true });
  await page.longPress(verb.x, verb.y);
  await page.waitFor(() => /No definition was found.|Is it a name/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the line without a definition', timeout: 10_000 });
  await page.waitFor(() => /〜なければならない/.test(window.__e2e.popup()?.querySelector('.word-panel-low-parts')?.textContent ?? ''), { message: 'the row of endings', timeout: 10_000 });
}

export async function phoneAPatternsOwnWordShowsThePatternAndSavesItAsOnePhrase(ctx) {
  const page = await openWithAnalyser(ctx, ctx.books.japanesePattern, 'ja');
  // The verb the pattern is built around keeps its own meaning.
  const verb = await page.wordRect('行かなければ', 0, { scroll: true });
  await page.click(verb.x, verb.y);
  await page.waitFor(() => (window.__e2e.popup()?.textContent ?? '').length > 0, { message: 'the verb panel', timeout: 10_000 });
  // Its row of endings may name the pattern; the line and its card are the verb's own.
  assert.equal(await cardText(page), '', 'the verb shows its own word, not the pattern');
  await closePanel(page);
  const rect = await page.wordRect('ならない', 0, { scroll: true });
  assert.ok(rect, 'ならない is a word of its own, after 行かなければ');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /〜なければならない/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the panel names the pattern', timeout: 10_000 });
  assert.match(await cardText(page), /must/, 'with its definition');
  await openPattern(page);
  await page.waitFor(() => /〜なければならない/.test(window.__e2e.popup()?.textContent ?? '') && !!window.__e2e.button('Unknown', '.hl-popup'), { message: 'the sheet for the pattern', timeout: 10_000 });
  // How many times it is in the book, before it is saved (Ane, 14 Dec: a suggested pattern showed no count).
  await page.waitFor(() => /×\d/.test(document.querySelector('.hl-popup .word-panel-low-times')?.textContent ?? ''), { message: 'the count of the pattern in the book', timeout: 10_000 });
  assert.equal(await page.evaluate(() => document.querySelector('.hl-popup .word-panel-low-times')?.textContent), '×2', 'both of its forms counted');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/ja-pattern-panel.png`);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/ja-pattern-sheet.png`);
  await page.clickButton('Unknown', { within: '.hl-popup' });
  const saved = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open('hilight-phrases');
          open.onsuccess = () => {
            const db = open.result;
            const store = db.transaction(db.objectStoreNames[0]).objectStore(db.objectStoreNames[0]);
            const all = store.getAll();
            all.onsuccess = () => resolve(all.result.map((row) => [row.text, row.id]));
          };
          open.onerror = () => resolve([]);
        }),
    );
  let rows = [];
  for (let tries = 0; tries < 20 && rows.length === 0; tries++) {
    rows = await saved();
    if (rows.length === 0) await new Promise((r) => setTimeout(r, 200));
  }
  assert.deepEqual(rows, [['〜なければならない', '〜なければ なる']], 'saved once, under the pattern');
  // Its other form in the next sentence is the same phrase, with the level just picked.
  await closePanel(page);
  const second = await page.wordRect('なりませんでした', 0, { scroll: true });
  assert.ok(second, 'なりませんでした is a word of its own');
  await page.click(second.x, second.y);
  // Marked, it opens whole, as printed there, with its definition (Ane, 26 Dec 2026).
  await page.waitFor(() => /must/.test(window.__e2e.popup()?.querySelector('.marked-phrase')?.textContent ?? '') && /なりませんでした/.test(window.__e2e.popupLabel() ?? ''), { message: 'the other form opens the pattern', timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/ja-pattern-drawn.png`);
  // Saved, it is drawn on the page as a phrase is, with its level, in both of its forms.
  const drawn = await page.evaluate(() => [...window.__e2e.words('ならない'), ...window.__e2e.words('なりませんでした')].map((w) => w.closest('.hl-chunk')?.dataset.level ?? null));
  assert.deepEqual(drawn, ['0', '0'], 'both forms are drawn with the level picked');
  // Only on its own words: the verb it is built around keeps its own mark (pattern panel round, 17 Dec).
  const verbs = await page.evaluate(() => [...window.__e2e.words('行かなければ'), ...window.__e2e.words('勉強しなければ')].map((w) => w.closest('.hl-chunk') === null));
  assert.ok(verbs.length > 0 && verbs.every(Boolean), 'the verbs are outside the drawn pattern');
}

export async function phoneAChinesePatternAroundAVerbShowsThePattern(ctx) {
  const page = await openWithAnalyser(ctx, ctx.books.chinesePattern, 'zh');
  const rect = await page.wordRect('了', 0, { scroll: true });
  assert.ok(rect, '了 is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /要.*下雨.*了/.test(window.__e2e.popup()?.querySelector('.pattern-card')?.textContent ?? ''), { message: 'the card shows 要……了 around 下雨', timeout: 10_000 });
  assert.match(await cardText(page), /about to/, 'with its definition');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/zh-pattern-panel.png`);
}

export async function phoneALongPatternStaysInViewAsOneCard(ctx) {
  // Ane, 17 Dec 2026: 趁……的時候 low on the page. The panel hid most of the phrase, and its words' rows ran together
  // ("hippopotamus從 from"). Since the pattern panel round the words are no rows: the pattern is one card.
  const page = await openWithAnalyser(ctx, ctx.books.chineseWhile, 'zh');
  const rect = await page.wordRect('趁', 0, { scroll: true });
  assert.ok(rect, '趁 is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /趁.*的時候/.test(window.__e2e.popup()?.querySelector('.pattern-card-words')?.textContent ?? ''), { message: "the pattern's card", timeout: 10_000 });
  await page.settled();
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/zh-while-panel.png`);
  const layout = await page.evaluate(() => {
    const popup = document.querySelector('.hl-popup');
    const top = popup.getBoundingClientRect().top;
    const words = ['趁', '的', '時候'].map((w) => window.__e2e.words(w).find((span) => span.closest('.hl-chunk')) ?? window.__e2e.words(w)[0]);
    const phraseBottom = Math.max(...window.__e2e.words('時候').map((span) => span.getBoundingClientRect().bottom).filter((b) => b > 0 && b < innerHeight + 400));
    const card = popup.querySelector('.pattern-card').getBoundingClientRect();
    const row = popup.querySelector('.word-panel-low-actions-wrap, .word-panel-low-actions')?.getBoundingClientRect();
    return { top, phraseTop: words[0]?.getBoundingClientRect().top, phraseBottom, rows: popup.querySelectorAll('.word-panel-low-slot').length, cardBottom: card.bottom, rowTop: row?.top ?? Infinity };
  });
  assert.equal(layout.rows, 0, 'no row for each word');
  assert.ok(layout.rowTop >= layout.cardBottom - 1, `the buttons are under the card (${JSON.stringify(layout)})`);
  assert.ok(layout.phraseTop >= 0 && layout.phraseBottom <= layout.top, `the whole phrase is above the panel (${JSON.stringify(layout)})`);
}

export async function phoneAGrammarWordShowsOneSenseOfItsPatternAroundItsNeighbours(ctx) {
  // Ane, 17 Dec 2026, of 的 in 兔子哪裡會聽河馬的解釋: "a bit chaotic". The card held 聽河馬 as what describes 解釋, and
  // three senses with their examples in one block of five lines. Now only 河馬 describes it, and the card gives the
  // first sense, with the others on the short line under it.
  const page = await openWithAnalyser(ctx, ctx.books.chineseWhile, 'zh');
  const rect = await page.wordRect('的', 1, { scroll: true });
  assert.ok(rect, 'the 的 of 河馬的解釋 is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /的/.test(window.__e2e.popup()?.querySelector('.pattern-card-words')?.textContent ?? ''), { message: "the pattern's card", timeout: 10_000 });
  await page.settled();
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/zh-de-panel.png`);
  const card = await page.evaluate(() => {
    const at = (selector) => window.__e2e.popup()?.querySelector(selector)?.textContent ?? '';
    // The words as printed, without the pinyin over them.
    const printed = (selector) => {
      const element = window.__e2e.popup()?.querySelector(selector)?.cloneNode(true);
      element?.querySelectorAll('rt').forEach((rt) => rt.remove());
      return element?.textContent ?? '';
    };
    return { words: printed('.pattern-card-words'), definition: at('.pattern-card-definition'), rest: at('.pattern-card-rest') };
  });
  assert.equal(card.words.replace(/\s/gu, ''), '河馬的解釋', `only the word before 的 describes the word after it (${JSON.stringify(card)})`);
  assert.match(card.definition, /describes the word after it/, 'the first sense on the card');
  assert.doesNotMatch(card.definition, /older books/, 'and only that one');
  assert.match(card.rest, /older books/, 'the other sense on the short line');
}

export async function phoneALevelSavedUnderTheDictionarysVariantSpellingShowsOnThePrintedOne(ctx) {
  // pat-6, 17 Dec 2026: since #1053 閒逛 is saved as printed; a reader who gave 閑逛 (the dictionary's spelling) a level
  // before saw 閒逛 as a new word. The level moves to 閒逛 once the page shows it, and nothing is left under 閑逛.
  const page = await ctx.newPage({ newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  const store = (rows) =>
    page.evaluate(
      (rows) =>
        new Promise((resolve, reject) => {
          const open = indexedDB.open('hilight-vocab');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const tx = open.result.transaction('words', 'readwrite');
            const words = tx.objectStore('words');
            const found = [];
            if (rows) for (const row of rows) words.put(row);
            else words.getAll().onsuccess = (event) => found.push(...event.target.result.filter((row) => row.language === 'zh').map((row) => `${row.word}:${row.level}`));
            tx.oncomplete = () => {
              open.result.close();
              resolve(found);
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
      rows,
    );
  await store([{ language: 'zh', word: '閑逛', level: 1, changed: Date.now() - 86_400_000 }]);
  await openWithAnalyser(ctx, ctx.books.chineseStroll, 'zh', { page });
  await page.waitFor(() => window.__e2e.levelsOf('閒逛').length > 0 && window.__e2e.levelsOf('閒逛').every((level) => level === '1'), {
    message: '閒逛 shows the level saved as 閑逛',
    timeout: 15_000,
  });
  let rows = [];
  for (let tries = 0; tries < 20; tries++) {
    rows = await store(null);
    // Stored a moment after the page shows it; until then the one row is the old one, 閑逛.
    if (rows.length === 1 && rows[0] === '閒逛:1') break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.deepEqual(rows, ['閒逛:1'], `the level is kept under 閒逛 only (${JSON.stringify(rows)})`);
}

export async function phoneAPatternsSheetGivesTheDefinitionOfTheWordItIsBuiltAround(ctx) {
  await slotWordDefined(ctx, 'phone');
}

export async function laptopAPatternsCardGivesTheDefinitionOfTheWordItIsBuiltAround(ctx) {
  await slotWordDefined(ctx, 'laptop');
}

async function slotWordDefined(ctx, device) {
  // Ane, 13 Dec: "tratar de + infinitive, try to" did not say what "mantener" in "tratando de mantener" means.
  const page = await openWithAnalyser(ctx, ctx.books.spanishTratarDe, 'es', { formTables: 'real', ...(device === 'laptop' && { width: 1280, height: 800, mobile: false }) });
  const rect = await page.wordRect('tratando', 0, { scroll: true });
  // A laptop click marks the word; a long press opens its card, as a tap opens the phone's panel.
  if (device === 'laptop') await page.longPress(rect.x, rect.y);
  else await page.click(rect.x, rect.y);
  await page.waitFor(() => /tratar de \+ infinitive/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the panel names the pattern', timeout: 10_000 });
  // The word it is built around fills the pattern's definition (pattern panel round, 17 Dec 2026).
  await page.waitFor(() => /try to pass/.test(window.__e2e.popup()?.querySelector('.pattern-card-definition')?.textContent ?? ''), { message: "the card's definition filled in with the word's own", timeout: 10_000 });
  await openPattern(page);
  await page.waitFor(() => !!window.__e2e.popup()?.querySelector('.pattern-card-head'), { message: 'the sheet for the pattern, headed by its card', timeout: 10_000 });
  await page.waitFor(() => /try to pass/.test(window.__e2e.popup()?.querySelector('.pattern-card-definition')?.textContent ?? ''), { message: 'the sheet filled in too', timeout: 10_000 });
  assert.equal(await page.evaluate(() => window.__e2e.popup()?.querySelectorAll('.word-panel-low-slot').length), 0, 'no row for each word');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/es-pattern-${device}.png`);
}

export async function phoneAWordOfAPatternGivesTheDefinitionOfTheWordItIsBuiltAround(ctx) {
  // Ane, 13 Dec: "comenzó" in "comenzó a empujar" was named "empezar a + infinitive", and "empujar" was not defined.
  const page = await openWithAnalyser(ctx, ctx.books.spanishVolverA, 'es', { formTables: 'real' });
  const rect = await page.wordRect('comenzó', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /comenzar a \+ infinitive/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the panel names the verb read', timeout: 10_000 });
  await page.waitFor(() => /start to pass/.test(window.__e2e.popup()?.querySelector('.pattern-card-definition')?.textContent ?? ''), { message: 'the word it is built around fills the definition', timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/es-pattern-word-phone.png`);
}

export async function laptopWordsPickedInsideAPatternAreThePatternWithAllItsWords(ctx) {
  // Ane, 13 Dec: "vuelto a perder", picked by a drag, was a phrase of its own ("lost again"), and "he" was left out.
  const page = await openWithAnalyser(ctx, ctx.books.spanishVolverA, 'es', { formTables: 'real', width: 1280, height: 800, mobile: false });
  // A word looked up first, so that the book's form tables have arrived, as they have long before a reader's drag.
  const tapped = await page.wordRect('comenzó', 0, { scroll: true });
  await page.longPress(tapped.x, tapped.y);
  await page.waitFor(() => /comenzar a \+ infinitive/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the card names the pattern', timeout: 10_000 });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the card closed', timeout: 5_000 });
  const from = await page.wordRect('vuelto', 0, { scroll: true });
  const to = await page.wordRect('perder', 0);
  await page.dragMouse(pointsAlong(from, to));
  await page.waitFor(() => /volver a \+ infinitive/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the sheet names the pattern', timeout: 10_000 });
  // Interviews of 21 Dec 2026: a phrase the reader picks is saved as picked; the pattern is one line on it.
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), 'Phrase: he vuelto a perder');
  assert.match(await page.evaluate(() => window.__e2e.popup()?.querySelector('.word-panel-low-pattern')?.textContent ?? ''), /^Grammar pattern volver a \+ infinitive: \(do\) again/);
  const picked = await page.evaluate(() => {
    const roots = [document, ...[...document.querySelectorAll('*')].map((element) => element.shadowRoot).filter(Boolean)];
    return roots.flatMap((root) => [...root.querySelectorAll('.hl-phrase')].map((span) => span.textContent)).join(' ');
  });
  assert.equal(picked, 'he vuelto a perder', 'all of the pattern\'s words, haber of the compound tense too');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/es-pattern-picked-laptop.png`);
  await page.clickButton('Unknown', { within: '.hl-popup' });
  const savedTexts = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open('hilight-phrases');
          open.onsuccess = () => {
            const db = open.result;
            const all = db.transaction(db.objectStoreNames[0]).objectStore(db.objectStoreNames[0]).getAll();
            all.onsuccess = () => resolve(all.result.map((row) => row.text));
          };
          open.onerror = () => resolve([]);
        }),
    );
  let texts = [];
  for (let tries = 0; tries < 20 && texts.length === 0; tries++) {
    texts = await savedTexts();
    if (texts.length === 0) await new Promise((r) => setTimeout(r, 200));
  }
  assert.deepEqual(texts, ['he vuelto a perder'], 'saved as picked, not as the pattern');
  const apart = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-phrases-in-patterns') ?? '{}').es?.apart ?? []);
  assert.equal(apart.length, 1, 'kept apart from the pattern from now on');
}

export async function phoneAPatternAroundAClauseIsOneCardAndKeepsTheClausesMarks(ctx) {
  // Ane, 17 Dec 2026: the panel for 趁 listed every word of 河馬從水裡出來吃草, and marking the pattern hid their levels.
  const page = await openWithAnalyser(ctx, ctx.books.chineseChen, 'zh');
  const rect = await page.wordRect('趁', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /趁.*的時候/.test(window.__e2e.popup()?.querySelector('.pattern-card-words')?.textContent ?? ''), { message: "the pattern's card", timeout: 10_000 });
  const gap = await page.evaluate(() => window.__e2e.popup()?.querySelector('.pattern-card-words .pattern-card-gap')?.textContent);
  assert.equal(gap, '河馬從水裡出來吃草', 'the words it is built around here, in its gap');
  assert.equal(await page.evaluate(() => window.__e2e.popup()?.querySelectorAll('.word-panel-low-slot').length), 0, 'no row for each word');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/zh-chen-panel.png`);
  await openPattern(page);
  await page.waitFor(() => !!window.__e2e.popup()?.querySelector('.pattern-card-head') && !!window.__e2e.button('Unknown', '.hl-popup'), { message: "the pattern's own panel", timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/zh-chen-pattern.png`);
  await page.clickButton('Unknown', { within: '.hl-popup' });
  await closePanel(page);
  await page.waitFor(() => window.__e2e.words('趁')[0]?.closest('.hl-chunk') != null, { message: 'the saved pattern drawn', timeout: 10_000 });
  const inside = await page.evaluate(() => ['河馬', '草'].map((word) => window.__e2e.words(word)[0]?.closest('.hl-chunk') === null));
  assert.deepEqual(inside, [true, true], 'the words inside keep their own marks');
  const own = await page.evaluate(() => window.__e2e.words('時候')[0]?.closest('.hl-chunk')?.dataset.chunk === window.__e2e.words('趁')[0]?.closest('.hl-chunk')?.dataset.chunk);
  assert.ok(own, 'both of its own words are one drawn pattern');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/zh-chen-drawn.png`);
  // A word inside opens as itself; the pattern's own word opens the pattern.
  const hippo = await page.wordRect('河馬', 0);
  await page.click(hippo.x, hippo.y);
  await page.waitFor(() => /hippo/i.test(window.__e2e.popup()?.textContent ?? '') || /河馬/.test(window.__e2e.popupLabel() ?? ''), { message: "河馬's own panel", timeout: 10_000 });
  assert.equal(await page.evaluate(() => !!window.__e2e.popup()?.querySelector('.pattern-card-head')), false, 'not the pattern');
  await closePanel(page);
  const chen = await page.wordRect('趁', 0);
  await page.click(chen.x, chen.y);
  await page.waitFor(() => /趁.*的時候/.test(window.__e2e.popup()?.querySelector('.marked-phrase')?.textContent ?? ''), { message: 'the pattern opens from its own word', timeout: 10_000 });
}

/** Saved phrases, written into the phrases' database before the app reads it. */
async function seedPhrases(page, rows) {
  await page.evaluate(
    (rows) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-phrases', 1);
        open.onupgradeneeded = () => {
          const store = open.result.createObjectStore('phrases', { keyPath: ['language', 'id'] });
          store.createIndex('by_language', 'language');
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('phrases', 'readwrite');
          for (const row of rows) tx.objectStore('phrases').put(row);
          tx.oncomplete = () => {
            open.result.close();
            resolve(true);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    rows,
  );
}

const storedPhraseIds = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-phrases');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction('phrases').objectStore('phrases').getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result.map((row) => `${row.id}:${row.level}`).sort());
          };
        };
      }),
  );

export async function phoneAPhraseSavedBeforeItsPatternIsFoldedIntoThePatternWithUndo(ctx) {
  // Pattern panel round (17 Dec 2026): "he vuelto a perder", saved as a plain phrase before the app knew volver a +
  // infinitive, becomes that pattern with its level; "tratando de mantener la calma" holds more, and stays.
  const page = await ctx.newPage({ newReaderDefaults: true, formTables: 'real' });
  await page.goto(ctx.appUrl);
  const row = (text, words, level) => ({ language: 'es', id: words.join(' '), text, words, translation: null, sentence: null, book: null, level, saved: '2026-12-01T10:00:00.000Z' });
  await seedPhrases(page, [row('he vuelto a perder', ['he', 'vuelto', 'a', 'perder'], 3), row('tratando de mantener la calma', ['tratando', 'de', 'mantener', 'la', 'calma'], 1)]);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await page.waitFor(() => /“he vuelto a perder” is now saved as volver a \+ infinitive/.test(document.querySelector('.what-changed')?.textContent ?? ''), { message: 'the What changed card names the phrase and its pattern', timeout: 20_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/es-folded-card.png`);
  const folded = await storedPhraseIds(page);
  assert.deepEqual(folded, ['tratando de mantener la calma:1', 'volver a -ar:3'], `stored after the fold (${JSON.stringify(folded)})`);
  await page.clickButton('Undo', { within: '.what-changed' });
  for (let i = 0; i < 50; i++) {
    if ((await storedPhraseIds(page)).includes('he vuelto a perder:3')) break;
    await new Promise((done) => setTimeout(done, 100));
  }
  const back = await storedPhraseIds(page);
  assert.deepEqual(back, ['he vuelto a perder:3', 'tratando de mantener la calma:1'], `Undo puts the phrase back (${JSON.stringify(back)})`);
}

export async function laptopASavedPatternIsNamedInPlainWordsWithItsFormsInTheBook(ctx) {
  // Pattern leftovers round (17 Dec 2026): Vocabulary names "volver a + infinitive" as "volver a [do]", and the
  // pattern's Forms tab lists the forms met in the book ("volviera a moverse") in place of "No other forms".
  const page = await ctx.newPage({ width: 1280, height: 800, newReaderDefaults: true, formTables: 'real' });
  await page.goto(ctx.appUrl);
  const row = { language: 'es', id: 'volver a -ar', text: 'volver a + infinitive', words: ['volver', 'a', '-ar'], translation: null, definition: { text: '(do) again', from: 'dictionary' }, sentence: null, book: null, level: 2, saved: '2026-12-01T10:00:00.000Z' };
  await seedPhrases(page, [row]);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel' });
  const name = await page.waitFor(() => {
    const el = document.querySelector('#vocab-panel .vb-item .pattern-name');
    return el ? { own: el.querySelector('.level-mark')?.textContent, slot: el.querySelector('.pattern-name-slot')?.textContent, said: el.getAttribute('aria-label') } : null;
  }, { message: "the pattern's row" });
  assert.deepEqual(name, { own: 'volver a', slot: 'do', said: 'volver a + infinitive' });
  // Forms is pressed the moment it is there: a tab pressed that early went back to Context (25 Dec 2026).
  await page.evaluate(() => {
    const panel = document.querySelector('#vocab-panel');
    const watcher = new MutationObserver(() => {
      const tab = [...panel.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Forms');
      if (!tab) return;
      watcher.disconnect();
      tab.click();
    });
    watcher.observe(panel, { childList: true, subtree: true });
    panel.querySelector('.vb-item .vb-row-btn').click();
  });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-phrase-word .pattern-name'), { message: "the pattern's page" });
  const forms = await page.waitFor(() => {
    const heads = [...document.querySelectorAll('#vocab-panel .vt-pattern-form .vt-chapter-head')].map((h) => h.textContent);
    return heads.length > 0 ? heads : null;
  }, { message: 'the forms met in the book', timeout: 15_000 });
  assert.ok(forms.some((head) => /^volviera a moverse · 1 sentence$/.test(head)), `the form in the book (${JSON.stringify(forms)})`);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/es-pattern-forms.png`);
}

export async function phoneNextWordGoesIntoTheGapOfASavedPattern(ctx) {
  // Ane, 17 Dec 2026: on 一邊……一邊, saved, Next word went straight on to 找 and never stopped at 閒逛, the word in the
  // pattern's gap. Since 26 Dec the pattern is one stop, at its first 一邊, and opens whole ("Stop once on the phrase");
  // 閒逛 is a stop of its own, and the second 一邊 is passed over. Previous walks back the same way.
  const page = await openWithAnalyser(ctx, ctx.books.chineseBothWhile, 'zh');
  const rect = await page.wordRect('一邊', 0, { scroll: true });
  assert.ok(rect, '一邊 is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /一邊.*閒逛.*一邊/.test(window.__e2e.popup()?.querySelector('.pattern-card')?.textContent ?? ''), { message: "the pattern's card", timeout: 10_000 });
  await openPattern(page);
  await page.waitFor(() => !!window.__e2e.button('Unknown', '.hl-popup'), { message: 'the sheet for the pattern', timeout: 10_000 });
  await page.clickButton('Unknown', { within: '.hl-popup' });
  await closePanel(page);
  await page.waitFor(() => window.__e2e.words('一邊')[0]?.closest('.hl-chunk') !== null, { message: 'the pattern drawn on the page', timeout: 10_000 });
  // The word before the pattern, then Next word along the text.
  const before = await page.wordRect('那兒', 0) ?? await page.wordRect('在那兒', 0);
  assert.ok(before, 'the word before the pattern is on the page');
  await page.click(before.x, before.y);
  await page.waitFor(() => !!window.__e2e.button('Next word', '.hl-popup'), { message: 'the panel of the word before', timeout: 10_000 });
  // The panel's text as printed, without the pinyin over the card's words.
  const showsPattern = () => {
    const popup = window.__e2e.popup()?.cloneNode(true);
    popup?.querySelectorAll('rt').forEach((rt) => rt.remove());
    return /一邊閒逛一邊/.test((popup?.textContent ?? '').replace(/[\s，]/g, '')) && !!window.__e2e.popup()?.querySelector('.marked-phrase');
  };
  // The words by their place among the chapter's words, from the pattern's first 一邊.
  const first = await page.evaluate(() => window.__e2e.words().findIndex((s) => s.textContent === '一邊'));
  const texts = await page.evaluate((f) => window.__e2e.words().slice(f, f + 4).map((s) => s.textContent), first);
  const second = texts.indexOf('一邊', 1);
  assert.deepEqual([texts[1], texts[second + 1]], ['閒逛', '找'], `the pattern's words and the one after it (${texts.join(' ')})`);
  const onWord = (index, what) => page.waitFor((i) => window.__e2e.words().findIndex((s) => s.classList.contains('hl-pressed')) === i, { message: what, timeout: 10_000 }, index);
  const stepTo = async (name, offset, what) => {
    await page.clickButton(name, { within: '.hl-popup' });
    await onWord(first + offset, what);
  };
  await page.clickButton('Next word', { within: '.hl-popup' });
  await page.waitFor(showsPattern, { message: 'the pattern opened whole', timeout: 10_000 });
  await stepTo('Next word', 1, 'Next word: 閒逛, the word in its gap');
  await stepTo('Next word', second + 1, 'Next word: on past the pattern');
  await stepTo('Previous word', 1, 'Previous: back to 閒逛');
  await page.clickButton('Previous word', { within: '.hl-popup' });
  await page.waitFor(showsPattern, { message: 'Previous: back to the whole pattern', timeout: 10_000 });
}

/**
 * W on a laptop (Ane, 18 Dec): the pattern's card shows its key beside its arrow, W opens the pattern's sheet, and W
 * pressed again goes back to the word it was opened from. Close shows its key, esc, as the arrows show theirs.
 */
export async function laptopWOpensThePatternAndGoesBackToTheWord(ctx) {
  const page = await openWithAnalyser(ctx, ctx.books.spanishTratarDe, 'es', { formTables: 'real', width: 1280, height: 800, mobile: false });
  const rect = await page.wordRect('tratando', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('button.pattern-card'), { message: "the pattern's card", timeout: 10_000 });
  // The chips are in the panel; the test's Chrome hides them as a touch screen would (.key-chip), the arrows' N and P too.
  const shown = (selector) => page.evaluate((s) => window.__e2e.popup()?.querySelector(s)?.textContent.trim() ?? null, selector);
  assert.equal(await shown('button.pattern-card kbd'), 'W', 'the card shows W beside its arrow');
  assert.equal(await shown('.panel-nav-close kbd'), 'esc', 'Close shows esc');
  await page.key('w');
  await page.waitFor(() => !!window.__e2e.popup()?.querySelector('.pattern-card-head'), { message: 'W opened the pattern', timeout: 10_000 });
  await page.key('w');
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of tratando' && window.__e2e.words('tratando')[0].classList.contains('hl-pressed'), { message: 'W again went back to tratando', timeout: 10_000 });
  // And there again, and closed with esc.
  await page.key('w');
  await page.waitFor(() => !!window.__e2e.popup()?.querySelector('.pattern-card-head'), { message: 'W opened the pattern a second time', timeout: 10_000 });
  await page.key('Escape');
  await page.waitFor(() => !window.__e2e.popup(), { message: 'esc closed the sheet', timeout: 5_000 });
}

export async function aJapaneseParticleBelongsToTheWordBeforeIt(ctx) {
  // Ane, 30 Dec 2026, of a panel that said only that を has no level: "this is not a viable solution for japanese
  // learning", and 1 Jan 2027, of particles as in Korean: "yes please use them as in korean that makes way more sense".
  const page = await ctx.newPage({ newReaderDefaults: false });
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (url.hostname !== 'en.wiktionary.org' || request.method !== 'GET' || !url.pathname.startsWith('/api/rest_v1/page/definition/')) return null;
    if (decodeURIComponent(url.pathname.split('/').pop()) !== '本') return null;
    return [200, JSON.stringify({ ja: [{ partOfSpeech: 'Noun', language: 'Japanese', definitions: [{ definition: 'book' }] }] })];
  });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes' }));
    localStorage.setItem('hilight-word-mode-all-words', 'on');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.japaneseParticles, { timeout: 30_000 });
  await page.waitFor(() => window.__e2e.words('を').length > 0, { message: 'the page read with the language pack', timeout: 30_000 });
  const row = () => page.evaluate(() => window.__e2e.popup()?.querySelector('.word-panel-low-parts')?.textContent ?? '');
  const open = () => page.evaluate(() => window.__e2e.root().querySelector('.hl-pressed')?.textContent ?? '');

  const particle = await page.wordRect('を', 0, { scroll: true });
  await page.longPress(particle.x, particle.y);
  await page.waitFor(() => /marks the object/.test(window.__e2e.popup()?.querySelector('.word-panel-low-parts')?.textContent ?? ''), { message: 'what を adds', timeout: 10_000 });
  assert.equal(await open(), '本', 'a press on を opens 本');
  assert.doesNotMatch(await panelText(page), /don’t get a level/, 'the word takes a level');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/particle.png`);

  // Word by word, at every word: the particle is passed over, both ways.
  await page.key('n');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-pressed')?.textContent === '読む', { message: 'the next word is 読む' });
  await page.waitFor(() => /〜の.*〜が/.test(window.__e2e.popup()?.querySelector('.word-panel-low-parts')?.textContent ?? ''), { message: 'what の and が add' });
  assert.match(await row(), /marks the subject/);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/particles-after-verb.png`);
  await page.key('p');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-pressed')?.textContent === '本', { message: 'the word before is 本' });

  // Line by line too: under 本を is 行った, and ↑ comes back to 本, never to a particle.
  await page.key('ArrowDown');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-pressed')?.textContent === '行った', { message: '↓ goes to 行った' });
  await page.key('ArrowUp');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-pressed')?.textContent === '本', { message: '↑ goes back to 本' });

  // Where holding a word opens its levels, holding its particle does too.
  await page.evaluate(() => localStorage.setItem('hilight-touch-gestures', 'hold-menu'));
  await page.reload();
  await page.waitFor(() => window.__e2e.words('を').length > 0, { message: 'the book again', timeout: 30_000 });
  const held = await page.wordRect('を', 0, { scroll: true });
  await page.touch('touchStart', [{ x: held.x, y: held.y }]);
  await page.waitFor(() => document.querySelector('.level-ring'), { message: 'the levels of 本' });
  await page.touch('touchEnd', []);
}
