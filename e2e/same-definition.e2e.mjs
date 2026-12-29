/**
 * A word has the same definition everywhere (src/app/shown-definition.ts): the one the word panel showed in its sentence
 * is the one in Vocabulary's list, on the word's page and on its Practice card. "húmedo" in "el sobre estaba húmedo" is
 * "damp", by the sentence's translation; the dictionary's first here is "humid", which Vocabulary showed until
 * 25 Dec 2026. With a stand-in for the browser's own translator, as in sense-fit.e2e.mjs.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { addFromCopy, openCopies } from './lib/settings.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };

/** Translates the sentence of "húmedo" and that sentence without the word. */
const TRANSLATOR = `
  globalThis.Translator = {
    availability: async () => 'available',
    create: async () => ({ translate: async (text) => (/húmedo/u.test(text) ? 'the envelope was damp' : 'the envelope was') }),
  };
`;

const HUMEDO = { es: [{ partOfSpeech: 'Adjective', language: 'Spanish', definitions: [{ definition: 'humid (of the weather)' }, { definition: 'damp' }] }] };

export async function phoneVocabularyAndPracticeShowTheDefinitionOfTheWordPanel(ctx) {
  const saved = ctx.fixtures.definitions['húmedo'];
  ctx.fixtures.definitions['húmedo'] = HUMEDO;
  try {
    const page = await ctx.newPage(PHONE);
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: TRANSLATOR });
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    await page.wordRect('húmedo', 0, { scroll: true });
    await page.settled();
    const at = await page.wordRect('húmedo', 0);
    await page.longPress(at.x, at.y);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss')?.textContent.includes('damp'), { message: 'the panel shows "damp"', timeout: 8000 });
    await page.clickButton('Learning', { within: '.hl-popup' });
    await page.waitFor(() => window.__e2e.levelsOf('húmedo')[0] === '1', { message: '"húmedo" is Learning' });
    // What is kept with the look-up is written a moment later: it must be there after the app is opened again.
    await page.waitFor(() => localStorage.getItem('hilight-encounters')?.includes('damp'), { message: 'the definition is kept' });

    await page.openPlace('Vocabulary');
    const row = await page.waitFor(() => [...document.querySelectorAll('#vocab-panel .vb-row')].find((one) => one.dataset.key === 'húmedo')?.textContent ?? null, { message: 'the row of "húmedo"' });
    assert.match(row, /damp/, `the list: ${row}`);
    await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row')].find((one) => one.dataset.key === 'húmedo').querySelector('.vb-row-btn').click());
    const head = await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-head')?.textContent ?? null, { message: 'the page of "húmedo"' });
    assert.match(head, /damp/, `the word's page: ${head}`);

    await page.reload();
    await page.openPlace('Practice');
    await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
    await chooseDueOrNew(page);
    await page.clickButton('Start with 1 word', { within: '.practice' });
    // The card offers definitions to pick from once other words' are known on this device, and shows its own until then.
    const card = await page.waitFor(() => {
      const show = document.querySelector('.practice .practice-show');
      if (show) return void show.click();
      return document.querySelector('.practice-card .practice-def-main, .practice-choices:not(.practice-choices-waiting)')?.textContent;
    }, { message: 'the definition on the card' });
    assert.match(card, /damp/, `the Practice card: ${card}`);
    assert.doesNotMatch(card, /humid/, `the Practice card: ${card}`);
    await page.close();
  } finally {
    if (saved === undefined) delete ctx.fixtures.definitions['húmedo'];
    else ctx.fixtures.definitions['húmedo'] = saved;
  }
}

const verb = (...definitions) => ({ es: [{ partOfSpeech: 'Verb', language: 'Spanish', definitions: definitions.map((definition) => ({ definition })) }] });
/** The words' canned definitions, for one test. */
async function withDefinitions(ctx, definitions, test) {
  const before = { ...ctx.fixtures.definitions };
  Object.assign(ctx.fixtures.definitions, definitions);
  try {
    await test();
  } finally {
    for (const word of Object.keys(definitions)) {
      if (before[word] === undefined) delete ctx.fixtures.definitions[word];
      else ctx.fixtures.definitions[word] = before[word];
    }
  }
}

/** Opens the word's panel on the page and waits until its line says `definition`. */
async function openOnPage(page, word, definition, nth = 0) {
  await page.wordRect(word, nth, { scroll: true });
  await page.settled();
  const at = await page.wordRect(word, nth);
  await page.longPress(at.x, at.y);
  await page.waitFor((text) => window.__e2e.popup()?.textContent.includes(text), { message: `the panel of "${word}" says "${definition}"`, timeout: 8000 }, definition);
}

/** Picks a definition in Fix, and goes back to the word. */
async function pickInPanel(page, definition) {
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.clickButton('Definition', { within: '.hl-popup', partial: true });
  await page.clickButton(definition, { within: '.hl-popup', partial: true });
  await page.clickButton('Back to the Fix list', { within: '.hl-popup' });
  await page.clickButton('Back to the word', { within: '.hl-popup' });
}

const rowInVocabulary = async (page, word) => {
  await page.openPlace('Vocabulary');
  return page.waitFor((key) => [...document.querySelectorAll('#vocab-panel .vb-row')].find((one) => one.dataset.key === key)?.querySelector('.vb-row-btn')?.textContent.replace(key, '').trim() || null, { message: `the definition in the row of "${word}"` }, word);
};

export async function phoneADefinitionPickedOnAFormIsTheWordsInVocabulary(ctx) {
  await withDefinitions(ctx, { hablar: verb('to speak', 'to talk') }, async () => {
    const page = await ctx.newPage(PHONE);
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    await openOnPage(page, 'hablaba', 'to speak');
    await pickInPanel(page, 'to talk');
    await page.clickButton('Learning', { within: '.hl-popup' });
    assert.match(await rowInVocabulary(page, 'hablar'), /to talk/);
    await page.close();
  });
}

/** "vino" is wine, and a form of venir: the definition picked for the one stays when the reader picks one for the other. */
export async function phoneAPickForOneWordStaysWhenAnotherSpelledLikeItsFormGetsOne(ctx) {
  const formOfVenir = '<span class="form-of-definition use-with-mention">third-person singular preterite indicative of <span class="form-of-definition-link"><i class="Latn mention" lang="es"><a rel="mw:WikiLink" href="/wiki/venir#Spanish" title="venir">venir</a></i></span></span>';
  const vino = { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'wine' }, { definition: 'grapevine' }] }, ...verb(formOfVenir).es] };
  await withDefinitions(ctx, { vino, venir: verb('to come', 'to approach') }, async () => {
    const page = await ctx.newPage({ ...PHONE, formTables: 'real' });
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanishGoes);
    await openOnPage(page, 'Vino', 'wine');
    await pickInPanel(page, 'to approach');
    await page.clickButton('Learning', { within: '.hl-popup' });
    await page.key('Escape');
    await openOnPage(page, 'vino', 'to approach');
    await pickInPanel(page, 'grapevine');
    assert.match(await page.evaluate(() => window.__e2e.popup().textContent), /grapevine/);
    assert.match(await rowInVocabulary(page, 'venir'), /to approach/);
    await page.close();
  });
}

/**
 * An idiom's definition picked in 2.4.0 was kept for its word. It is shown in the idiom only, after an update and where
 * a backup made in 2.4.0 is restored (red-team, 26 Dec 2026).
 */
export async function phoneAnIdiomPickedIn240IsNotShownForItsWordElsewhere(ctx) {
  const picks = { 'es\u0000cabeza': 'To follow orders; To suck it up; to make do' };
  const cabeza = { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'head' }, { definition: 'leader' }] }] };
  const updated = (page) => page.evaluate((kept) => localStorage.setItem('hilight-sense-picks', JSON.stringify(kept)), picks).then(() => page.reload());
  const restored = async (page) => {
    const file = join(ctx.tempDir('idiom'), 'from-2.4.0.json');
    writeFileSync(file, JSON.stringify({ app: 'hilight', backup: 1, created: new Date().toISOString(), words: [{ language: 'es', word: 'casa', level: 1 }], settings: { sensePicks: picks } }));
    await page.openBook(ctx.books.spanish);
    await openCopies(page);
    await addFromCopy(page, file);
    await page.reload();
  };
  await withDefinitions(ctx, { cabeza }, async () => {
    for (const bringPicks of [updated, restored]) {
      const page = await ctx.newPage({ ...PHONE, formTables: 'real' });
      await page.goto(ctx.appUrl);
      await bringPicks(page);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-sense-picks'))), picks);
      await page.openBook(ctx.books.spanishIdiom);
      await openOnPage(page, 'cabeza', 'to lower your head');
      await page.key('Escape');
      await page.waitFor(() => !window.__e2e.popup(), { message: 'the panel closed' });
      await openOnPage(page, 'cabeza', 'head', 1);
      assert.doesNotMatch(await page.evaluate(() => window.__e2e.popup().textContent), /follow orders|lower your head/);
      await page.clickButton('Learning', { within: '.hl-popup' });
      assert.match(await rowInVocabulary(page, 'cabeza'), /head/);
      await page.close();
    }
  });
}

export async function phoneADefinitionIsKeptWhereTheTranslatorNeverAnswersAndInsideAPattern(ctx) {
  await withDefinitions(ctx, { hablar: verb('to speak', 'to talk'), comenzó: verb('to start', 'to commence') }, async () => {
    const page = await ctx.newPage({ ...PHONE, formTables: 'real' });
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: 'globalThis.Translator = { availability: () => new Promise(() => {}) };' });
    const kept = (word) => page.waitFor((key) => JSON.parse(localStorage.getItem('hilight-encounters') ?? '{}').es?.[key]?.definition ?? null, { message: `the definition of "${word}" is kept` }, word);
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    await openOnPage(page, 'hablaba', 'to speak');
    await page.key('Escape');
    assert.equal(await kept('hablaba'), 'to speak, to talk');
    await page.openBook(ctx.books.spanishVolverA);
    await openOnPage(page, 'comenzó', '+ infinitive');
    assert.equal(await kept('comenzó'), 'to start');
    await page.close();
  });
}
