/**
 * A word shows the same level whether it is selected or not, on the page and in the word panel (Ane, 28 and 30 Dec 2026:
 * "птаха" was Learning, and Unknown while the panel was on it). With the real tables of word forms.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const LEARNING = '1';

async function openBook(ctx, book, language, size = {}) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true, ...size });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  await tableInUse(page, language);
  return page;
}

const tableInUse = (page, language) =>
  page.waitFor((code) => performance.getEntriesByName(`hilight forms ${code}`, 'measure').length > 0, { timeout: 60_000, message: 'the table of word forms in use' }, language);

/** Save a level under a dictionary word, as an earlier visit left it. */
async function savedBefore(page, row) {
  await page.evaluate(
    (saved) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('words', 'readwrite');
          tx.objectStore('words').put({ ...saved, updatedAt: Date.now() });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    row,
  );
}

/** The level saved under a Spanish dictionary word. */
const savedLevel = (page, word) =>
  page.evaluate(
    (key) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction('words').objectStore('words').getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result.find((row) => row.language === 'es' && row.word === key)?.level ?? 0);
          };
        };
      }),
    word,
  );

/** Every place of the word shows Learning, and so does the word panel, while the place `nth` is selected. */
async function staysLearningWhenSelected(page, word, nth, definition) {
  const places = await page.evaluate((w) => window.__e2e.levelsOf(w), word);
  assert.ok(places.length > nth && places.every((level) => level === LEARNING), `${word} shows Learning before it is selected: ${places}`);
  const rect = await page.wordRect(word, nth, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor((text) => (window.__e2e.popup()?.textContent ?? '').includes(text), { message: `the panel shows "${definition}"`, timeout: 10_000 }, definition);
  await page.settled({ atLeast: 300 });
  assert.deepEqual(await page.evaluate((w) => window.__e2e.levelsOf(w), word), places, `${word} keeps Learning while it is selected`);
  const pressed = await page.evaluate(() => document.querySelector('.hl-popup .level-band [aria-pressed="true"], .hl-popup .level-band [aria-checked="true"]')?.textContent ?? '');
  assert.match(pressed, /Learning/, 'the panel says Learning');
}

export async function phoneAFormWithTheSameDefinitionAsARarerWordKeepsItsLevel(ctx) {
  const page = await openBook(ctx, ctx.books.ukrainianBird, 'uk');
  await savedBefore(page, { language: 'uk', word: 'птах', level: 1 });
  await page.reload();
  await page.waitForBook();
  await tableInUse(page, 'uk');
  await page.waitFor((level) => window.__e2e.levelsOf('птаха')[0] === level, { message: 'птаха shows the level of птах' }, LEARNING);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/ptakha-before.png`);
  await staysLearningWhenSelected(page, 'птаха', 1, 'bird');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/ptakha-selected.png`);
}

export async function phoneAMarkedVerbListedUnderItsPartnerKeepsItsLevel(ctx) {
  const page = await openBook(ctx, ctx.books.polishSinging, 'pl');
  await page.markWord('śpiewać');
  await page.waitFor((level) => window.__e2e.levelsOf('śpiewać').every((shown) => shown === level), { message: 'śpiewać is Learning' }, LEARNING);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await staysLearningWhenSelected(page, 'śpiewać', 1, 'to sing');
}

/** Ane, 30 Dec: свої was Learning, Unknown while it was selected, and Learning again after Next: the panel shows a definition of HiLight's own, "own", which свій has too. */
export async function phoneAFormDefinedByHiLightKeepsTheLevelOfItsWord(ctx) {
  const page = await openBook(ctx, ctx.books.ukrainianOwn, 'uk');
  await savedBefore(page, { language: 'uk', word: 'свій', level: 1 });
  await page.reload();
  await page.waitForBook();
  await tableInUse(page, 'uk');
  await page.waitFor((level) => window.__e2e.levelsOf('свої')[0] === level, { message: 'свої shows the level of свій' }, LEARNING);
  await staysLearningWhenSelected(page, 'свої', 0, 'own');
}

/** The panel shows "shrub" for mata, whose level is that of matar "to kill": it is not lost when mata is selected, and a level pressed there is the shrub's alone. */
export async function phoneAWordDefinedAsAnotherKeepsItsLevelUntilOneIsPressed(ctx) {
  const page = await openBook(ctx, ctx.books.spanishMata, 'es');
  await savedBefore(page, { language: 'es', word: 'matar', level: 1 });
  await page.reload();
  await page.waitForBook();
  await tableInUse(page, 'es');
  await page.waitFor((level) => window.__e2e.levelsOf('mata')[0] === level, { message: 'mata shows the level of matar' }, LEARNING);
  await staysLearningWhenSelected(page, 'mata', 0, 'shrub');
  await page.clickButton('Unknown', { within: '.hl-popup .level-band', partial: true });
  await page.settled({ atLeast: 300 });
  assert.deepEqual(await page.evaluate(() => ['mata', 'matar'].map((word) => window.__e2e.levelsOf(word)[0])), ['0', LEARNING], 'only mata is Unknown now');
}

/**
 * Ane, 30 Dec ("Always the same level"): aguanta is Unknown on the page, and the panel shows the definition of aguantar,
 * which is Known. It stays Unknown while it is selected, Unknown pressed there takes nothing from aguantar, and Learning
 * pressed there is shown on the page and in the panel.
 */
export async function phoneAnUnknownWordStaysUnknownUntilALevelIsPressed(ctx) {
  const page = await openBook(ctx, ctx.books.spanishAguanta, 'es');
  await savedBefore(page, { language: 'es', word: 'aguantar', level: 2 });
  await page.reload();
  await page.waitForBook();
  await tableInUse(page, 'es');
  const select = async () => {
    const rect = await page.wordRect('aguanta', 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor(() => window.__e2e.words('aguanta')[0]?.dataset.follows === 'aguantar', { message: 'the panel defines aguanta as aguantar', timeout: 10_000 });
    await page.settled({ atLeast: 300 });
  };
  const levels = () => page.evaluate(() => [window.__e2e.levelsOf('aguanta')[0], document.querySelector('.hl-popup .level-band [aria-pressed="true"], .hl-popup .level-band [aria-checked="true"]')?.textContent.match(/Unknown|Learning/)?.[0]]);
  const press = async (level) => {
    await page.clickButton(level, { within: '.hl-popup .level-band', partial: true });
    await page.settled({ atLeast: 300 });
  };
  await select();
  assert.deepEqual(await levels(), ['0', 'Unknown'], 'Unknown while it is selected');
  await press('Unknown');
  assert.equal(await savedLevel(page, 'aguantar'), 2, 'aguantar is still Known');
  if (await page.evaluate(() => window.__e2e.words('aguanta')[0]?.dataset.follows === undefined)) await select();
  await press('Learning');
  assert.equal((await levels())[0], LEARNING, 'the page shows the level pressed');
  const rect = await page.wordRect('aguanta', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.settled({ atLeast: 300 });
  assert.deepEqual(await levels(), [LEARNING, 'Learning'], 'and so does the panel');
}

/** The same word marked with a mouse click while the panel is on it: the click marks the word itself, and aguantar stays Known. */
export async function clickOnASelectedUnknownWordMarksThatWord(ctx) {
  const page = await openBook(ctx, ctx.books.spanishAguanta, 'es', { width: 1280, height: 800 });
  await savedBefore(page, { language: 'es', word: 'aguantar', level: 2 });
  await page.reload();
  await page.waitForBook();
  await tableInUse(page, 'es');
  const { x, y } = await page.wordRect('aguanta', 0, { scroll: true });
  await page.rightClick(x, y);
  await page.waitFor(() => window.__e2e.words('aguanta')[0]?.dataset.follows === 'aguantar', { message: 'the panel defines aguanta as aguantar', timeout: 10_000 });
  await page.settled({ atLeast: 300 });
  const at = await page.wordRect('aguanta', 0);
  await page.click(at.x, at.y, { pointer: 'mouse' });
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('aguanta')[0]), LEARNING, 'the page shows the level the click gave');
}

/** Words for a man and a woman that differ only in the ending have one level (src/forms/word-pairs.ts), also when it is set where the panel shows "girl". */
export async function phoneALevelGivenToGirlIsBoysToo(ctx) {
  const page = await openBook(ctx, ctx.books.spanishGoes, 'es');
  await page.markWord('niña');
  const levels = () => ['niña', 'niños'].map((word) => window.__e2e.levelsOf(word)[0]).join();
  await page.waitFor(levels, { message: 'the page has both words' });
  assert.equal(await page.evaluate(levels), `${LEARNING},${LEARNING}`, 'niña and niños are Learning');
}

/** All forms of a word have one level (src/forms/word-pairs.ts), also of a pronoun: "me" and "to me" in Russian, before and while one is selected. */
export async function phoneFormsOfAPronounHaveOneLevel(ctx) {
  const page = await openBook(ctx, ctx.books.russianMe, 'ru');
  await page.markWord('мне');
  await page.waitFor((level) => window.__e2e.levelsOf('меня').every((shown) => shown === level), { message: 'меня is Learning, as мне is' }, LEARNING);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await staysLearningWhenSelected(page, 'меня', 1, 'me');
}

/** The same after the definition of "mich" is shown, which calls it a word of its own: it still has the level of "ich", also when "mich" itself is given one. */
export async function phoneAPronounLookedUpKeepsTheLevelOfItsWord(ctx) {
  const page = await openBook(ctx, ctx.books.germanMe, 'de');
  const rect = await page.wordRect('mich', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => (window.__e2e.popup()?.textContent ?? '').includes('Definition loaded'), { message: 'the definition of mich', timeout: 10_000 });
  await page.settled({ atLeast: 300 });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await page.markWord('mich');
  await page.waitFor((level) => ['ich', 'mich'].every((word) => window.__e2e.levelsOf(word)[0] === level), { message: 'ich is Learning, as mich is' }, LEARNING);
}
