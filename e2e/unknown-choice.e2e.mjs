/**
 * Back to unknown in the level row (launch plan B11, decided by the owner on
 * 2026-12-01 after a trial of two ways): Unknown is a button of the row of
 * words and phrases, pressed while nothing is saved; it puts a word back
 * without moving on, even with "Go to the next word after marking". On a
 * phone with touch: a word marked by mistake and put back, and a phrase saved
 * and forgotten, each way back in one tap.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

async function openBook(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-word-mode-move-on', 'on'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** The level row's buttons, by name without the key chip, and the one pressed. */
const row = (page) =>
  page.evaluate(() => {
    const control = window.__e2e.popup()?.querySelector('.level-band');
    if (!control) return null;
    const buttons = [...control.querySelectorAll('button')];
    const name = (b) => b.getAttribute('aria-label') ?? window.__e2e.text(b).trim();
    return { names: buttons.map(name), pressed: buttons.filter((b) => (b.getAttribute('aria-pressed') ?? b.getAttribute('aria-current')) === 'true').map(name) };
  });

async function tapInRow(page, name) {
  const rect = await page.waitFor(
    (n) => {
      const b = [...(window.__e2e.popup()?.querySelectorAll('.level-band button') ?? [])].find((x) => (x.getAttribute('aria-label') ?? window.__e2e.text(x).trim()) === n);
      return b ? window.__e2e.rect(b) : null;
    },
    { message: `the ${name} button` },
    name,
  );
  await page.click(rect.x, rect.y);
}

async function selectThree(page, from) {
  const run = await page.evaluate((start) => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.findIndex((s) => h.inView(s) && s.textContent === start);
    return words.slice(first, first + 3).map((s) => h.rect(s));
  }, from);
  await page.touch('touchStart', [run[0]]);
  for (let i = 1; i <= 12; i++) {
    await sleep(16);
    await page.touch('touchMove', [{ x: run[0].x + ((run[2].x - run[0].x) * i) / 12, y: run[0].y }]);
  }
  await sleep(16);
  await page.touch('touchEnd', []);
  await page.waitFor(() => (window.__e2e.popupLabel() ?? '').startsWith('Phrase: '), { message: 'the phrase sheet' });
  // A phone's phrase sheet opens low (Ane, 4 Dec); these tests are about the whole panel.
  await page.wholeSheet();
}

const savedPhrases = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('hilight-phrases');
        open.onsuccess = () => {
          const db = open.result;
          const store = [...db.objectStoreNames][0];
          const all = db.transaction(store).objectStore(store).getAll();
          all.onsuccess = () => {
            db.close();
            resolve(all.result.map((r) => r.text));
          };
        };
      }),
  );

// The level row holds the levels only: on a phone's sheet Ignore stands beside Next word (Ane, 9 Dec).
const ROW = ['Unknown', 'Learning', 'Known'];

/** The word whose popup is open, as printed. */
const pressedWord = () => window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.textContent ?? null;

export async function phoneUnknownPutsAMistakenWordBackAndStays(ctx) {
  const page = await openBook(ctx);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the word popup' });
  assert.deepEqual(await row(page), { names: ROW, pressed: ['Unknown'] }, 'the row before any level');
  await tapInRow(page, 'Learning');
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa at Learning' });
  // Learning moved on to the next word: the reader holds the word again.
  await page.waitFor(() => window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.textContent !== 'casa', { message: 'moved on after Learning' });
  const again = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(again.x, again.y);
  await page.waitFor(() => /Learning/.test(window.__e2e.popup()?.querySelector('.level-band [aria-pressed="true"]')?.getAttribute('aria-label') ?? ''), { message: 'casa\'s popup at Learning' });
  await tapInRow(page, 'Unknown');
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '0', { message: 'casa unknown again' });
  await page.settled({ atLeast: 400 });
  assert.equal(await page.evaluate(pressedWord), 'casa', 'the popup stays on the word');
  assert.deepEqual((await row(page)).pressed, ['Unknown'], 'the row as before');
  await page.close();
}

export async function phoneUnknownSavesAPhraseToo(ctx) {
  // Story R12 (Ane, 3 Dec): picking any level saves a phrase, Unknown included; it is forgotten from its Words tab.
  const page = await openBook(ctx);
  await selectThree(page, 'Marta');
  assert.deepEqual(await row(page), { names: ROW, pressed: [] }, 'the panel before saving: no level picked');
  assert.equal(await page.evaluate(() => /Save as/.test(window.__e2e.popup().textContent)), false, 'no "Save as" caption');
  await tapInRow(page, 'Learning');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'the phrase saved' });
  assert.deepEqual(await savedPhrases(page), ['Marta vivía en']);
  await tapInRow(page, 'Unknown');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Unknown', { message: 'the phrase now Unknown' });
  assert.deepEqual(await savedPhrases(page), ['Marta vivía en'], 'still saved, as Unknown');
  await page.clickButton('Words', { within: '.hl-popup .word-panel-tabs' });
  await page.evaluate(() => window.__e2e.popup().querySelector('.phrase-forget').scrollIntoView({ block: 'nearest' }));
  await page.clickButton('Forget this phrase', { within: '.hl-popup' });
  await page.waitFor(() => /Phrase forgotten/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the phrase forgotten' });
  assert.deepEqual(await savedPhrases(page), []);
  await page.close();
}

/** A phrase forgotten from its Words tab stays forgotten when its sheet closes or Next moves on (Ane, 4 Dec). */
export async function aForgottenPhraseIsNotKeptAgain(ctx) {
  for (const leave of ['Close', 'Next']) {
    const page = await openBook(ctx);
    await selectThree(page, 'Marta');
    await tapInRow(page, 'Learning');
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'the phrase saved' });
    await page.clickButton('Words', { within: '.hl-popup .word-panel-tabs' });
    await page.evaluate(() => window.__e2e.popup().querySelector('.phrase-forget').scrollIntoView({ block: 'nearest' }));
    await page.clickButton('Forget this phrase', { within: '.hl-popup' });
    await page.waitFor(() => /Phrase forgotten/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the phrase forgotten' });
    if (leave === 'Close') await page.clickButton('Close', { within: '.hl-popup' });
    else await page.clickButton('Next word', { within: '.hl-popup' });
    await page.waitFor(() => !window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: `${leave}: the phrase sheet gone` });
    await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
    assert.deepEqual(await savedPhrases(page), [], `${leave}: the forgotten phrase is not kept again`);
    assert.equal(await page.evaluate(() => /kept as Unknown/.test(document.body.textContent)), false, `${leave}: no "Phrase kept as Unknown"`);
    await page.close();
  }
}

/** A new phrase left without a level, by Close or by Next, is not saved (Ane, 4 Dec): only a level picked saves it. */
export async function aPhraseLeftWithoutALevelIsNotSaved(ctx) {
  for (const leave of ['Close', 'Next']) {
    const page = await openBook(ctx);
    await selectThree(page, 'Marta');
    if (leave === 'Close') await page.clickButton('Close', { within: '.hl-popup' });
    else await page.clickButton('Next word', { within: '.hl-popup' });
    await page.waitFor(() => !window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: `${leave}: the phrase sheet gone` });
    await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
    assert.deepEqual(await savedPhrases(page), [], `${leave}: nothing saved`);
    assert.equal(await page.evaluate(() => /kept as Unknown/.test(document.body.textContent)), false, `${leave}: no "Phrase kept as Unknown"`);
    await page.close();
  }
}
