/**
 * Every question asked before something is deleted ends the same way (src/app/components/DeleteButton.tsx): the way out
 * first and the red button last, a red button that takes no press in its first moment, and “You cannot undo this.”
 * wherever no Undo follows.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const PHONE = { width: 390, height: 812 };
const LAPTOP = { width: 1280, height: 800, mobile: false, touch: false };

/** A picture of the question, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

/** Something to delete, as a reader who has used HiLight for a while has it. */
const LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];
const LISTS = { es: [{ id: 'animals', name: 'Animals', items: ['casa'], at: 1 }] };

/** Each question: how a reader comes to it, the element that holds it, and whether Undo follows. */
const QUESTIONS = [
  {
    name: 'usage statistics',
    holder: '.try-actions',
    async ask(page) {
      await openSettingsAt(page, 'privacy');
      await press(page, 'Delete the statistics', '.modal');
    },
  },
  {
    name: 'a level',
    holder: '.level-remove',
    undoFollows: true,
    async ask(page) {
      await openSettingsAt(page, 'levels');
      await press(page, 'Remove the level Useful nouns', '.modal');
    },
  },
  {
    name: 'everything',
    holder: '.question-buttons',
    // The sentence stands above the buttons.
    said: '.question-block',
    async ask(page) {
      await openSettingsAt(page, 'delete-everything');
    },
  },
  {
    name: 'the reading log',
    holder: '.diary-undo-ask',
    async ask(page) {
      await page.openPlace('Reading log');
      await press(page, 'Clear your reading log', '.diary-clear');
    },
  },
  {
    name: 'a list',
    holder: '.vt-list-edit',
    async ask(page) {
      await page.openPlace('Vocabulary');
      await press(page, 'Show a list', '#vocab-panel');
      await press(page, 'Animals', '.action-menu');
      await page.waitFor(() => document.querySelector('.action-menu') === null, { message: 'the menu of lists closed' });
      await page.evaluate(() => document.querySelector('#vocab-panel .vt-more').click());
      await press(page, 'Delete this list', '.action-menu');
    },
  },
];

/** Press a button by its name, brought into view first. */
async function press(page, name, within) {
  await page.waitFor((n, w) => window.__e2e.button(n, w) !== null, { message: `the button ${name}` }, name, within);
  await page.evaluate((n, w) => window.__e2e.button(n, w).scrollIntoView({ block: 'center' }), name, within);
  await page.settled();
  await page.clickButton(name, { within });
}

/** The question as it stands, after a press of its red button at once. */
const pressedAtOnce = (page, { holder, said }) =>
  page.waitFor(
    (holder, said) => {
      const red = document.querySelector(`${holder} .btn-danger`);
      if (!red || red.disabled) return null;
      const greyed = red.getAttribute('aria-disabled') === 'true';
      if (greyed) red.click();
      return { greyed, text: document.querySelector(said ?? holder).textContent, buttons: [...document.querySelectorAll(`${holder} button`)].map((b) => ({ name: b.textContent.trim(), red: b.classList.contains('btn-danger') })) };
    },
    { interval: 10, message: 'the red button' },
    holder,
    said ?? null,
  );

async function everyQuestionEndsTheSameWay(ctx, size, sizeName) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.evaluate(
    (levels, lists) => {
      localStorage.setItem('hilight-levels', JSON.stringify(levels));
      localStorage.setItem('hilight-word-lists', JSON.stringify(lists));
      localStorage.setItem('hilight-use-record', JSON.stringify({ on: true, days: { '2026-12-01': { lookup: 3 } } }));
    },
    LEVELS,
    LISTS,
  );
  await page.reload();
  await page.openBook(ctx.books.spanish);
  await readALittle(page);

  for (const question of QUESTIONS) {
    await question.ask(page);
    const { greyed, text, buttons } = await pressedAtOnce(page, question);
    const { name, holder } = question;
    assert.ok(greyed, `${name}: the red button is greyed out in its first moment`);
    assert.deepEqual(buttons.map((b) => b.red), [...buttons.slice(1).map(() => false), true], `${name}: one red button, last (${buttons.map((b) => b.name).join(', ')})`);
    assert.ok(buttons.length >= 2, `${name}: a way out stands before it`);
    assert.equal(text.includes('You cannot undo this.'), !question.undoFollows, `${name}: “${text}”`);
    await page.waitFor((h) => document.querySelector(`${h} .btn-danger:not([aria-disabled])`) !== null, { message: `${name}: still asked after a press at once, and the red button takes a press` }, holder);
    await page.evaluate((h) => document.querySelector(h).scrollIntoView({ block: 'center' }), holder);
    await page.settled();
    await shot(page, `${sizeName}-${name.replaceAll(' ', '-')}`);
    await page.reload();
    await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book again' });
  }
}

/** One word looked up, so that the reading log has something in it. */
async function readALittle(page) {
  const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.firstVisible()));
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the definition' });
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.waitFor(async () => (await window.__e2e.diary()).some((s) => s.words.length > 0), { message: 'the reading log' });
  await page.key('Escape');
}

export async function phoneEveryQuestionEndsTheSameWay(ctx) {
  await everyQuestionEndsTheSameWay(ctx, PHONE, 'phone');
}

export async function laptopEveryQuestionEndsTheSameWay(ctx) {
  await everyQuestionEndsTheSameWay(ctx, LAPTOP, 'laptop');
}
