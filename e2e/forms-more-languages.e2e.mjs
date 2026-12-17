/**
 * Forms tabs in the languages that got form tables with story CH8 (French, German, Russian and the others): a German
 * book's verb shows its conjugation, with German pronouns and the book's own form marked as seen, and its noun shows
 * the four cases. FORMS_SHOTS=dir also saves pictures for the design review.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** Vocabulary's Unknown list of the German book, with `word` open on its Forms tab. */
const openGermanWordOnForms = (ctx, word, size = {}) => openWordOnForms(ctx, ctx.books.german, word, size);

/** Vocabulary's Unknown list of `book`, with `word` open on its Forms tab. */
async function openWordOnForms(ctx, book, word, size = {}) {
  const page = await ctx.newPage({ ...size, formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  await settle(page, 300);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-none-marked'), { message: 'the list with no word marked yet' });
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { message: 'the list' });
  await settle(page, 500);
  const index = await page.evaluate((w) => [...document.querySelectorAll('#vocab-panel .vb-row-btn')].findIndex((b) => b.textContent.trim().toLowerCase().startsWith(w)), word);
  assert.ok(index >= 0, `${word} is in the list`);
  await page.evaluate((n) => document.querySelectorAll('#vocab-panel .vb-row-btn')[n].click(), index);
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: 'the entry' });
  await page.clickButton('Forms', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-forms .vt-tense'), { message: 'the table of forms' });
  await settle(page, 400);
  return page;
}

const tableText = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#vocab-panel .vt-forms .vt-tense')].map((section) => ({
      title: section.querySelector('.vt-tense-head span')?.textContent.trim() ?? '',
      rows: [...section.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((cell) => cell.textContent.trim())),
      seen: [...section.querySelectorAll('.vt-form-met')].map((b) => b.textContent.trim()),
    })),
  );

/**
 * "wartet" in the book, listed as warten (the German table of forms joins a word's forms): its Forms tab is warten's
 * conjugation, with "wartet" marked as seen and ich, du, er… as rows.
 */
export async function aGermanVerbShowsItsConjugation(ctx) {
  const page = await openGermanWordOnForms(ctx, 'warten');
  if (process.env.FORMS_SHOTS) await page.screenshot(`${process.env.FORMS_SHOTS}/de-phone-verb.png`);
  const sections = await tableText(page);
  const present = sections.find((s) => s.title === 'Present');
  assert.ok(present, `a Present card (${sections.map((s) => s.title).join(', ')})`);
  assert.deepEqual(
    present.rows.map(([person]) => person),
    ['ich', 'du', 'er, sie, es', 'wir', 'ihr', 'sie, Sie'],
  );
  assert.deepEqual(present.rows[0], ['ich', 'warte']);
  assert.ok(present.seen.includes('wartet'), `wartet is marked as seen (${present.seen})`);
  const moods = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-moods button')].map((b) => b.textContent.trim()));
  assert.deepEqual(moods, ['Indicative', 'Subjunctive', 'Imperative']);
  await page.close();
}

/** "Schule" in the book: four cases down the side, singular and plural across the top. */
export async function aGermanNounShowsItsCases(ctx) {
  const page = await openGermanWordOnForms(ctx, 'schule');
  if (process.env.FORMS_SHOTS) await page.screenshot(`${process.env.FORMS_SHOTS}/de-phone-noun.png`);
  const [noun] = await tableText(page);
  assert.deepEqual(
    noun.rows.map((row) => row[0]),
    ['nominative', 'accusative', 'dative', 'genitive'],
  );
  assert.deepEqual(noun.rows[0], ['nominative', 'Schule', 'Schulen']);
  // The book's "Schule" is the table's Schule, though word keys are lower case: seen, and not listed again below.
  assert.ok(noun.seen.includes('Schule'), `Schule is marked as seen (${noun.seen})`);
  const also = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-tense-head span')].some((s) => s.textContent.trim() === 'Also in this book'));
  assert.equal(also, false, 'no "Also in this book" for a form the table has');
  await page.close();
}

/** The cards whose table is wider than the panel or has a cell whose form runs over into the next. */
const tablesThatOverflow = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#vocab-panel .vt-forms .vt-tense-table')]
      .filter((table) => table.scrollWidth > table.parentElement.clientWidth + 1 || [...table.querySelectorAll('td, th')].some((cell) => cell.scrollWidth > cell.clientWidth + 1))
      .map((table) => table.closest('.vt-tense')?.querySelector('.vt-tense-head span')?.textContent ?? 'a table'),
  );

/**
 * The adjectives with the most genders (Russian: four with the plural; Polish: three and two plurals) fit a 320 px
 * phone. A grid of four gender columns didn't (fit check, 8 Dec): genders are now a pick-one row, one column each.
 */
export async function wideTablesFitASmallPhone(ctx) {
  // Vocabulary lists a word under its dictionary form, its forms in the book joined to it: the book's "duża" is listed
  // as duży, and its table still opens on the gender the book printed (ona).
  for (const [book, word, ownGender, name] of [
    [ctx.books.russian, 'большой', 'он', 'ru-phone-adjective'],
    [ctx.books.polish, 'duży', 'ona', 'pl-phone-adjective'],
  ]) {
    const page = await openWordOnForms(ctx, book, word, { width: 320, height: 700 });
    if (process.env.FORMS_SHOTS) await page.screenshot(`${process.env.FORMS_SHOTS}/${name}.png`);
    assert.ok((await page.evaluate(() => document.querySelectorAll('#vocab-panel .vt-moods button').length)) >= 3, `${word} has a row of genders`);
    assert.deepEqual(await tablesThatOverflow(page), [], `${word}: every table fits`);
    const clipped = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-moods button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()));
    assert.deepEqual(clipped, [], `${word}: no button of the row is cut off`);
    // The row opens on the gender of the book's own form.
    const open = await page.evaluate(() => document.querySelector('#vocab-panel .vt-moods button[aria-pressed="true"]')?.textContent.trim());
    assert.equal(open, ownGender, `${word} opens on the gender of the book's own form`);
    await page.close();
  }
}

/**
 * Norwegian (Bokmål) got its tables after the others: "gikk" in the book is listed as gå (its level follows the dictionary
 * form) and opens gå's forms with "gikk" marked as seen and the -et past of a weak verb (åpnet, the spelling most Bokmål books print); "jenta" (listed as jente) opens
 * jente's four noun forms. Both fit a 320 px phone.
 */
export async function aNorwegianVerbAndNounShowTheirForms(ctx) {
  const verbPage = await openWordOnForms(ctx, ctx.books.norwegian, 'gå', { width: 320, height: 700 });
  if (process.env.FORMS_SHOTS) await verbPage.screenshot(`${process.env.FORMS_SHOTS}/nb-phone-verb.png`);
  const verb = (await tableText(verbPage))[0];
  assert.ok(verb, 'a table of forms');
  const row = (label) => verb.rows.find(([name]) => name === label)?.[1];
  assert.equal(row('infinitive'), 'gå');
  assert.equal(row('present'), 'går');
  assert.equal(row('past'), 'gikk');
  assert.equal(row('past participle (har …)'), 'gått');
  assert.ok(verb.seen.includes('gikk'), `gikk is marked as seen (${verb.seen})`);
  assert.deepEqual(await tablesThatOverflow(verbPage), [], 'the verb table fits');
  await verbPage.close();

  const nounPage = await openWordOnForms(ctx, ctx.books.norwegian, 'jente', { width: 320, height: 700 });
  if (process.env.FORMS_SHOTS) await nounPage.screenshot(`${process.env.FORMS_SHOTS}/nb-phone-noun.png`);
  const noun = (await tableText(nounPage))[0];
  assert.deepEqual(noun.rows, [
    ['indefinite (en, ei, et)', 'jente', 'jenter'],
    ['definite', 'jenta', 'jentene'],
  ]);
  assert.deepEqual(await tablesThatOverflow(nounPage), [], 'the noun table fits');
  await nounPage.close();

  const weakPage = await openWordOnForms(ctx, ctx.books.norwegian, 'åpne');
  const weak = (await tableText(weakPage))[0];
  assert.equal(weak.rows.find(([name]) => name === 'past')?.[1], 'åpnet', 'a weak verb shows its -et past');
  await weakPage.close();
}

/** A laptop look for the design review only (FORMS_SHOTS=dir). */
export async function laptopGermanForms(ctx) {
  if (!process.env.FORMS_SHOTS) return;
  const page = await openGermanWordOnForms(ctx, 'wartet', { width: 1280, height: 800, mobile: false });
  await page.screenshot(`${process.env.FORMS_SHOTS}/de-laptop-verb.png`);
  await page.close();
}

/**
 * Arabic (17 Dec 2026): a verb of the Arabic starter shows its past and present in the 13 persons, by their pronouns,
 * with the vowel marks that show how each form is said.
 */
export async function anArabicVerbShowsItsPastAndPresent(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.arabic);
  await settle(page, 300);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-none-marked'), { message: 'the list with no word marked yet' });
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { message: 'the list' });
  await settle(page, 500);
  const bare = (t) => t.replace(/[\u064b-\u0652\u0670\u0640]/g, '');
  const index = await page.evaluate(
    (src) => [...document.querySelectorAll('#vocab-panel .vb-row-btn')].findIndex((b) => new Function('t', src)(b.textContent.trim()).startsWith('قرأ')),
    `return t.replace(/[\\u064b-\\u0652\\u0670\\u0640]/g, '')`,
  );
  assert.ok(index >= 0, 'قرأ is in the list');
  await page.evaluate((n) => document.querySelectorAll('#vocab-panel .vb-row-btn')[n].click(), index);
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: 'the entry' });
  await page.clickButton('Forms', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-forms .vt-tense'), { message: 'the table of forms' });
  await settle(page, 400);
  if (process.env.FORMS_SHOTS) await page.screenshot(`${process.env.FORMS_SHOTS}/ar-phone-verb.png`);
  const sections = await tableText(page);
  const past = sections.find((s) => s.title === 'Past');
  assert.ok(past, `a Past card (${sections.map((s) => s.title).join(', ')})`);
  assert.equal(past.rows.length, 13, 'the 13 persons');
  assert.equal(past.rows[0][0], 'أنا');
  assert.equal(bare(past.rows[3][1]), 'قرأ', 'هو قرأ');
  assert.notEqual(past.rows[3][1], 'قرأ', 'the form keeps its vowel marks');
  const moods = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-moods button')].map((b) => b.textContent.trim()));
  assert.deepEqual(moods, ['Past and present', 'After أن, لن, لم', 'Commands', 'Other forms']);
  await page.close();
}
