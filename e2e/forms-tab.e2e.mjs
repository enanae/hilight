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
  const picks = await page.evaluate(() =>
    [...document.querySelectorAll('#vocab-panel .vb-row-btn')].map((b, i) => [i, b.textContent.trim()]).filter(([, t]) => /^(hablar|decir|dormir|ver|tener|estar|ser|ir|saber|querer|salir|pensar|mirar|llegar|entender)\b/.test(t)).map(([i]) => i),
  );
  for (const i of picks.slice(0, 6)) {
    await page.evaluate((n) => document.querySelectorAll('#vocab-panel .vb-row-btn')[n].click(), i);
    await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: 'the entry' });
    await page.clickButton('Forms', { within: '#vocab-panel' });
    const found = await page.waitFor(() => (document.querySelector('#vocab-panel .vt-word-empty') ? null : document.querySelector('#vocab-panel .vt-forms') ? (document.querySelector('#vocab-panel .vt-moods') ? 'yes' : 'no') : null), { message: 'the forms' });
    if (found === 'yes') return page;
    await page.clickButton('Back to list', { within: '#vocab-panel' });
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
