/**
 * Content fits its space (Ane, 8 Dec 2026: "check where the content doesn't look the right size for the place or vice
 * versa"). On a 320 px phone, a usual phone, a phone with the largest book text, and a laptop: every place from the
 * desk, the Text sheet, the word panel low and as a page with each of its tabs, and the message line after a mark.
 * Nothing on them may be cut short, hidden past an edge, run out of the box drawn round it, run off the screen, be
 * scrolled out of place, or scroll in a small box while its sheet has room (e2e/lib/fit.mjs says how each is measured).
 *
 * A cut made on purpose (an ellipsis, a set number of lines) is not a failure here; tools/fit-report.mjs lists those.
 * The whole-app report: npm run screens -- --fit --sizes phone,phone-320,ipad,desktop, then tools/fit-report.mjs.
 */
import assert from 'node:assert/strict';
import { fitProblems } from './lib/fit.mjs';
import { closeAll } from './lib/full-reader.mjs';
import { openSettingsAt, turnSettingsTo } from './lib/settings.mjs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level). */
export const startsWithOldSettings = true;

export const knownDefects = {};
export const timeouts = {
  smallPhoneFits: 240_000,
  phoneFits: 240_000,
  largestTextFits: 240_000,
  laptopFits: 240_000,
};

const settle = (page, ms = 400) => page.settled({ atLeast: ms });

const PLACES = [
  ['Vocabulary', '#vocab-panel.open'],
  ['Practice', '.practice-content[open]'],
  ['History', '.diary-content[open]'],
  ['Contents', '#toc-panel.open'],
  ['Settings', '.settings-book[open]'],
  ['Help', '.help-content:not(.diary-content)[open]'],
  ['Sort words', '.sort-column[open]'],
  ['Text', '#text-sheet.open'],
];

/**
 * Found but left to another piece of work, each with why. Matched against "kind where".
 * - The word page's body on a phone: it scrolls under a fade at the height that stops under the word's line, and the
 *   reader pulls it up to the whole screen (PR 464); how much body that height must leave is the word panel's call.
 * - A laptop card keeps its height from word to word, so that Next and Close stay under the pointer (press in place).
 */
const ELSEWHERE = [/^cramped .*hl-popup.* > div\.hl-popup-body/];

const shown = (problems) => problems.filter((p) => !p.onPurpose && !ELSEWHERE.some((re) => re.test(`${p.kind} ${p.where}`)));
const describe = (label, p) => `${label}: ${p.kind} at ${p.where}: "${p.text}" (${p.detail})`;

async function checkEverything(ctx, size, { textSize = null } = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  if (textSize) {
    await page.evaluate((n) => localStorage.setItem('hilight-text-size', String(n)), textSize);
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  const found = [];
  const look = async (label) => {
    await settle(page, 400);
    for (const p of shown(await fitProblems(page))) if (!found.includes(describe(label, p))) found.push(describe(label, p));
  };
  /** Look, then scroll the open place's body a screen at a time and look again, to its end. */
  const lookThrough = async (label) => {
    await look(label);
    for (let i = 0; i < 12; i++) {
      const moved = await page.evaluate(() => {
        const bodies = [...document.querySelectorAll('.frame-body, .modal-body, .vocab-scroll, .toc-scroll')].filter((b) => b.getBoundingClientRect().height > 0 && b.scrollHeight > b.clientHeight + 4);
        const body = bodies.at(-1);
        if (!body || body.scrollTop + body.clientHeight >= body.scrollHeight - 2) return false;
        body.scrollTop += body.clientHeight * 0.8;
        return true;
      });
      if (!moved) break;
      await look(`${label}, scrolled`);
    }
  };

  await look('the reading page');
  for (const [name, sel] of PLACES) {
    await page.openPlace(name);
    await page.waitFor((s) => document.querySelector(s), { message: `${name} open`, timeout: 10_000 }, sel);
    await lookThrough(name);
    await closeAll(page);
  }
  // Every Settings page, and the pages one step in, whose bottom row has "‹ Settings" beside Close.
  for (const at of ['reading', 'study', 'edits', 'data', 'text', 'levels']) {
    await (at === 'reading' ? openSettingsAt(page, at) : turnSettingsTo(page, at));
    await lookThrough(`Settings, ${at}`);
  }
  await closeAll(page);
  await page.openDesk();
  await look('the desk');
  await closeAll(page);

  // A mark from the word panel: its message line names the word, with Undo beside it.
  // A long word ("remitente"), so that the word, its level and "Undo remitente" compete for one line.
  const word = await page.wordRect('remitente', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => document.querySelector('.hl-popup'), { message: 'the word panel', timeout: 8000 });
  await look('the word panel');
  const phone = size.mobile !== false;
  if (phone) {
    await page.wholeSheet();
    for (const tab of ['Context', 'Define', 'Forms', 'Family', 'Note']) {
      await page.clickButton(tab, { within: '.hl-popup' });
      await look(`the word page, ${tab}`);
    }
    await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  } else {
    for (const tab of ['Context', 'Define', 'Forms', 'Note']) {
      await page.clickButton(tab, { within: '.hl-popup' });
      await look(`the word card, ${tab}`);
    }
    await page.key('2');
  }
  await page.waitFor(() => document.querySelector('.message-line'), { message: 'the message line', timeout: 8000 }).catch(() => {});
  await look('the message line');
  await closeAll(page);
  await page.close();
  return found;
}

export async function smallPhoneFits(ctx) {
  assert.deepEqual(await checkEverything(ctx, { width: 320, height: 568 }), [], 'everything fits on a 320 px phone');
}

export async function phoneFits(ctx) {
  assert.deepEqual(await checkEverything(ctx, { width: 375, height: 812 }), [], 'everything fits on a phone');
}

export async function largestTextFits(ctx) {
  assert.deepEqual(await checkEverything(ctx, { width: 375, height: 812 }, { textSize: 32 }), [], 'everything fits with the largest book text');
}

export async function laptopFits(ctx) {
  assert.deepEqual(await checkEverything(ctx, { width: 1280, height: 800, mobile: false }), [], 'everything fits on a laptop');
}
