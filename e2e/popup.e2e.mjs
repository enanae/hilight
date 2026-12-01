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
      controls: controls.map((b) => ({ name: h.text(b).trim(), ...h.rect(b), clipped: b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1 })),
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

/** The "⋯" menu: opened with the mouse, the keyboard and a finger; Escape closes the menu before the popup. */
export async function menuByMouseKeyboardAndTouch(ctx) {
  const desk = await openBook(ctx, DESKTOP);
  await define(desk, 'casa');
  await desk.clickButton('More', { within: '.hl-popup' });
  const rows = await desk.evaluate(() => [...document.querySelectorAll('.hl-popup [role="menu"] [role^="menuitem"]')].map((r) => window.__e2e.text(r).trim()));
  assert.deepEqual(rows, ['Whole sentence', 'This is a name', 'Fix this word', 'All wordsOff'], 'the menu rows (mouse)');
  const menuBox = await desk.evaluate(() => window.__e2e.rect(document.querySelector('.hl-popup [role="menu"]')));
  assert.ok(menuBox.bottom <= 700 && menuBox.right <= 1000 && menuBox.left >= 0, 'the menu is on screen');
  // Escape closes the menu, not the popup.
  await desk.key('Escape');
  await desk.waitFor(() => !document.querySelector('.hl-popup [role="menu"]'), { message: 'the menu closed' });
  assert.ok(await desk.evaluate(() => window.__e2e.popup() !== null), 'the popup stays open after the first Escape');

  // From the keyboard: Enter on the button opens the menu on its first row; the arrows move; Escape goes back to the button.
  await desk.evaluate(() => window.__e2e.popup().querySelector('.hl-popup-menu-btn').focus());
  await desk.key('Enter');
  await desk.waitFor(() => document.activeElement?.getAttribute('role') === 'menuitem', { message: 'the first row has focus' });
  assert.equal(await desk.evaluate(() => window.__e2e.text(document.activeElement).trim()), 'Whole sentence');
  const before = await desk.evaluate(() => window.__e2e.words().findIndex((s) => s.classList.contains('hl-pressed')));
  await desk.key('ArrowDown');
  assert.equal(await desk.evaluate(() => window.__e2e.text(document.activeElement).trim()), 'This is a name', 'the down arrow moves to the next row');
  assert.equal(await desk.evaluate(() => window.__e2e.words().findIndex((s) => s.classList.contains('hl-pressed'))), before, 'the arrow did not step to another word');
  await desk.key('Escape');
  await desk.waitFor(() => !document.querySelector('.hl-popup [role="menu"]'), { message: 'the menu closed from the keyboard' });
  assert.ok(await desk.evaluate(() => document.activeElement?.classList.contains('hl-popup-menu-btn')), 'focus is back on the menu button');
  await desk.key('Escape');
  await desk.waitFor(() => window.__e2e.popup() === null, { message: 'the second Escape closes the popup' });

  // With a finger on a phone: the menu, "Fix this word" in place of the body, and back.
  const phone = await openBook(ctx, PHONE);
  await define(phone, 'casa');
  await phone.clickButton('More', { within: '.hl-popup' });
  await phone.clickButton('Fix this word', { within: '.hl-popup' });
  await phone.waitFor(() => document.querySelector('.hl-popup .word-fix'), { message: 'Fix this word open' });
  const fix = await phone.evaluate(() => ({
    definition: document.querySelector('.hl-popup .hl-popup-defs') !== null,
    levels: document.querySelector('.hl-popup .hl-popup-status') !== null,
    title: document.querySelector('.hl-popup .hl-popup-title')?.textContent,
  }));
  assert.deepEqual(fix, { definition: false, levels: false, title: 'Fix this word' }, 'the fix view replaces the body and the levels');
  await phone.clickButton('Back', { within: '.hl-popup' });
  await phone.waitFor(() => document.querySelector('.hl-popup .hl-popup-defs') && !document.querySelector('.hl-popup .word-fix'), { message: 'back to the definition' });
}

/** "Whole sentence" takes a sentence of 15 words whole, with its punctuation; a sentence of one word too. */
export async function wholeSentenceLongAndOneWord(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await define(page, 'ventana');
  await page.key('s');
  await page.waitFor(() => window.__e2e.popup()?.getAttribute('aria-label')?.startsWith('Phrase:'), { message: 'the sentence sheet' });
  const sheet = await page.evaluate(() => ({
    label: window.__e2e.popup().getAttribute('aria-label'),
    words: window.__e2e.root().querySelectorAll('.hl-phrase').length,
    limit: /up to 12 words/.test(window.__e2e.popup().textContent),
  }));
  assert.equal(sheet.label, 'Phrase: Cada mañana abría la ventana y miraba el agua, que corría despacio entre las piedras.');
  assert.equal(sheet.words, 15, 'all 15 words are in the phrase');
  assert.equal(sheet.limit, false, 'nothing says it was cut');
  // It can be saved like any phrase.
  await page.clickButton('Learning', { within: '.hl-popup .hl-popup-status' });
  await page.waitFor(() => /Phrase saved as Learning/.test(document.querySelector('.hl-popup .hl-popup-state')?.textContent ?? ''), { message: 'saved, said in the state line' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closed' });

  // A sentence of one word: "¡Marta!" (the exclamation marks are put into the page around the word for this test).
  await page.evaluate(() => {
    const marta = window.__e2e.words('Marta')[0];
    marta.before('¡');
    marta.after('!');
  });
  await define(page, 'Marta');
  await page.clickButton('More', { within: '.hl-popup' });
  await page.clickButton('Whole sentence', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.getAttribute('aria-label') === 'Phrase: ¡Marta!', { message: 'the one-word sentence in the sheet' });
  assert.ok(await page.evaluate(() => window.__e2e.button('Only “Marta” →', '.hl-popup') !== null), 'the word is offered on its own');
}

/** Six levels: two rows of three at 375 px and on the desktop card, every level whole. */
export async function sixLevelsFitAtPhoneAndDesktop(ctx) {
  for (const [label, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
    const page = await openBook(ctx, size, { 'hilight-levels': JSON.stringify(SIX_LEVELS) });
    await define(page, 'casa');
    const b = await boxes(page);
    const levels = b.controls.filter((c) => SIX_LEVELS.some((l) => l.name === c.name.replace(/^\d/, '')));
    assert.equal(levels.length, 6, `${label}: six level buttons shown`);
    const rows = [...new Set(levels.map((c) => Math.round(c.top)))];
    assert.equal(rows.length, 2, `${label}: in two rows`);
    assertWhole(b, `${label}, six levels`);
    const grid = await page.evaluate(() => {
      const g = window.__e2e.popup().querySelector('.hl-popup-status');
      const r = g.getBoundingClientRect();
      const cells = [...g.children].map((c) => c.getBoundingClientRect());
      // Any part of the grid's area not covered by a button (other than the 1 px lines) would be an empty cell.
      const covered = cells.reduce((sum, c) => sum + c.width * c.height, 0);
      return { area: r.width * r.height, covered };
    });
    assert.ok(grid.covered / grid.area > 0.95, `${label}: no empty cell in the level grid`);
  }
}

/** A long definition on a phone: the levels and Previous / Next stay on screen at the default height; the definition scrolls. */
export async function longDefinitionKeepsControlsInView(ctx) {
  const saved = ctx.fixtures.definitions.tiempo;
  ctx.fixtures.definitions.tiempo = LONG_ENTRY;
  try {
    for (const [label, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
      const page = await openBook(ctx, size);
      await define(page, 'tiempo');
      const b = await boxes(page);
      assert.equal(b.sheet, label === 'phone', `${label}: sheet or card`);
      assert.ok(b.body.scrolls, `${label}: the long definition scrolls in the body`);
      assert.ok(b.controls.some((c) => c.name === 'Previous') && b.controls.some((c) => c.name === 'Next'), `${label}: Previous and Next present`);
      assertWhole(b, `${label}, long definition at the default height`);
      for (const c of b.controls) assert.ok(c.top >= b.body.bottom - 0.5, `${label}: "${c.name}" is under the body, not under the fold`);
    }
  } finally {
    if (saved === undefined) delete ctx.fixtures.definitions.tiempo;
    else ctx.fixtures.definitions.tiempo = saved;
  }
}

/** A correction and a saved phrase offer their undo once: in the popup's state line, with no toast beside it. */
export async function oneUndoOffer(ctx) {
  const page = await openBook(ctx, DESKTOP);
  const toasts = () => page.evaluate(() => document.querySelectorAll('.undo-toast').length);
  await define(page, 'casa');
  await page.clickButton('More', { within: '.hl-popup' });
  await page.clickButton('Fix this word', { within: '.hl-popup' });
  await page.clickButton('Join with next word', { within: '.hl-popup', partial: true });
  await page.waitFor(() => /is now treated as one word/.test(document.querySelector('.hl-popup .hl-popup-state')?.textContent ?? ''), { message: 'the undo in the state line' });
  assert.equal(await toasts(), 0, 'no undo toast beside it');
  await page.clickButton('Undo', { within: '.hl-popup .hl-popup-state' });
  await page.waitFor(() => !/treated as one word/.test(document.querySelector('.hl-popup .hl-popup-state')?.textContent ?? ''), { message: 'the undo used' });
  assert.ok(await page.evaluate(() => window.__e2e.words('casa').length > 0), 'the word is on its own again');
  assert.equal(await toasts(), 0, 'still no toast');
}

/** The state line sits above the levels: on a phone, stepping from a word with it to a word without it leaves Previous / Next where they were. */
export async function phoneMovesStayPutWithOrWithoutTheStateLine(ctx) {
  const page = await openBook(ctx, PHONE, { 'hilight-fetch-ahead': 'off' });
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.clickButton('La montaña', { within: '#toc-panel' });
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'La montaña shown' });
  const layout = () =>
    page.evaluate(() => {
      const popup = window.__e2e.popup();
      const state = popup.querySelector('.hl-popup-controls .hl-popup-state');
      const levels = popup.querySelector('.hl-popup-status');
      return {
        word: popup.getAttribute('aria-label'),
        state: state?.textContent ?? null,
        stateAbove: state && levels ? state.getBoundingClientRect().bottom <= levels.getBoundingClientRect().top + 0.5 : null,
        moves: popup.querySelector('.hl-popup-moves').getBoundingClientRect().top,
        levels: levels?.getBoundingClientRect().top ?? null,
      };
    });
  await define(page, 'mostraba');
  // The owner's finding: no "Status of mostrar, shared by its forms" under the definition; the heading says which word it is.
  const first = await layout();
  assert.equal(first.state, null, `no state line on mostraba (${first.state})`);
  assert.doesNotMatch(await page.evaluate(() => window.__e2e.popup().textContent), /Status of|shared by its forms/, 'no "Status of …" line');
  const withLine = first;
  // Previous moves the popup to the word before (in "el suelo no mostraba"), which has no entry and no state line.
  await page.clickButton('Previous', { within: '.hl-popup' });
  await page.waitFor(() => !/mostraba/.test(window.__e2e.popup()?.getAttribute('aria-label') ?? 'mostraba') && !window.__e2e.popup().querySelector('.hl-popup-loading'), {
    message: 'the popup on the word before',
    timeout: 8000,
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const without = await layout();
  assert.equal(without.state, null, `no state line on the word before (${without.word})`);
  assert.ok(Math.abs(without.moves - withLine.moves) < 0.5, `Previous / Next at the same height (${withLine.moves} on mostraba, ${without.moves} on the word before)`);
  assert.ok(Math.abs(without.levels - withLine.levels) < 0.5, `the levels at the same height (${withLine.levels}, ${without.levels})`);
}
