/**
 * The definition popup's layout (story D.3, layout A): a header with the word,
 * a "⋯" menu and the close button; the definition, which scrolls; under it
 * one state line, the levels, and Previous and Next, which do not. The state
 * line comes first so that the levels and Previous / Next stay at the same
 * height whether it is there or not. Phone size
 * (375 × 812, touch) and desktop size (1000 × 700, mouse).
 */
import assert from 'node:assert/strict';

const DESKTOP = { width: 1000, height: 700, mobile: false };
const PHONE = { width: 375, height: 812, mobile: true };

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const SIX_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 4, name: 'Almost there', color: 'blue', style: 'highlight' },
  { id: 5, name: 'Tricky', color: 'red', style: 'underline' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/** A section of an entry as Wiktionary's REST API gives it, for the stand-in dictionary. */
const section = (partOfSpeech, senses) => ({ partOfSpeech, language: 'Spanish', definitions: senses.map((definition) => ({ definition, examples: [] })) });

/** A long entry: two sections of three long senses (the most the popup shows), more than the sheet's default height holds. */
const LONG_ENTRY = {
  es: [
    section('Noun', [
      'time (the indefinite continued progress of existence and events in the past, present and future regarded as a whole, as measured by clocks and calendars)',
      'weather (the state of the atmosphere at a given place and time, with respect to temperature, wind, cloudiness and precipitation)',
      'tense (a grammatical category that places the action or state expressed by a verb in the past, present or future)',
    ]),
    section('Noun', [
      'half (one of the two equal periods into which a football, basketball or hockey match is divided, and in which the players keep the ball in play)',
      'movement (one of the main sections of a symphony, sonata or other long musical work, each with its own tempo and character)',
      "stage (a distinct period in the development or course of a process, a project or a person's life, as marked off from those before and after it)",
    ]),
  ],
};

async function openBook(ctx, size, settings = null) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  if (settings) {
    await page.evaluate((s) => {
      for (const [key, value] of Object.entries(s)) localStorage.setItem(key, value);
    }, settings);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** Long press a word (scrolled into the middle first) and wait until its entry or its miss shows. */
async function define(page, text) {
  const rect = await page.wordRect(text, 0, { scroll: true });
  assert.ok(rect, `"${text}" is in the book`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => {
    const popup = window.__e2e.popup();
    return popup !== null && popup.querySelector('.hl-popup-loading') === null && popup.querySelector('.hl-popup-controls') !== null;
  }, { message: `the definition of ${text}`, timeout: 8000 });
  // The sheet has settled at its height.
  await new Promise((resolve) => setTimeout(resolve, 300));
  // These tests are about the whole panel: a phone's sheet opens low (story LP1).
  await page.wholeSheet();
}

/** The boxes of the popup, its body, and every control of the part under the body. */
function boxes(page) {
  return page.evaluate(() => {
    const h = window.__e2e;
    const popup = h.popup();
    const controls = [...popup.querySelectorAll('.hl-popup-controls button')].filter(h.visible);
    return {
      popup: h.rect(popup),
      viewport: { width: innerWidth, height: document.documentElement.clientHeight },
      sheet: popup.classList.contains('hl-popup-sheet'),
      body: { ...h.rect(popup.querySelector('.hl-popup-body')), scrolls: popup.querySelector('.hl-popup-body').scrollHeight > popup.querySelector('.hl-popup-body').clientHeight + 1 },
      controls: controls.map((b) => ({ name: b.getAttribute('aria-label') ?? h.text(b).trim(), ...h.rect(b), clipped: b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1 })),
    };
  });
}

/** Every control wholly inside the popup and the window, none cut inside itself, none overlapping another. */
function assertWhole(b, label) {
  assert.ok(b.controls.length > 0, `${label}: controls found`);
  for (const c of b.controls) {
    assert.ok(c.left >= b.popup.left - 0.5 && c.right <= b.popup.right + 0.5, `${label}: "${c.name}" within the popup's width (${c.left}–${c.right} in ${b.popup.left}–${b.popup.right})`);
    assert.ok(c.top >= b.popup.top - 0.5 && c.bottom <= b.popup.bottom + 0.5, `${label}: "${c.name}" within the popup's height (${c.top}–${c.bottom} in ${b.popup.top}–${b.popup.bottom})`);
    assert.ok(c.right <= b.viewport.width + 0.5 && c.bottom <= b.viewport.height + 0.5, `${label}: "${c.name}" on screen`);
    assert.ok(!c.clipped, `${label}: "${c.name}" is not cut inside its button`);
  }
  for (const [i, a] of b.controls.entries()) {
    for (const c of b.controls.slice(i + 1)) {
      const overlap = Math.min(a.right, c.right) - Math.max(a.left, c.left) > 0.5 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 0.5;
      assert.ok(!overlap, `${label}: "${a.name}" and "${c.name}" do not overlap`);
    }
  }
}

/** Open the Fix tab's outline tool (story FX3): cut the word, or join it with the word next to it. */
async function openOutlineTool(page) {
  // On a phone, Fix is the low word panel's button (WP2): from the page, Back to the book first.
  const fix = await page.evaluate(() => window.__e2e.button('Fix', '.hl-popup') !== null);
  if (!fix) await page.clickButton('Back to the book', { within: '.hl-popup' });
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.clickButton('The word is split in the wrong place', { within: '.hl-popup', partial: true, reveal: true });
}

/** The tabs: by mouse and keyboard on the desktop, and on a phone Fix opens its tools in the tab and goes back. */
export async function tabsByMouseKeyboardAndTouch(ctx) {
  const desk = await openBook(ctx, DESKTOP);
  await define(desk, 'casa');
  const tabs = await desk.evaluate(() => [...document.querySelectorAll('.hl-popup .word-panel-tabs button')].map((b) => b.textContent));
  assert.deepEqual(tabs, ['Context', 'Define', 'Forms', 'Note', 'Fix'], 'the five tabs');
  await desk.clickButton('Fix', { within: '.hl-popup' });
  await desk.waitFor(() => document.querySelector('.hl-popup .fix-tab'), { message: 'the Fix tab' });
  for (const name of ['The word is split in the wrong place', 'It is looked up as the wrong word', 'Ignore'])
    assert.ok(await desk.evaluate((n) => window.__e2e.button(n, '.hl-popup', true) !== null, name), `Fix offers "${name}"`);
  // From the keyboard: Enter on a tab shows it; Escape closes the panel.
  await desk.evaluate(() => [...document.querySelectorAll('.hl-popup .word-panel-tabs button')].find((b) => b.textContent === 'Define').focus());
  await desk.key('Enter');
  await desk.waitFor(() => document.querySelector('.hl-popup .meanings-view'), { message: 'Meanings from the keyboard' });
  await desk.key('Escape');
  await desk.waitFor(() => window.__e2e.popup() === null, { message: 'Escape closes the panel' });

  // On a touch screen on a phone: Fix, a tool inside the tab with the levels still there, and back.
  const phone = await openBook(ctx, PHONE);
  await define(phone, 'casa');
  await openOutlineTool(phone);
  await phone.waitFor(() => document.querySelector('.hl-popup .fix-tool'), { message: 'the outline tool open' });
  const fix = await phone.evaluate(() => ({
    list: document.querySelector('.hl-popup .fix-row') !== null,
    levels: document.querySelector('.hl-popup .level-band') !== null,
    tab: document.querySelector('.hl-popup .word-panel-tabs [aria-selected="true"]')?.textContent ?? null,
  }));
  // Fix is the low word panel's button on a phone (WP2): the page it opens has no Fix tab, so none is pressed.
  assert.deepEqual(fix, { list: false, levels: true, tab: null }, 'the tool takes the place of the list, with no tab pressed');
  await phone.clickButton('Back to the Fix list', { within: '.hl-popup' });
  await phone.waitFor(() => document.querySelector('.hl-popup .fix-row') && !document.querySelector('.hl-popup .fix-tool'), { message: 'back to the list' });
}

/** "Whole sentence" takes a sentence of 15 words whole, with its punctuation; a sentence of one word too. */
export async function wholeSentenceLongAndOneWord(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await define(page, 'ventana');
  await page.key('s');
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase:'), { message: 'the sentence sheet' });
  const sheet = await page.evaluate(() => ({
    label: window.__e2e.popupLabel(),
    words: window.__e2e.root().querySelectorAll('.hl-phrase').length,
    limit: /up to 12 words/.test(window.__e2e.popup().textContent),
  }));
  assert.equal(sheet.label, 'Phrase: Cada mañana abría la ventana y miraba el agua, que corría despacio entre las piedras.');
  assert.equal(sheet.words, 15, 'all 15 words are in the phrase');
  assert.equal(sheet.limit, false, 'nothing says it was cut');
  // It can be saved like any phrase.
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'saved' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closed' });

  // A sentence of one word: "¡Marta!" (the exclamation marks are put into the page around the word for this test).
  await page.evaluate(() => {
    const marta = window.__e2e.words('Marta')[0];
    marta.before('¡');
    marta.after('!');
  });
  await define(page, 'Marta');
  await page.key('s');
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: ¡Marta!', { message: 'the one-word sentence in the sheet' });
  // No level for a one-word sentence; its word is in Words (story R12).
  assert.ok(await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-levels-none') !== null), 'no level to pick');
}

/** Six levels: one row of colour samples at 375 px and on the desktop card (Ane, 6 Dec, Row 3), every level whole. */
export async function sixLevelsFitAtPhoneAndDesktop(ctx) {
  for (const [label, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
    const page = await openBook(ctx, size, { 'hilight-levels': JSON.stringify(SIX_LEVELS) });
    await define(page, 'casa');
    const b = await boxes(page);
    const levels = b.controls.filter((c) => SIX_LEVELS.some((l) => l.name === c.name.replace(/^\d/, '')));
    assert.equal(levels.length, 6, `${label}: six level buttons shown`);
    const rows = [...new Set(levels.map((c) => Math.round(c.top)))];
    assert.equal(rows.length, 1, `${label}: in one row`);
    assertWhole(b, `${label}, six levels`);
    const perRow = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.level-band-row')].map((row) => row.querySelectorAll('button:not(.level-band-ignore)').length).filter((n) => n > 0));
    assert.deepEqual(perRow, [6], `${label}: one row of six`);
  }
}

/**
 * Press in place (Ane, 3 Dec: "pressing definition tab extends the card and moves the tab bar from under my
 * pointer"): switching tabs leaves the tabs, the levels and the bottom row exactly where they were, on a phone and on
 * a computer, for a long entry and a short one. The bottom row is ‹ Close › on a computer, and Back to the book on the
 * page that a phone's low word panel grows into (WP7).
 */
export async function tabsLevelsAndBottomRowStayPutFromTabToTab(ctx) {
  const saved = ctx.fixtures.definitions.tiempo;
  ctx.fixtures.definitions.tiempo = LONG_ENTRY;
  const where = (page) =>
    page.evaluate(() => {
      const popup = window.__e2e.popup();
      const box = (sel) => {
        const r = popup.querySelector(sel)?.getBoundingClientRect();
        return r ? [Math.round(r.left * 2) / 2, Math.round(r.top * 2) / 2, Math.round(r.width * 2) / 2, Math.round(r.height * 2) / 2] : null;
      };
      return { tabs: box('.word-panel-tabs'), levels: box('.level-band'), moves: box('.panel-nav') };
    });
  try {
    for (const [label, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
      const page = await openBook(ctx, size);
      for (const word of ['tiempo', 'casa']) {
        await define(page, word);
        const start = await where(page);
        assert.ok(start.tabs && start.levels && start.moves, `${label}, ${word}: the band is there`);
        for (const tab of label === 'phone' ? ['Define', 'Forms', 'Context', 'Forms', 'Define'] : ['Define', 'Forms', 'Note', 'Context', 'Forms', 'Define']) {
          await page.clickButton(tab, { within: '.hl-popup .word-panel-tabs' });
          await new Promise((resolve) => setTimeout(resolve, 350));
          assert.deepEqual(await where(page), start, `${label}, ${word}: after ${tab}, the tabs, levels and moves are where they were`);
        }
        await page.clickButton('Context', { within: '.hl-popup .word-panel-tabs' });
        // On a phone the page has no Close: Back to the book takes it low (WP9), where Close is.
        if (label === 'phone') {
          await page.clickButton('Back to the book', { within: '.hl-popup' });
          await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low'), { message: 'low again' });
        }
        await page.clickButton('Close', { within: '.hl-popup' });
        await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
      }
      await page.close();
    }
  } finally {
    if (saved === undefined) delete ctx.fixtures.definitions.tiempo;
    else ctx.fixtures.definitions.tiempo = saved;
  }
}

/**
 * A long definition: on Define the list scrolls in the body, and the levels and the bottom row stay on screen under it.
 * On a computer's card Here never scrolls (a long meaning is cut, and Define has all of it). On a phone, the page that
 * the low word panel grows into (WP7) shows each meaning and the sentence whole, as the large height did (bug check,
 * 4 Dec), and its body scrolls if it must; the bottom row there is Back to the book, in ‹ Close ›'s place.
 */
export async function longDefinitionKeepsControlsInView(ctx) {
  const saved = ctx.fixtures.definitions.tiempo;
  ctx.fixtures.definitions.tiempo = LONG_ENTRY;
  try {
    for (const [label, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
      const page = await openBook(ctx, size);
      await define(page, 'tiempo');
      if (label === 'phone') {
        const here = await boxes(page);
        assert.ok(here.controls.some((c) => c.name === 'Back to the book'), `${label}: Back to the book on Here`);
        assertWhole(here, `${label}, long definition on Here`);
        for (const c of here.controls) assert.ok(c.top >= here.body.bottom - 0.5, `${label}: "${c.name}" is under the body on Here, not under the fold`);
      } else assert.ok(!(await boxes(page)).body.scrolls, `${label}: Here does not scroll`);
      await page.clickButton('Define', { within: '.hl-popup' });
      await page.waitFor(() => document.querySelector('.hl-popup .meanings-view'), { message: 'Define' });
      const b = await boxes(page);
      assert.equal(b.sheet, label === 'phone', `${label}: sheet or card`);
      assert.ok(b.body.scrolls, `${label}: the long list of meanings scrolls in the body`);
      if (label === 'phone') assert.ok(b.controls.some((c) => c.name === 'Back to the book'), `${label}: Back to the book present`);
      else assert.ok(b.controls.some((c) => c.name === 'Previous word') && b.controls.some((c) => c.name === 'Next word'), `${label}: ‹ and › present`);
      assertWhole(b, `${label}, long definition`);
      for (const c of b.controls) assert.ok(c.top >= b.body.bottom - 0.5, `${label}: "${c.name}" is under the body, not under the fold`);
    }
  } finally {
    if (saved === undefined) delete ctx.fixtures.definitions.tiempo;
    else ctx.fixtures.definitions.tiempo = saved;
  }
}

/** A correction offers its undo once: in the message line above the panel, with no toast beside it. */
export async function oneUndoOffer(ctx) {
  const page = await openBook(ctx, DESKTOP);
  const toasts = () => page.evaluate(() => document.querySelectorAll('.undo-toast').length);
  await define(page, 'casa');
  await openOutlineTool(page);
  await page.clickButton(' ›', { within: '.fix-joins', partial: true, reveal: true });
  await page.waitFor(() => / is now one word/.test(document.querySelector('.hl-popup .panel-message-line')?.textContent ?? ''), { message: 'the undo in the message line' });
  assert.equal(await toasts(), 0, 'no undo toast beside it');
  await page.clickButton('Undo', { within: '.hl-popup .panel-message-line', partial: true });
  // The line stays and says it was taken back, with no Undo left on it (motion round 9, 2B).
  await page.waitFor(() => /^Taken back: .* is now one word/.test(document.querySelector('.hl-popup .panel-message-line')?.textContent ?? ''), { message: 'the undo used' });
  assert.equal(await page.evaluate(() => document.querySelector('.hl-popup .panel-message-line .undo-button')), null, 'no Undo left');
  assert.ok(await page.evaluate(() => window.__e2e.words('casa').length > 0), 'the word is on its own again');
  assert.equal(await toasts(), 0, 'still no toast');
}

/** The card keeps clear of the word's whole sentence where the screen has room (Ane, 3 Dec: it covered the words after the word). */
export async function cardKeepsClearOfTheSentence(ctx) {
  // 100 px taller than DESKTOP: since round A the card has its 36 px top row for messages and Undo (MA1), and at 700 px
  // jardín's and hermano's sentences leave no room above or below them for the taller card.
  const page = await openBook(ctx, { ...DESKTOP, height: 800 });
  for (const [word, nth] of [['casa', 0], ['jardín', 0], ['hermano', 0]]) {
    const rect = await page.wordRect(word, nth, { scroll: true });
    assert.ok(rect, word);
    await define(page, word);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.here-view .here-sense, .here-failed'), { message: `the meaning of ${word}` });
    await new Promise((r) => setTimeout(r, 300));
    const covered = await page.evaluate(() => {
      const card = window.__e2e.popup().getBoundingClientRect();
      const pressed = window.__e2e.words().find((s) => s.classList.contains('hl-pressed'));
      const block = pressed.closest('p, h1, h2, h3, div');
      const text = block.textContent;
      const at = text.indexOf(pressed.textContent);
      const start = Math.max(text.lastIndexOf('. ', at) + 1, 0);
      const endAt = text.indexOf('.', at);
      const end = endAt < 0 ? text.length : endAt;
      const inSentence = [...block.querySelectorAll('.hl-word')].filter((s) => {
        const range = document.createRange();
        range.setStart(block, 0);
        range.setEndBefore(s);
        const offset = range.toString().length;
        return offset >= start && offset < end;
      });
      return inSentence
        .filter((s) => {
          const r = s.getBoundingClientRect();
          return r.right > card.left && r.left < card.right && r.bottom > card.top && r.top < card.bottom;
        })
        .map((s) => s.textContent);
    });
    assert.deepEqual(covered, [], `the card over ${word}'s sentence: ${covered.join(' ')}`);
    await page.key('Escape');
    await new Promise((r) => setTimeout(r, 200));
  }
  await page.close();
}

/**
 * A long undo offer leaves the word its width (Ane, 3 Dec: it went one letter a line). Since round A (MA1, MA2) the offer
 * sits on the top row, on one line: its end ("one word") and Undo whole, only the word part may be cut.
 */
export async function phoneHeaderMessageLeavesTheWordWhole(ctx) {
  const page = await openBook(ctx, PHONE);
  await define(page, 'casa');
  await openOutlineTool(page);
  await page.clickButton(' ›', { within: '.fix-joins', partial: true, reveal: true });
  await page.waitFor(() => / is now one word/.test(document.querySelector('.hl-popup .panel-message-line')?.textContent ?? ''), { message: 'the undo in the message line' });
  const shape = await page.evaluate(() => {
    const head = document.querySelector('.hl-popup .word-panel-head');
    const word = head.querySelector('.hl-popup-word');
    const lineHeight = parseFloat(getComputedStyle(word).lineHeight);
    const row = document.querySelector('.hl-popup .panel-message-line');
    const rest = row.querySelector('.message-line-text');
    const undo = row.querySelector('.undo-button').getBoundingClientRect();
    const top = document.querySelector('.hl-popup .word-panel-state');
    return {
      wordHeight: word.getBoundingClientRect().height,
      lineHeight,
      restCut: rest.scrollWidth > rest.clientWidth + 1,
      undoRight: undo.right,
      rowRight: row.getBoundingClientRect().right,
      rowHeight: top.getBoundingClientRect().height,
      scrolls: head.scrollWidth > head.clientWidth + 1,
    };
  });
  assert.ok(shape.wordHeight < shape.lineHeight * 1.6, `the word on one line (${shape.wordHeight} px, line ${shape.lineHeight} px)`);
  assert.equal(shape.restCut, false, '"one word" whole');
  assert.ok(shape.undoRight <= shape.rowRight + 1, 'Undo inside the message line');
  assert.equal(shape.rowHeight, 40, 'the top row keeps its 40 px');
  assert.equal(shape.scrolls, false, 'nothing reaches past the header');
  await page.close();
}

/**
 * On a phone, stepping from one word to another leaves ‹ › and the levels where they were. Since the word panel round
 * (WP7, WP9) the steps are on the low word panel only: Back to the book takes the page low, on the same word.
 */
export async function phoneMovesStayPutWithOrWithoutTheStateLine(ctx) {
  const page = await openBook(ctx, PHONE, { 'hilight-fetch-ahead': 'off' });
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.clickButton('La montaña', { within: '#toc-panel' });
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'La montaña shown' });
  const layout = () =>
    page.evaluate(() => {
      const popup = window.__e2e.popup();
      const state = popup.querySelector('.word-panel-state');
      // The row of level buttons: the line naming the chosen level moves around it (focus group, 9 Dec).
      const levels = popup.querySelector('.level-band-row');
      return {
        word: window.__e2e.labelOf(popup),
        // The top row is always there (round A, MA1): a message in it is the "state line".
        state: state?.querySelector('.word-panel-top-message')?.textContent || null,
        moves: popup.querySelector('.hl-popup-moves').getBoundingClientRect().top,
        levels: levels?.getBoundingClientRect().top ?? null,
      };
    });
  await define(page, 'mostraba');
  // The owner's finding: no "Level of mostrar, shared by its forms" under the definition; the heading says which word it is.
  const page1 = await layout();
  assert.equal(page1.state, null, `no state line on mostraba (${page1.state})`);
  assert.doesNotMatch(await page.evaluate(() => window.__e2e.popup().textContent), /Status of|shared by its forms/, 'no "Level of …" line');
  await page.clickButton('Back to the book', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low') && !('settling' in window.__e2e.popup().dataset), { message: 'the low word panel on mostraba' });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const first = await layout();
  assert.equal(first.word, page1.word, 'Back to the book: on the same word');
  assert.ok(Math.abs(first.moves - page1.moves) < 0.5, `‹ Close › where Back to the book was (${page1.moves}, ${first.moves})`);
  assert.ok(Math.abs(first.levels - page1.levels) < 0.5, `the levels where they were on the page (${page1.levels}, ${first.levels})`);
  const withLine = first;
  // Previous moves the popup to the word before (in "el suelo no mostraba"), which has no entry and no state line.
  await page.clickButton('Previous word', { within: '.hl-popup' });
  await page.waitFor(() => !/mostraba/.test(window.__e2e.popupLabel() ?? 'mostraba') && !window.__e2e.popup().querySelector('.hl-popup-loading'), {
    message: 'the popup on the word before',
    timeout: 8000,
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const without = await layout();
  assert.equal(without.state, null, `no state line on the word before (${without.word})`);
  assert.ok(Math.abs(without.moves - withLine.moves) < 0.5, `Previous / Next at the same height (${withLine.moves} on mostraba, ${without.moves} on the word before)`);
  assert.ok(Math.abs(without.levels - withLine.levels) < 0.5, `the levels at the same height (${withLine.levels}, ${without.levels})`);
}

/** What the Here view shows of the sentence: the words (when drawn), the Translate button's place and text. */
const hereSentence = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const context = popup.querySelector('.here-context');
    const button = popup.querySelector('.here-translate');
    const r = button?.getBoundingClientRect();
    return {
      words: context && context.getClientRects().length > 0 ? context.textContent : null,
      button: button ? { text: button.innerText.trim(), x: Math.round(r.left), y: Math.round(r.top) } : null,
      translated: popup.querySelector('.here-sentence')?.textContent.trim() ?? '',
    };
  });

/**
 * Story R13: the card at the word on a wider screen has no sentence (it is right there on the page), only Translate
 * the sentence, which shows the translation in the card, in the room the sentence has on a phone. The phone's sheet
 * keeps the sentence.
 */
export async function desktopCardHasNoSentenceOnlyTranslate(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await define(page, 'casa');
  const before = await hereSentence(page);
  assert.equal(before.words, null, 'no sentence in the card');
  assert.equal(before.button?.text, 'Translate the sentence');
  await page.click(before.button.x + 10, before.button.y + 10);
  await page.waitFor(() => /Show the/.test(window.__e2e.popup()?.querySelector('.here-translate')?.textContent ?? ''), { message: 'Show the Spanish' });
  const after = await hereSentence(page);
  assert.deepEqual({ x: after.button.x, y: after.button.y }, { x: before.button.x, y: before.button.y }, 'the button stays under the pointer');
  assert.notEqual(after.translated, '', 'the translation (or its progress) shows in the card');
  // A click on another word while the card is open sets that word's level and brings the card to it.
  const level = (w) => page.evaluate((x) => window.__e2e.levelsOf(x)[0], w);
  const from = await level('jardín');
  const jardin = await page.wordRect('jardín', 0, { scroll: true });
  await page.click(jardin.x, jardin.y);
  await page.waitFor((w) => window.__e2e.popupLabel()?.endsWith(w), { message: 'the card on jardín' }, 'jardín');
  await new Promise((r) => setTimeout(r, 500));
  assert.notEqual(await level('jardín'), from, 'the click set its level');

  const phone = await openBook(ctx, PHONE);
  await define(phone, 'casa');
  assert.match((await hereSentence(phone)).words ?? '', /casa/, 'the phone sheet keeps the sentence');
}
