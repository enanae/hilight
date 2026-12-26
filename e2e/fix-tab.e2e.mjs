/**
 * The word panel's Fix (stories FX1 to FX6): the low panel's Fix button opens a step with what can look wrong in the
 * reader's words, the outline tool with its preview, "Look it up as another word" (under Definition's list) with This
 * sentence or Every (no longer on the low line, Ane 10 Dec), and F on a computer. Phone size with touch unless a test
 * says desktop.
 * FIX_SHOTS=<dir> writes screenshots for the design audit.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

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

async function openFix(page) {
  // Fix is a button of the low word panel (WP2), which opens the Fix step.
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix tab' });
}

export async function theLowPanelHasFixAndNoTabs(ctx) {
  // Fix is a button of the low word panel (WP2), the only word panel since 10 Dec (Ane).
  const page = await openBook(ctx);
  await openWord(page, 'casa');
  assert.ok(await page.buttonCenter('Fix', { within: '.hl-popup' }), 'Fix in the low word panel');
  assert.deepEqual(await tabs(page), []);
  await shot(page, 'phone-1-low');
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
  // Ane, 10 Dec: Fix is a step of its own: no tabs, no levels, "‹ Back" and Close; the definitions its Definition row
  // opens have "‹ Fix".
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
}

/** The boxes of the panel's way back and Close, and what stands under the middle of a box once the panel has moved on. */
const navBoxes = (page) =>
  page.evaluate(() => {
    const box = (b) => {
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const popup = window.__e2e.popup();
    return { back: box(popup.querySelector('.panel-nav-back')), close: box(popup.querySelector('.panel-nav-close')) };
  });
const nameAt = (page, { x, y, w, h }) =>
  page.evaluate(({ px, py }) => {
    const b = document.elementFromPoint(px, py)?.closest('button');
    return b ? (b.getAttribute('aria-label') ?? b.textContent.trim()) : null;
  }, { px: x + w / 2, py: y + h / 2 });

/**
 * Ane's rule (18 Dec): Back, pressed, must not leave Close under the finger. Close keeps its place on the word and on
 * the Fix step, and where Back was the word's own moves stand (‹, Next word), never Close.
 */
async function backLeavesNoCloseUnderTheFinger(page) {
  await openWord(page, 'casa');
  const word = await navBoxes(page);
  await openFix(page);
  await page.settled({ atLeast: 300 });
  const step = await navBoxes(page);
  assert.deepEqual(step.close, word.close, 'Close keeps its place on the Fix step');
  await page.clickButton('Back to the word', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') === null, { message: 'the word again' });
  await page.settled({ atLeast: 300 });
  const under = await nameAt(page, step.back);
  assert.notEqual(under, 'Close', 'Close is not where Back was');
  assert.ok(under === null || /word/.test(under), `under the finger: ${under}`);
}

export async function backLeavesNoCloseUnderTheFingerOnAPhone(ctx) {
  await backLeavesNoCloseUnderTheFinger(await openBook(ctx));
}

export async function backLeavesNoCloseUnderTheFingerOnAComputer(ctx) {
  await backLeavesNoCloseUnderTheFinger(await openBook(ctx, DESKTOP));
}

/** A Japanese verb with its reading and dictionary form pushed Listen outside the panel on an iPad (first visits, 24 Dec 2026). */
export async function listenStaysInsideThePanelBesideALongHeading(ctx) {
  const page = await openBook(ctx, { width: 820, height: 1180, mobile: true });
  await openWord(page, 'casa');
  await openFix(page);
  const listenAndPanel = await page.evaluate(() => {
    const panel = window.__e2e.popup();
    // As long as "伸ばしている · のばしている → 伸ばす · のばす", which needs a download to come up here.
    panel.querySelector('.word-panel-word .hl-popup-word').append(' · のばしている → 伸ばす · のばすのばすのばす');
    const listen = panel.querySelector('.word-panel-say').getBoundingClientRect();
    return { listenRight: listen.right, listenWidth: listen.width, panelRight: panel.getBoundingClientRect().right };
  });
  assert.ok(listenAndPanel.listenWidth > 0, 'Listen is in the panel');
  assert.ok(listenAndPanel.listenRight <= listenAndPanel.panelRight, `Listen inside the panel's edge: ${JSON.stringify(listenAndPanel)}`);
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
  await page.clickButton('If no definition fits, look it up as another word', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-where') !== null, { message: 'the Where row' });
  const pressed = () => page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.joined-row button[aria-pressed="true"]')].map((b) => b.textContent.trim()));
  assert.deepEqual(await pressed(), ['This sentence', 'era'], 'This sentence and the form in use are picked');
  await shot(page, 'phone-4-looked-up-as');
  await page.clickButton('ser', { within: '.hl-popup' });
  await page.waitFor(() => (localStorage.getItem('hilight-corrections') ?? '').includes('ser'), { message: 'the correction kept' });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-corrections')).es.forms);
  assert.deepEqual(stored, [{ printed: 'era', form: 'ser', at: ['letra', 'elegante'] }]);
}

/**
 * Escape on "Look it up as another word", opened from the definitions, goes back one step, to the definitions, not two
 * steps to the Fix list (red team 21 Dec, L9). Laptop, keyboard.
 */
export async function escapeOnAnotherWordGoesBackToTheDefinitions(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await openWord(page, 'era');
  await openFix(page);
  await page.clickButton('Definition', { within: '.hl-popup', partial: true });
  await page.clickButton('If no definition fits, look it up as another word', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-fix-input') !== null, { message: 'the field' });
  await page.evaluate(() => window.__e2e.popup().querySelector('.word-fix-input').focus());
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-fix-input') === null, { message: 'the tool closed' });
  await page.settled({ atLeast: 200 });
  const where = await page.evaluate(() => ({
    list: window.__e2e.popup()?.querySelector('.fix-tab') !== null,
    another: [...(window.__e2e.popup()?.querySelectorAll('button') ?? [])].some((b) => b.textContent.includes('look it up as another word')),
  }));
  assert.deepEqual(where, { list: false, another: true }, 'back on the definitions, with the row that opened the tool');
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

/**
 * A word low on the page on a computer: the card grows upwards for Fix, so the list shows whole, and its Close stays
 * under the pointer.
 */
export async function aComputerCardGrowsUpwardsForFix(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await openWord(page, 'era');
  const measure = () =>
    page.evaluate(() => {
      const p = window.__e2e.popup();
      const body = p.querySelector('.hl-popup-body');
      const close = p.querySelector('.panel-nav-close').getBoundingClientRect();
      const word = window.__e2e.words('era')[0].getBoundingClientRect();
      const card = p.getBoundingClientRect();
      return { scrolls: body.scrollHeight > body.clientHeight + 1, over: body.scrollHeight - body.clientHeight, closeTop: Math.round(close.top), cardTop: card.top, cardBottom: card.bottom, wordTop: word.top };
    });
  const here = await measure();
  assert.ok(here.cardBottom <= here.wordTop, `the card is above era (${JSON.stringify(here)})`);
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix step' });
  await page.settled({ atLeast: 300 });
  const fix = await measure();
  assert.equal(fix.closeTop, here.closeTop, 'Close stays under the pointer');
  assert.equal(fix.scrolls, false, `the Fix list shows whole (${fix.over} px over)`);
  await shot(page, 'desktop-2-fix-low-word');
  await page.clickButton('Definition', { within: '.hl-popup', partial: true });
  await page.clickButton('If no definition fits, look it up as another word', { within: '.hl-popup', partial: true });
  await page.settled({ atLeast: 300 });
  const tool = await measure();
  await shot(page, 'desktop-3-tool-low-word');
  assert.equal(tool.closeTop, here.closeTop, 'Close stays put with a tool open');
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
}


/**
 * A word near the top of the page on a computer: its card has no room above to grow into, so the Fix step and the
 * definitions it opens grow downwards instead, beside the word, and show whole (design check, 17 Dec: "household,
 * family" was cut through its letters in a strip 70 px tall with its own scroll bar).
 */
export async function aComputerCardNearTheTopGrowsDownForFix(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await openWord(page, 'casa');
  const measure = () =>
    page.evaluate(() => {
      const p = window.__e2e.popup();
      const body = p.querySelector('.hl-popup-body');
      const word = window.__e2e.words('casa')[0].getBoundingClientRect();
      const card = p.getBoundingClientRect();
      const coversWord = card.left < word.right && card.right > word.left && card.top < word.bottom && card.bottom > word.top;
      return { over: Math.round(body.scrollHeight - body.clientHeight), cardTop: Math.round(card.top), coversWord };
    });
  const here = await measure();
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix step' });
  await page.settled({ atLeast: 300 });
  const fix = await measure();
  assert.ok(fix.over <= 1, `the Fix list shows whole (${JSON.stringify({ here, fix })})`);
  assert.equal(fix.coversWord, false, 'the card stays clear of the word');
  await page.clickButton('Definition', { within: '.hl-popup .fix-tab' });
  await page.settled({ atLeast: 300 });
  const defs = await measure();
  await shot(page, 'desktop-4-definitions-top-word');
  assert.ok(defs.over <= 1, `the definitions show whole (${JSON.stringify(defs)})`);
  assert.equal(defs.coversWord, false, 'the card stays clear of the word');
}

/**
 * Fix from the keyboard alone (Ane, 18 Dec: "pressing enter here to enter the definition menu does not work. i told you
 * all actions should be possible to navigate intuitively with the keyboard"): F starts on the first row, ↓ and ↑ move
 * between the rows, Enter opens the row; in Definitions, focus starts on the definition shown, ↓ moves on, Enter picks.
 */
export async function theKeyboardMovesThroughFixAndItsDefinitions(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await openWord(page, 'casa');
  const focused = () => page.evaluate(() => { const f = document.activeElement; return f?.closest('.hl-popup') ? (f.querySelector('.fix-row-title') ?? f).textContent.trim() : null; });
  await page.key('f');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix tab after F' });
  assert.equal(await focused(), 'Definition', 'F starts on the first row');
  await page.key('ArrowDown');
  assert.equal(await focused(), 'Word splits', '↓ to the next row');
  await page.key('ArrowUp');
  assert.equal(await focused(), 'Definition', '↑ back');
  await page.key('Enter');
  await page.waitFor(() => window.__e2e.popup()?.querySelectorAll('.meanings-pick').length > 1, { message: 'Enter opened the definitions' });
  const shown = await page.evaluate(() => document.activeElement?.classList.contains('meanings-pick') && document.activeElement.getAttribute('aria-pressed'));
  assert.equal(shown, 'true', 'focus starts on the definition shown');
  await page.key('ArrowDown');
  const next = await page.evaluate(() => { const rows = [...window.__e2e.popup().querySelectorAll('.meanings-pick')]; return rows.indexOf(document.activeElement); });
  assert.ok(next > 0, '↓ to another definition');
  await page.key('Enter');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.meanings-picked:not(.not-yet)'), { message: 'Enter picked it' });
}
