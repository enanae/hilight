/**
 * The word page's Forms tab (story VT15, Ane's screenshots of 7 Dec 2026): the Indicative / Subjunctive / Imperative
 * row stays solid over the tables when it sticks, and seen forms stand apart from the ones not seen yet.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** The phone's Vocabulary with the first verb that has a table of forms open on Forms. */
async function openAVerbOnForms(ctx, size = {}) {
  const page = await ctx.newPage({ ...size, formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-none-marked'), { message: 'the list with no word marked yet' });
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { message: 'the list' });
  await settle(page, 500);
  // The list draws 60 rows at first; the verbs sit further down the alphabet.
  while (await page.evaluate(() => { const more = document.querySelector('#vocab-panel .vb-show-more'); more?.click(); return Boolean(more); })) await settle(page, 200);
  const picks = await page.evaluate(() =>
    [...document.querySelectorAll('#vocab-panel .vb-row-btn')].map((b, i) => [i, b.textContent.trim()]).filter(([, t]) => /^(hablar|decir|dormir|ver|tener|estar|ser|ir|saber|querer|salir|pensar|mirar|llegar|entender)\b/.test(t)).map(([i]) => i),
  );
  for (const i of picks.slice(0, 6)) {
    await page.evaluate((n) => document.querySelectorAll('#vocab-panel .vb-row-btn')[n].click(), i);
    await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: 'the entry' });
    await page.clickButton('Forms', { within: '#vocab-panel' });
    const found = await page.waitFor(() => (document.querySelector('#vocab-panel .vt-word-empty') ? null : document.querySelector('#vocab-panel .vt-forms') ? (document.querySelector('#vocab-panel .vt-moods') ? 'yes' : 'no') : null), { message: 'the forms' });
    if (found === 'yes') return page;
    await page.clickButton('Back to Vocabulary', { within: '#vocab-panel' });
    await page.waitFor(() => !document.querySelector('#vocab-panel.showing-entry'), { message: 'the list again' });
  }
  throw new Error('no verb with a table of forms in the list');
}

/** Scroll the tables until the mood row has stuck and rows run under it. */
async function scrollUnderTheMoods(page) {
  await page.evaluate(() => {
    const band = document.querySelector('#vocab-panel .vt-moods-band');
    let scroller = band.parentElement;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    scroller.scrollTop += band.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 260;
  });
  await settle(page, 400);
}

/** What lies on top along the band, the row of moods included: the names of anything from the tables. */
const tablesShowingThroughTheBand = (page) =>
  page.evaluate(() => {
    const band = document.querySelector('#vocab-panel .vt-moods-band').getBoundingClientRect();
    const through = [];
    for (let y = band.top + 1; y < band.bottom - 1; y += 4) {
      for (let x = band.left + 4; x < band.right - 4; x += 12) {
        const hit = document.elementFromPoint(x, y);
        if (hit && hit.closest('.vt-tense')) through.push(hit.textContent.trim());
      }
    }
    return [...new Set(through)];
  });

/** Ane, 7 Dec: scrolled, "creó" and "nosotros creamos" showed through the stuck Indicative / Subjunctive row. */
export async function theStuckMoodRowHidesTheRowsUnderIt(ctx) {
  const page = await openAVerbOnForms(ctx);
  await settle(page, 400);
  if (process.env.FORMS_SHOTS) await page.screenshot(`${process.env.FORMS_SHOTS}/phone-top.png`);
  await scrollUnderTheMoods(page);
  if (process.env.FORMS_SHOTS) await page.screenshot(`${process.env.FORMS_SHOTS}/phone-scrolled.png`);
  const stuck = await page.evaluate(() => {
    const band = document.querySelector('#vocab-panel .vt-moods-band');
    const row = band.querySelector('.vt-moods');
    const style = (el) => getComputedStyle(el).backgroundColor;
    return { band: style(band), row: style(row), image: getComputedStyle(row).backgroundImage };
  });
  assert.doesNotMatch(stuck.band, /rgba\(.*, 0(\.\d+)?\)|transparent/, `the band is solid paper (${stuck.band})`);
  assert.doesNotMatch(stuck.row, /rgba\(.*, 0(\.\d+)?\)|transparent/, `the row's track is solid (${stuck.row})`);
  assert.deepEqual(await tablesShowingThroughTheBand(page), [], 'no form or person shows through the stuck row');
  await page.close();
}

/** The key says what grey means with a sample of each, in ink at body size, not a grey sentence (style guide 2.12). */
export async function theKeyShowsASeenFormAndOneNotSeenYet(ctx) {
  const page = await openAVerbOnForms(ctx);
  const key = await page.evaluate(() => {
    const el = document.querySelector('#vocab-panel .vt-forms-key');
    const style = getComputedStyle(el);
    return {
      text: el.textContent.replace(/\s+/g, ' ').trim(),
      ink: style.color === getComputedStyle(document.querySelector('#vocab-panel .vt-tense-head')).color,
      size: parseFloat(style.fontSize),
      seenSample: el.querySelector('.vt-form-met') !== null,
      unseenSample: el.querySelector('.vt-form-unmet') !== null,
    };
  });
  assert.match(key.text, /Seen in this book: \d+ of \d+/, key.text);
  assert.match(key.text, /Not seen yet/, key.text);
  assert.doesNotMatch(key.text, /\bmet\b|Grey ones/, key.text);
  assert.ok(key.ink, 'the key is in ink');
  assert.ok(key.size >= 15, `the key is body size (${key.size} px)`);
  assert.ok(key.seenSample && key.unseenSample, 'a sample of each look');
  await page.close();
}

/** A laptop look for the design review only (FORMS_SHOTS=dir). */
export async function laptopFormsTab(ctx) {
  if (!process.env.FORMS_SHOTS) return;
  const page = await openAVerbOnForms(ctx, { width: 1280, height: 800, mobile: false });
  await settle(page, 400);
  await page.screenshot(`${process.env.FORMS_SHOTS}/laptop-top.png`);
  await scrollUnderTheMoods(page);
  await page.screenshot(`${process.env.FORMS_SHOTS}/laptop-scrolled.png`);
  await page.close();
}

/** Saved rows written straight into the app's database before a book opens (rows of an earlier version, or of before a rule of forms); reload after, as the app has read them already. */
async function saveRows(page, rows) {
  await page.evaluate(
    (given) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('words', 'readwrite');
          for (const row of given) tx.objectStore('words').put(row);
          tx.oncomplete = () => {
            open.result.close();
            resolve(null);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    rows,
  );
}

/** decir open on its Forms tab, from the list named `listName`. */
async function openDecirOnForms(ctx, rows, listName, size = {}) {
  const page = await ctx.newPage({ ...size, formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.goto(ctx.appUrl);
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  }
  await saveRows(page, rows);
  // Rows of an earlier version are there before the app starts: the app reads a language's words once, and the start
  // page already reads the language it guesses (Spanish for an English browser since 17 Dec).
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen again' });
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  await page.openPlace('Vocabulary');
  await page.clickButton(listName, { within: '#vocab-panel .vt-level-row', partial: true });
  // By the row's word, not its text: the definition beside it runs on without a space ("decirto say").
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row[data-key="decir"] .vb-row-btn'), { message: 'decir in the list' });
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row[data-key="decir"] .vb-row-btn').click());
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: 'the entry' });
  await page.clickButton('Forms', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-forms .vt-form-met'), { message: 'the forms' });
  await settle(page, 500);
  return page;
}

/** The levels the forms met wear, by form, and how a met form and one not met look. */
const formLooks = (page) =>
  page.evaluate(() => {
    const met = [...document.querySelectorAll('#vocab-panel .vt-forms .vt-form-met .panel-word')].filter((el) => !el.closest('.vt-forms-key'));
    const unmet = document.querySelector('#vocab-panel .vt-forms .vt-tense .vt-form-unmet');
    const look = (el) => el && { colour: getComputedStyle(el).color, weight: getComputedStyle(el).fontWeight };
    return {
      levels: Object.fromEntries(met.map((el) => [el.textContent.trim(), el.dataset.level ?? el.className])),
      met: look(met[0]),
      unmet: look(unmet),
    };
  });

/**
 * Ane, 10 Dec (decir with dicho in yellow): every form seen wears the word's level, the rest stay grey. dijo had a row
 * of its own at Known from before it was known to be decir's; decir was set to Learning later: they join at Learning.
 */
export async function everyFormSeenWearsTheWordsLevel(ctx) {
  const page = await openDecirOnForms(
    ctx,
    [
      { language: 'es', word: 'decir', level: 1, changed: 3000 },
      { language: 'es', word: 'dijo', level: 2, changed: 1000 },
    ],
    'Learning',
  );
  if (process.env.FORMS_SHOTS) {
    await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-form-met')].find((el) => el.textContent.trim() === 'dijo')?.scrollIntoView({ block: 'center' }));
    await settle(page, 300);
    await page.screenshot(`${process.env.FORMS_SHOTS}/decir-learning.png`);
  }
  const looks = await formLooks(page);
  const levels = new Set(Object.values(looks.levels));
  assert.ok(Object.keys(looks.levels).includes('dijo'), `dijo is among the forms seen (${Object.keys(looks.levels)})`);
  assert.equal(levels.size, 1, `one level on every form seen: ${JSON.stringify(looks.levels)}`);
  await page.close();
}

/** Known has no highlight: a form seen is still told from one not seen, ink and bold against grey. */
export async function formsSeenOfAKnownWordStandApartFromGrey(ctx) {
  const page = await openDecirOnForms(ctx, [{ language: 'es', word: 'decir', level: 2, changed: 3000 }], 'Known');
  if (process.env.FORMS_SHOTS) {
    await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-form-met')].find((el) => el.textContent.trim() === 'dijo')?.scrollIntoView({ block: 'center' }));
    await settle(page, 300);
    await page.screenshot(`${process.env.FORMS_SHOTS}/decir-known.png`);
  }
  const looks = await formLooks(page);
  assert.ok(looks.met && looks.unmet, 'a form seen and one not seen');
  assert.notEqual(looks.met.colour, looks.unmet.colour, `ink against grey (${looks.met.colour} / ${looks.unmet.colour})`);
  assert.ok(Number(looks.met.weight) > Number(looks.unmet.weight), `bold against plain (${looks.met.weight} / ${looks.unmet.weight})`);
  await page.close();
}
