/**
 * The word panel's Fix tab (stories FX1 to FX6): a fifth tab with what can look wrong in the reader's words, the
 * outline tool with its preview, "Look it up as another word" (under Definition's list) with This sentence or Every (no longer on the low line, Ane 10 Dec), F on a
 * computer, and Make it one word for a phrase. Phone size with touch unless a test says desktop.
 * FIX_SHOTS=<dir> writes screenshots for the design audit.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const DESKTOP = { width: 1280, height: 800, mobile: false };
const SHOTS = process.env.FIX_SHOTS ?? '';

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot(`${SHOTS}/${name}.png`);
}

async function openBook(ctx, size = {}, theme = null) {
  const page = await ctx.newPage(size);
  if (theme) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}) } catch {}` });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

/** Open a word's panel (a hold on a phone, a right-click on a computer) and wait for its lookup. */
async function openWord(page, text, nth = 0) {
  const word = await page.wordRect(text, nth, { scroll: true });
  if (page.mobile) await page.longPress(word.x, word.y);
  else await page.rightClick(word.x, word.y);
  await page.waitFor((t) => (window.__e2e.popup()?.textContent ?? '').includes(t) && !/Looking up/.test(window.__e2e.popup().textContent), { message: `the panel of "${text}"` }, text);
  await page.settled({ atLeast: 400 });
}

const tabs = (page) => page.evaluate(() => [...(window.__e2e.popup()?.querySelectorAll('[role="tab"]') ?? [])].map((t) => t.textContent.trim()));
const panelText = (page) => page.evaluate(() => window.__e2e.popup()?.textContent ?? '');
/** The panel's text above its levels: Ignore stands beside the levels for every tab (R18 Q7). */
const tabText = (page) => page.evaluate(() => window.__e2e.popup()?.querySelector('.hl-popup-body')?.textContent ?? '');

async function openFix(page) {
  // On a phone, Fix is a button of the low word panel (WP2), which opens the page at the Fix tab's content.
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix tab' });
}

export async function aWordsPageHasNoFixTabAndTheLowPanelHasFix(ctx) {
  // Word panel round (WP2, WP7): Fix is a button of the low word panel; the page it grows into has no Fix tab.
  const page = await openBook(ctx);
  await openWord(page, 'casa');
  assert.ok(await page.buttonCenter('Fix', { within: '.hl-popup' }), 'Fix in the low word panel');
  await page.wholeSheet();
  assert.deepEqual(await tabs(page), ['Context', 'Define', 'Forms']);
  await shot(page, 'phone-1-tabs');
}

export async function fixListsWhatCanLookWrongInTheReadersWords(ctx) {
  const page = await openBook(ctx);
  await openWord(page, 'casa');
  await openFix(page);
  const rows = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.fix-row-title')].map((r) => r.textContent.trim()));
  assert.deepEqual(rows, ['Definition', 'Word splits']);
  await shot(page, 'phone-2-fix-list');
}

export async function fixFromTheLowPanelIsAStepOfItsOwn(ctx) {
  // Ane, 10 Dec: Fix opened inside the old page, with its tabs (none pressed) and the level row. It is a step of its
  // own: no tabs, no levels, "‹ Back" and Close; the definitions its "does not fit" row opens have "‹ Fix".
  const page = await openBook(ctx);
  await openWord(page, 'casa');
  await openFix(page);
  await page.settled({ atLeast: 300 });
  const bare = () => page.evaluate(() => ({ tabs: window.__e2e.popup().querySelectorAll('[role="tab"]').length, levels: window.__e2e.popup().querySelectorAll('.word-panel-levels').length }));
  assert.deepEqual(await bare(), { tabs: 0, levels: 0 }, 'the Fix step has no tabs and no levels');
  assert.ok(await page.buttonCenter('Back to the word', { within: '.hl-popup' }), '‹ Back to the word');
  assert.ok(await page.buttonCenter('Close', { within: '.hl-popup' }), 'Close');
  await shot(page, 'phone-2b-fix-step');
  await page.clickButton('Definition', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') === null, { message: 'the definitions' });
  await page.settled({ atLeast: 300 });
  assert.deepEqual(await bare(), { tabs: 0, levels: 0 }, 'the definitions from Fix have no tabs and no levels');
  await shot(page, 'phone-2c-fix-definitions');
  await page.clickButton('Back to the Fix list', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'back on the Fix list' });
  await page.clickButton('Back to the word', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.classList.contains('word-panel-low-sheet'), { message: 'the low word panel again' });
  await page.settled({ atLeast: 300 });
  assert.ok(await page.buttonCenter('Fix', { within: '.hl-popup' }), 'the low panel with its Fix button');
  // Pulled up now, it is the word's page with its tabs, on Context.
  await page.wholeSheet();
  assert.deepEqual(await tabs(page), ['Context', 'Define', 'Forms']);
  assert.equal(await page.evaluate(() => window.__e2e.popup().querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim()), 'Context');
}

export async function formsNoLongerHoldsTheFixes(ctx) {
  const page = await openBook(ctx);
  await openWord(page, 'casa');
  await page.wholeSheet();
  await page.clickButton('Forms', { within: '.hl-popup' });
  await page.settled({ atLeast: 200 });
  const text = await tabText(page);
  assert.ok(text.length > 0, 'the Forms tab has text');
  assert.ok(!/Fix this word|Ignore|Counts as/.test(text), `Forms has none of the fixes: ${text}`);
}

export async function theOutlineToolCutsAWordAfterShowingTheChange(ctx) {
  const page = await openBook(ctx);
  await openWord(page, 'casa');
  await openFix(page);
  await page.clickButton('Word splits', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-gap') !== null, { message: 'the gaps between the letters' });
  assert.match(await panelText(page), /As it is now/);
  const split = () => page.evaluate(() => window.__e2e.popup().querySelector('.fix-split').disabled);
  assert.equal(await split(), true, 'Split waits for a gap');
  const gap = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelectorAll('.fix-gap')[1]));
  assert.ok(gap.height >= 44, `a gap is a 44 px target (${gap.height})`);
  await page.click(gap.x, gap.y);
  await page.settled({ atLeast: 150 });
  assert.match(await panelText(page), /After the change/);
  assert.equal(await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.fix-preview b')].map((b) => b.textContent).join('|')), 'ca|sa');
  await shot(page, 'phone-3-outline-tool');
  await page.clickButton('Split', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.words('ca').length > 0, { message: 'casa cut into ca and sa' });
  await page.clickButton('Undo', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.words('casa').length > 0, { message: 'the undo puts casa back' });
}

export async function lookedUpAsCanHoldOnlyHere(ctx) {
  const page = await openBook(ctx);
  await openWord(page, 'era');
  await openFix(page);
  await page.clickButton('Definition', { within: '.hl-popup', partial: true });
  await page.clickButton('None fit? Look it up as another word', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-where') !== null, { message: 'the Where row' });
  const pressed = () => page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.joined-row button[aria-pressed="true"]')].map((b) => b.textContent.trim()));
  assert.deepEqual(await pressed(), ['This sentence', 'era'], 'This sentence and the form in use are picked');
  await shot(page, 'phone-4-looked-up-as');
  await page.clickButton('ser', { within: '.hl-popup' });
  await page.waitFor(() => (localStorage.getItem('hilight-corrections') ?? '').includes('ser'), { message: 'the correction kept' });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-corrections')).es.forms);
  assert.deepEqual(stored, [{ printed: 'era', form: 'ser', at: ['letra', 'elegante'] }]);
}

/** The low line offers no dictionary forms: "Looked up as" is on the Fix screen only (Ane, 10 Dec). */
export async function theLowLineLeavesTheDictionaryFormToFix(ctx) {
  const page = await openBook(ctx);
  await openWord(page, 'era');
  const said = await page.evaluate(() => window.__e2e.popup()?.querySelector('.word-panel-low')?.textContent ?? '');
  assert.match(said, /era/);
  assert.doesNotMatch(said, /Looked up as/, 'no Looked up as on the low line');
}

export async function fOpensTheFixTabOnAComputer(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await openWord(page, 'casa');
  await page.key('f');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix tab after F' });
  await shot(page, 'desktop-1-fix');
}

export async function aPhraseCanBeMadeOneWord(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await openWord(page, 'casa', 1);
  await page.key('ArrowRight', { shift: true });
  await page.waitFor(() => /casa pequeña/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the phrase casa pequeña' });
  await page.clickButton('Words', { within: '.hl-popup' });
  await page.clickButton('Make it one word', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.words('casa pequeña').length > 0, { message: 'casa pequeña as one word' });
}

/**
 * A word low on the page on a computer: the card above it was held at Here's height and the Fix list scrolled inside
 * it. The card grows upwards for Fix, so the list shows whole, and its tabs, levels and ‹ Close › stay put.
 */
export async function aComputerCardGrowsUpwardsForFix(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await openWord(page, 'era');
  const measure = () =>
    page.evaluate(() => {
      const p = window.__e2e.popup();
      const body = p.querySelector('.hl-popup-body');
      const tabs = p.querySelector('.word-panel-tabs').getBoundingClientRect();
      const word = window.__e2e.words('era')[0].getBoundingClientRect();
      const card = p.getBoundingClientRect();
      return { scrolls: body.scrollHeight > body.clientHeight + 1, over: body.scrollHeight - body.clientHeight, tabsTop: Math.round(tabs.top), cardTop: card.top, cardBottom: card.bottom, wordTop: word.top };
    });
  const here = await measure();
  assert.ok(here.cardBottom <= here.wordTop, `the card is above era (${JSON.stringify(here)})`);
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix tab' });
  await page.settled({ atLeast: 300 });
  const fix = await measure();
  assert.equal(fix.tabsTop, here.tabsTop, 'the tabs stay under the pointer');
  assert.equal(fix.scrolls, false, `the Fix list shows whole (${fix.over} px over)`);
  await shot(page, 'desktop-2-fix-low-word');
  await page.clickButton('Definition', { within: '.hl-popup', partial: true });
  await page.clickButton('None fit? Look it up as another word', { within: '.hl-popup', partial: true });
  await page.settled({ atLeast: 300 });
  const tool = await measure();
  await shot(page, 'desktop-3-tool-low-word');
  assert.equal(tool.tabsTop, here.tabsTop, 'the tabs stay put with a tool open');
  // On a short laptop screen the tool may scroll a little inside the card, as the Fix list can (product owner, 7 Dec):
  // its last row, the field and Save, is reached by scrolling the card's body.
  const reached = await page.evaluate(() => {
    const body = window.__e2e.popup().querySelector('.hl-popup-body');
    body.scrollTop = body.scrollHeight;
    const b = body.getBoundingClientRect();
    const last = body.querySelector('.word-fix-form').getBoundingClientRect();
    return last.top >= b.top - 0.5 && last.bottom <= b.bottom + 0.5;
  });
  assert.ok(reached, `the tool's last row is reached by scrolling inside the card (${tool.over} px over)`);
  await page.evaluate(() => (window.__e2e.popup().querySelector('.hl-popup-body').scrollTop = 0));
  await page.clickButton('Context', { within: '.hl-popup' });
  await page.settled({ atLeast: 300 });
  assert.equal((await measure()).tabsTop, here.tabsTop, 'back on Here, the tabs are where they were');
}

/** On a phone, a phrase made one word from its whole panel comes back as the whole panel, not low (iPhone check, 6 Dec). */
export async function aPhraseMadeOneWordKeepsTheWholePanel(ctx) {
  const page = await openBook(ctx);
  await openWord(page, 'casa', 1);
  await page.key('ArrowRight', { shift: true });
  await page.waitFor(() => /casa pequeña/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the phrase casa pequeña' });
  await page.wholeSheet();
  await page.clickButton('Words', { within: '.hl-popup' });
  await page.clickButton('Make it one word', { within: '.hl-popup', reveal: true });
  await page.waitFor(() => window.__e2e.words('casa pequeña').length > 0, { message: 'casa pequeña as one word' });
  await page.settled({ atLeast: 400 });
  const state = await page.evaluate(() => ({ low: window.__e2e.popup()?.classList.contains('word-panel-low-sheet'), tabs: window.__e2e.popup()?.querySelector('.word-panel-tabs') !== null }));
  assert.deepEqual(state, { low: false, tabs: true }, 'the whole panel, with its tabs');
}
