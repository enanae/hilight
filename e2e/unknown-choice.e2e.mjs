/**
 * The two ways back to unknown (launch plan B11; src/levels/unknown-choice.ts),
 * each on a phone with touch: "Unknown button" (Unknown is a button of the
 * level row, pressed while nothing is saved) and "Tap level again" (no
 * Unknown button, nothing pressed while nothing is saved, the pressed level
 * tapped again clears it). For each: a word marked by mistake and put back,
 * and a phrase saved and forgotten, each way back in one tap.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

async function openBook(ctx, choice) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate((c) => localStorage.setItem('hilight-unknown-choice', c), choice);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** The level row's buttons, by name without the key chip, and the one pressed. */
const row = (page) =>
  page.evaluate(() => {
    const control = window.__e2e.popup()?.querySelector('.status-choice');
    if (!control) return null;
    const buttons = [...control.querySelectorAll('button')];
    const name = (b) => window.__e2e.text(b).trim();
    return { names: buttons.map(name), pressed: buttons.filter((b) => b.getAttribute('aria-current') === 'true').map(name) };
  });

async function tapInRow(page, name) {
  const rect = await page.waitFor(
    (n) => {
      const b = [...(window.__e2e.popup()?.querySelectorAll('.status-choice button') ?? [])].find((x) => window.__e2e.text(x).trim() === n);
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
  await page.waitFor(() => (window.__e2e.popup()?.getAttribute('aria-label') ?? '').startsWith('Phrase: '), { message: 'the phrase sheet' });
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

const CHOICES = {
  button: { names: ['Unknown', 'Learning', 'Known'], unsaved: ['Unknown'], back: 'Unknown' },
  again: { names: ['Learning', 'Known'], unsaved: [], back: 'Learning' },
};

async function mistakenWordPutBack(ctx, choice) {
  const expected = CHOICES[choice];
  const page = await openBook(ctx, choice);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.status-choice'), { message: 'the word popup' });
  assert.deepEqual(await row(page), { names: expected.names, pressed: expected.unsaved }, 'the row before any level');
  await tapInRow(page, 'Learning');
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa at Learning' });
  await tapInRow(page, expected.back);
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '0', { message: 'casa unknown again' });
  assert.ok(await page.evaluate(() => window.__e2e.popup() !== null), 'the popup stays open');
  assert.deepEqual((await row(page)).pressed, expected.unsaved, 'the row as before');
  await page.close();
}

async function savedPhraseForgotten(ctx, choice) {
  const expected = CHOICES[choice];
  const page = await openBook(ctx, choice);
  await selectThree(page, 'Marta');
  assert.deepEqual(await row(page), { names: expected.names, pressed: expected.unsaved }, 'the sheet before saving');
  assert.equal(await page.evaluate(() => /Save as/.test(window.__e2e.popup().textContent)), false, 'no "Save as" caption');
  await tapInRow(page, 'Learning');
  await page.waitFor(() => /Phrase saved as Learning/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the phrase saved' });
  assert.deepEqual(await savedPhrases(page), ['Marta vivía en']);
  await tapInRow(page, expected.back);
  await page.waitFor(() => /Phrase forgotten/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the phrase forgotten' });
  assert.deepEqual(await savedPhrases(page), []);
  await page.close();
}

export async function phoneUnknownButtonPutsAMistakenWordBackInOneTap(ctx) {
  await mistakenWordPutBack(ctx, 'button');
}

export async function phoneTapLevelAgainPutsAMistakenWordBackInOneTap(ctx) {
  await mistakenWordPutBack(ctx, 'again');
}

export async function phoneUnknownButtonForgetsASavedPhraseInOneTap(ctx) {
  await savedPhraseForgotten(ctx, 'button');
}

export async function phoneTapLevelAgainForgetsASavedPhraseInOneTap(ctx) {
  await savedPhraseForgotten(ctx, 'again');
}

