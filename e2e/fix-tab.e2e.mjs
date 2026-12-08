/**
 * The word panel's Fix tab (stories FX1 to FX6): a fifth tab with what can look wrong in the reader's words, the
 * outline tool with its preview, "Looked up as" with Only here or Every, the low line's choice of two dictionary
 * forms, F on a computer, and Make it one word for a phrase. Phone size with touch unless a test says desktop.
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
  assert.deepEqual(await tabs(page), ['Context', 'Define', 'Forms', 'Family', 'Note']);
  await shot(page, 'phone-1-tabs');
}

export async function fixListsWhatCanLookWrongInTheReadersWords(ctx) {
  const page = await openBook(ctx);
  await openWord(page, 'casa');
  await openFix(page);
  const rows = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.fix-row-title')].map((r) => r.textContent.trim()));
  assert.deepEqual(rows, ['The word is split in the wrong place', 'It is looked up as the wrong word', 'The definition does not fit this sentence', 'Ignore']);
  await shot(page, 'phone-2-fix-list');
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
  await page.clickButton('The word is split in the wrong place', { within: '.hl-popup', partial: true });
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
  await page.clickButton('It is looked up as the wrong word', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-where') !== null, { message: 'the Where row' });
  const pressed = () => page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.joined-row button[aria-pressed="true"]')].map((b) => b.textContent.trim()));
  assert.deepEqual(await pressed(), ['Only here', 'era'], 'Only here and the form in use are picked');
  await shot(page, 'phone-4-looked-up-as');
  await page.clickButton('ser', { within: '.hl-popup' });
  await page.waitFor(() => (localStorage.getItem('hilight-corrections') ?? '').includes('ser'), { message: 'the correction kept' });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-corrections')).es.forms);
  assert.deepEqual(stored, [{ printed: 'era', form: 'ser', at: ['letra', 'elegante'] }]);
}

export async function theLowLineOffersTheOtherDictionaryForm(ctx) {
  const page = await openBook(ctx);
  await openWord(page, 'era');
  const offer = () => page.evaluate(() => [...(window.__e2e.popup()?.querySelectorAll('.word-panel-low-forms button') ?? [])].map((b) => `${b.textContent.trim()}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`));
  assert.deepEqual(await offer(), ['era*', 'ser']);
  await shot(page, 'phone-5-low-offer');
  await page.clickButton('ser', { within: '.hl-popup' });
  await page.waitFor(() => (localStorage.getItem('hilight-corrections') ?? '').includes('ser'), { message: 'the correction kept' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-forms button[aria-pressed="true"]')?.textContent.trim() === 'ser', { message: 'ser pressed now' });
  await shot(page, 'phone-6-low-offer-picked');
}

/**
 * The two forms sit on a row of their own under the line (Ane, 7 Dec): the definition keeps the whole line, even on a
 * 320 px phone, the row is drawn whole, and stepping on to a word without forms leaves Next where it was.
 */
export async function theFormsLeaveTheDefinitionTheWholeLine(ctx) {
  const page = await openBook(ctx, { width: 320, height: 690 });
  await openWord(page, 'era');
  const layout = () =>
    page.evaluate(() => {
      const popup = window.__e2e.popup();
      const box = (el) => (el ? el.getBoundingClientRect().toJSON() : null);
      const gloss = popup.querySelector('.word-panel-low-gloss');
      return {
        word: box(popup.querySelector('.word-panel-low-word')),
        gloss: box(gloss),
        cut: gloss ? gloss.scrollWidth > gloss.clientWidth + 1 : null,
        line: box(popup.querySelector('.word-panel-low')),
        forms: box(popup.querySelector('.word-panel-low-forms')),
        formsLine: box(popup.querySelector('.word-panel-low-forms-line')),
        next: box(popup.querySelector('[aria-label="Next word"]')),
      };
    });
  const before = await layout();
  assert.ok(before.forms, 'era offers its two forms');
  assert.ok(before.forms.top >= before.word.bottom, 'the forms are under the word, not beside it');
  assert.ok(!before.cut || before.gloss.right - before.gloss.left > (before.line.right - before.line.left) * 0.5, `the definition is whole or has more than half the line: ${JSON.stringify(before)}`);
  assert.ok(before.forms.bottom <= before.formsLine.bottom + 0.5 && before.forms.bottom <= before.line.bottom + 0.5, 'the row is drawn whole, not clipped');
  await shot(page, 'phone-7-forms-under-320');
  await page.click(before.next.x + before.next.width / 2, before.next.y + before.next.height / 2);
  await page.waitFor(() => !/\bera\b/.test(window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent ?? 'era'), { message: 'the next word' });
  await page.settled({ atLeast: 500 });
  const after = await layout();
  assert.equal(after.forms, null, 'the next word offers no forms');
  assert.deepEqual([after.next.x, after.next.y], [before.next.x, before.next.y], 'Next stays under the finger');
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
  await page.clickButton('It is looked up as the wrong word', { within: '.hl-popup', partial: true });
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
