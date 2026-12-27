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
import { closeAll, openFullReader, openPlace } from './lib/full-reader.mjs';
import { openSettingsAt, turnSettingsTo } from './lib/settings.mjs';

export const knownDefects = {};
export const timeouts = {
  smallPhoneFits: 240_000,
  phoneFits: 240_000,
  largestTextFits: 240_000,
  largestTextWithPhoneTextAt200Fits: 120_000,
  largestTextWithPhoneTextAt200ContentsOfABookWithParts: 120_000,
  laptopFits: 240_000,
  whatsNewFitsOnASmallPhone: 90_000,
};

const settle = (page, ms = 400) => page.settled({ atLeast: ms });

const PLACES = [
  ['Vocabulary', '#vocab-panel.open'],
  ['Practice', '.practice-content[open]'],
  ['Reading log', '.diary-content[open]'],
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
  for (const at of ['reading', 'opening', 'marking', 'practice', 'edits', 'data', 'text', 'levels', 'move', 'storage', 'reset', 'delete-everything']) {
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
  // The low panel is the only word panel (Ane, 10 Dec), on a phone and a laptop: its one step is the
  // definitions, with the tools under them.
  await page.openDefinitions();
  await look('the definitions');
  await page.clickButton('Word splits', { within: '.hl-popup', partial: true, reveal: true });
  await look('Word splits');
  await page.clickButton('Back to the definitions', { within: '.hl-popup' });
  await page.clickButton('Back to the word', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low'), { message: 'back to the low panel' });
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.settled({ atLeast: 300 });
  await look('the panel after a level');
  await closeAll(page);
  await page.close();
  return found;
}

export async function smallPhoneFits(ctx) {
  assert.deepEqual(await checkEverything(ctx, { width: 320, height: 568 }), [], 'everything fits on a 320 px phone');
}

/**
 * The "What's new" card a reader from before sees, with both its rows, on a 320 px phone: each small picture of a bar
 * fits the box drawn round it ("2 pages left · ⋯" ran out of a 64 px box on Ane's iPhone, 15 Dec).
 */
export async function whatsNewFitsOnASmallPhone(ctx) {
  const page = await ctx.newPage({ width: 320, height: 568 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitForBookKept();
  await page.evaluate(() => {
    localStorage.removeItem('hilight-told-quieter-screen');
    localStorage.removeItem('hilight-told-known-hidden');
  });
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => document.querySelectorAll('.what-changed .what-changed-picture').length >= 4 || null, { message: 'the card with both rows' });
  await settle(page, 300);
  const problems = shown(await fitProblems(page)).filter((p) => p.where.includes('what-changed'));
  assert.deepEqual(problems.map((p) => describe("What's new", p)), [], "everything on What's new fits on a 320 px phone");
  await page.close();
}

export async function phoneFits(ctx) {
  assert.deepEqual(await checkEverything(ctx, { width: 375, height: 812 }), [], 'everything fits on a phone');
}

export async function largestTextFits(ctx) {
  assert.deepEqual(await checkEverything(ctx, { width: 375, height: 812 }, { textSize: 32 }), [], 'everything fits with the largest book text');
}

/** A new page with the largest book text and the phone's own text at 200 % (the root font doubled), before the app loads. */
async function largestTextAt200(ctx, size) {
  const page = await ctx.newPage(size);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('hilight-text-size', '32'); } catch {}
      document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html { font-size: 200% !important; }'; document.head.append(s); });`,
  });
  return page;
}

/** Each entry of the open Contents: how wide its name is, in its own letters' size, and whether its pages lie over it. */
const contentsRows = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#toc-panel .toc-link')].map((link) => {
      const name = link.querySelector('.toc-name');
      const pages = link.querySelector('.toc-pages')?.getBoundingClientRect();
      const n = name.getBoundingClientRect();
      const em = parseFloat(getComputedStyle(name).fontSize);
      const over = pages && pages.left < n.right - 1 && pages.right > n.left + 1 && pages.top < n.bottom - 1 && pages.bottom > n.top + 1;
      return { name: name.textContent.trim(), ems: Math.round((n.width / em) * 10) / 10, over: Boolean(over) };
    }),
  );

/**
 * The largest book text with the phone's own text at 200 % (iPhone's Larger Text, Android's font size, a browser's text
 * zoom: the root font doubles). Where text grows, a control's height is its least and a row of controls wraps; text is
 * never placed at a fixed offset under another (edge paths, readers 5 to 7). The places that broke here: Contents' rows,
 * the low word panel's buttons, Vocabulary's "when you began" under its bar, the practice steps in Settings, and the
 * last row of a place ("‹ Settings" and Close).
 */
export async function largestTextWithPhoneTextAt200Fits(ctx) {
  const page = await largestTextAt200(ctx, { width: 375, height: 812 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  const found = [];
  const look = async (label, within) => {
    await settle(page, 400);
    for (const p of shown(await fitProblems(page, { within }))) found.push(describe(label, p));
  };

  // The low word panel: Listen, Translate sentence and Details all on the screen, each round its words.
  const word = await page.wordRect('remitente', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => document.querySelector('.hl-popup .word-panel-low-actions'), { message: 'the low word panel', timeout: 8000 });
  await look('the low word panel', '.word-panel-low-actions');
  const details = await page.evaluate(() => window.__e2e.button('Details', '.hl-popup').getBoundingClientRect().toJSON());
  assert.ok(details.right <= 375 + 1, `Details is on the screen (its right edge at ${Math.round(details.right)})`);
  await closeAll(page);

  // Contents: each chapter's name keeps room for a word or two, and its pages never lie over it.
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents', timeout: 10_000 });
  await look('Contents', '#toc-panel');
  const rows = await contentsRows(page);
  assert.ok(rows.length > 0, 'Contents lists the chapters');
  for (const row of rows) assert.ok(row.ems >= 4 && !row.over, `"${row.name}" has room and nothing over it (${JSON.stringify(row)})`);
  await closeAll(page);

  // Vocabulary: "when you began" under the bar, above the key, not on it.
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-share'), { message: 'Vocabulary', timeout: 10_000 });
  await look('Vocabulary', '.vt-share');
  const share = await page.evaluate(() => {
    const label = document.querySelector('#vocab-panel .vt-share-began-label')?.getBoundingClientRect();
    const key = document.querySelector('#vocab-panel .vt-share-key').getBoundingClientRect();
    return label ? { label: Math.round(label.bottom), key: Math.round(key.top) } : null;
  });
  if (share) assert.ok(share.label <= share.key, `"when you began" ends above the key (${JSON.stringify(share)})`);
  await closeAll(page);

  // Settings, Practice: the practice steps of each level, and the last row with "‹ Settings" and Close.
  await openSettingsAt(page, 'reading');
  await turnSettingsTo(page, 'practice');
  await look('Settings, practice', '.level-practice');
  await page.evaluate(() => document.querySelector('.modal .modal-body').scrollTo(0, 1e6));
  await look('Settings, practice, at its end', '.level-practice');
  await look('Settings, practice', '.frame-last');
  await closeAll(page);
  await page.close();
  assert.deepEqual(found, [], 'everything checked fits with the largest book text and the phone text at 200 %');
}

/**
 * The same in a book whose chapters are in parts, on a 320 px phone: a nested entry starts further in, so where the
 * name would be squeezed the number goes above it, and the pages and › under it. Each name keeps room for a word.
 */
export async function largestTextWithPhoneTextAt200ContentsOfABookWithParts(ctx) {
  const page = await largestTextAt200(ctx, { width: 320, height: 568 });
  // The well-used reader's backup, restored into this page, whose text was made large before the app loaded.
  await openFullReader({ ...ctx, newPage: async () => page }, {});
  await openPlace(page, 'Contents', '#toc-panel.open');
  await page.evaluate(() => document.querySelectorAll('#toc-panel .toc-toggle[aria-expanded="false"]').forEach((b) => b.click()));
  await settle(page, 400);
  const rows = await contentsRows(page);
  assert.ok(rows.length > 10, `Contents lists the parts' chapters (${rows.length})`);
  for (const row of rows) assert.ok(row.ems >= 3.5 && !row.over, `"${row.name}" has room and nothing over it (${JSON.stringify(row)})`);
  await page.close();
}

export async function laptopFits(ctx) {
  assert.deepEqual(await checkEverything(ctx, { width: 1280, height: 800, mobile: false }), [], 'everything fits on a laptop');
}
