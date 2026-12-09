/**
 * R21 design A: forms of one word at different levels are no longer matched when the book opens (the line "Forms of
 * 9 words had different levels… Undo 9 words" named none of them). Each form keeps and shows its own level, and the
 * chapter's end asks, with the forms side by side: "Give each the level set last" or "Leave them as they are".
 * Uses the small test table (fixtures/form-tables.mjs): preguntaba and preguntó are forms of preguntar.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const PHONE = {};
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function tableInUse(page) {
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 15_000, message: 'the Spanish table in use' });
}

const storedRows = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const request = open.result.transaction('words').objectStore('words').getAll();
          request.onsuccess = () => {
            resolve(Object.fromEntries(request.result.filter((row) => row.language === 'es').map((row) => [row.word, row.level])));
            open.result.close();
          };
        };
      }),
  );

/** The Spanish book, its words saved as an older version left them: two forms of preguntar at different levels. */
async function openWithFormsApart(ctx) {
  const page = await ctx.newPage({ ...PHONE, formTables: 'small' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  if (process.env.E2E_THEME) await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await tableInUse(page);
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onsuccess = () => {
          const tx = open.result.transaction('words', 'readwrite');
          tx.objectStore('words').put({ language: 'es', word: 'preguntaba', level: 1 });
          tx.objectStore('words').put({ language: 'es', word: 'preguntó', level: 2 });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.reload();
  await page.waitForBook();
  await tableInUse(page);
  await page.settled({ atLeast: 300 });
  return page;
}

const shown = (page, word) => page.evaluate((w) => window.__e2e.levelsOf(w).join(','), word);

async function toChapterEnd(page) {
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.settled({ atLeast: 400 });
  return page.waitFor(
    () => {
      const card = window.__e2e.root().querySelector('.hl-forms-apart');
      if (!card) return null;
      card.scrollIntoView({ block: 'center' });
      return {
        head: card.querySelector('p').textContent,
        rows: [...card.querySelectorAll('.hl-forms-apart-row')].map((row) => [...row.querySelectorAll('.level-mark')].map((w) => `${w.textContent}:${w.dataset.level}`)),
        buttons: [...card.querySelectorAll('button')].map((b) => b.textContent.trim()),
      };
    },
    { message: 'the card about forms at different levels' },
  );
}

async function pressInCard(page, name) {
  const rect = await page.evaluate((n) => {
    const button = [...window.__e2e.root().querySelectorAll('.hl-forms-apart button')].find((b) => b.textContent.trim() === n);
    return button ? window.__e2e.rect(button) : null;
  }, name);
  assert.ok(rect, `"${name}" in the card`);
  await page.click(rect.x, rect.y);
  return rect;
}

export async function formsKeepTheirLevelsOnOpeningAndAreAskedAtTheChapterEnd(ctx) {
  const page = await openWithFormsApart(ctx);
  // Nothing changed on opening: each form shows its own level, and nothing was said.
  assert.equal(await shown(page, 'preguntaba'), '1');
  assert.equal(await shown(page, 'preguntó'), '2');
  const said = await page.evaluate(() => document.body.innerText);
  assert.ok(!said.includes('had different levels'), 'no message on opening');
  assert.deepEqual(await storedRows(page), { preguntaba: 1, preguntó: 2 });

  const card = await toChapterEnd(page);
  assert.equal(card.head, 'These words have forms at different levels');
  // The word, then its forms, each wearing its level.
  assert.deepEqual(card.rows, [['preguntar:0', 'preguntaba:1', 'preguntó:2']]);
  assert.deepEqual(card.buttons, ['Give each the level further along', 'Leave them as they are']);
  await shot(page, 'forms-at-chapter-end');

  const pressed = await pressInCard(page, 'Give each the level further along');
  await page.waitFor(() => window.__e2e.levelsOf('preguntaba').join() === '2' && window.__e2e.levelsOf('preguntó').join() === '2', { message: 'both forms Known' });
  assert.deepEqual(await storedRows(page), { preguntar: 2 });
  // The answer is said in the card, where the button was, with Undo and its ×.
  const done = await page.waitFor(
    () => {
      const card = window.__e2e.root().querySelector('.hl-forms-apart.hl-request-done');
      return card?.querySelector('p') ? { text: card.querySelector('p').textContent, buttons: [...card.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()), ...window.__e2e.rect(card) } : null;
    },
    { message: 'the answer in the card' },
  );
  assert.match(done.text, /preguntar/);
  assert.ok(done.buttons.some((b) => b.startsWith('Undo')), `Undo in the card (${done.buttons})`);
  assert.ok(done.buttons.includes('Dismiss'), 'the message can be closed');
  assert.ok(Math.abs(done.y - pressed.y) < done.height, 'the card kept its room under the finger');
  await page.close();
}

export async function leftAsTheyAreTheyAreNotAskedAgain(ctx) {
  const page = await openWithFormsApart(ctx);
  await toChapterEnd(page);
  await pressInCard(page, 'Leave them as they are');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-forms-apart.hl-request-done') !== null, { message: 'answered' });
  assert.deepEqual(await storedRows(page), { preguntaba: 1, preguntó: 2 });
  await page.reload();
  await page.waitForBook();
  await tableInUse(page);
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.settled({ atLeast: 600 });
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('.hl-forms-apart')), null, 'not asked again');
  assert.equal(await shown(page, 'preguntaba'), '1');
  await page.close();
}
