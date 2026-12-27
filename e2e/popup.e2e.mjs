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
  await page.settled();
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
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.clickButton('Word splits', { within: '.hl-popup', partial: true, reveal: true });
}

/** Fix, by mouse and keyboard on the desktop, and on a phone a step of its own that goes back (Ane, 10 Dec: no tabs). */
export async function fixByMouseKeyboardAndTouch(ctx) {
  const desk = await openBook(ctx, DESKTOP);
  await define(desk, 'casa');
  assert.equal(await desk.evaluate(() => document.querySelector('.hl-popup [role="tab"]')), null, 'no tabs on the card');
  await desk.clickButton('Fix', { within: '.hl-popup' });
  await desk.waitFor(() => document.querySelector('.hl-popup .fix-tab'), { message: 'the Fix step' });
  for (const name of ['Definition', 'Word splits'])
    assert.ok(await desk.evaluate((n) => window.__e2e.button(n, '.hl-popup', true) !== null, name), `Fix offers "${name}"`);
  await desk.key('Escape');
  await desk.waitFor(() => window.__e2e.popup() === null, { message: 'Escape closes the panel' });
  // F opens Fix from the keyboard.
  await define(desk, 'casa');
  await desk.key('f');
  await desk.waitFor(() => document.querySelector('.hl-popup .fix-tab'), { message: 'F opens the Fix step' });

  // On a touch screen on a phone: Fix, a tool inside Fix's own step, and back.
  const phone = await openBook(ctx, PHONE);
  await define(phone, 'casa');
  await openOutlineTool(phone);
  await phone.waitFor(() => document.querySelector('.hl-popup .fix-tool'), { message: 'the outline tool open' });
  const fix = await phone.evaluate(() => ({
    list: document.querySelector('.hl-popup .fix-row') !== null,
    levels: document.querySelector('.hl-popup .level-band') !== null,
  }));
  assert.deepEqual(fix, { list: false, levels: false }, 'the tool takes the place of the list, with no levels');
  await phone.clickButton('Back to the Fix list', { within: '.hl-popup' });
  await phone.waitFor(() => document.querySelector('.hl-popup .fix-row') && !document.querySelector('.hl-popup .fix-tool'), { message: 'back to the list' });
}

/** "Whole sentence" takes a sentence of 15 words whole, with its punctuation; a sentence of one word too. */
export async function wholeSentenceLongAndOneWord(ctx) {
  // The card stays after a level with "Go to the next word" turned off.
  const page = await openBook(ctx, DESKTOP, { 'hilight-word-mode-move-on': 'off' });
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
 * Press in place (Ane, 3 Dec): going into the Fix step and back leaves the levels and the moves exactly where they
 * were, and Close stays under where it was in the step, on a phone and on a computer, for a long entry and a short one.
 */
export async function levelsAndMovesStayPutThroughTheFixStep(ctx) {
  const saved = ctx.fixtures.definitions.tiempo;
  ctx.fixtures.definitions.tiempo = LONG_ENTRY;
  const where = (page) =>
    page.evaluate(() => {
      const popup = window.__e2e.popup();
      const box = (sel) => {
        const r = popup.querySelector(sel)?.getBoundingClientRect();
        return r ? [Math.round(r.left * 2) / 2, Math.round(r.top * 2) / 2, Math.round(r.width * 2) / 2, Math.round(r.height * 2) / 2] : null;
      };
      return { levels: box('.level-band'), moves: box('.panel-nav'), close: box('.panel-nav-close') };
    });
  try {
    for (const [label, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
      const page = await openBook(ctx, size);
      for (const word of ['tiempo', 'casa']) {
        await define(page, word);
        const start = await where(page);
        assert.ok(start.levels && start.moves, `${label}, ${word}: the band is there`);
        await page.clickButton('Fix', { within: '.hl-popup' });
        await page.settled();
        if (label === 'phone') {
          // Close in the step makes room for ‹ Back at its start, and still covers where Close was: a finger on it stays on it.
          const [x, y, w, h] = (await where(page)).close;
          const middle = start.close[0] + start.close[2] / 2;
          assert.ok(x <= middle && middle <= x + w && y === start.close[1] && h === start.close[3], `${label}, ${word}: Close still under where it was in the Fix step (${[x, y, w, h]} vs ${start.close})`);
        }
        await page.clickButton('Back to the word', { within: '.hl-popup' });
        await page.settled();
        assert.deepEqual(await where(page), start, `${label}, ${word}: back from Fix, the levels and moves are where they were`);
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
 * A long definition: the low panel's controls are whole and under the line; in the Fix step, the long list of
 * definitions scrolls in the body, and the bottom row stays on screen under it.
 */
export async function longDefinitionKeepsControlsInView(ctx) {
  const saved = ctx.fixtures.definitions.tiempo;
  ctx.fixtures.definitions.tiempo = LONG_ENTRY;
  try {
    for (const [label, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
      const page = await openBook(ctx, size);
      await define(page, 'tiempo');
      assertWhole(await boxes(page), `${label}, long definition in the low panel`);
      await page.clickButton('Fix', { within: '.hl-popup' });
      await page.clickButton('Definition', { within: '.hl-popup .fix-tab' });
      await page.waitFor(() => document.querySelector('.hl-popup .meanings-view'), { message: 'the definitions' });
      await page.settled();
      const b = await boxes(page);
      assert.equal(b.sheet, label === 'phone', `${label}: sheet or card`);
      assert.ok(b.body.scrolls, `${label}: the long list of definitions scrolls in the body`);
      assert.ok(b.controls.some((c) => c.name === 'Back to the Fix list'), `${label}: the way back present`);
      assertWhole(b, `${label}, long definition`);
      for (const c of b.controls) assert.ok(c.top >= b.body.bottom - 0.5, `${label}: "${c.name}" is under the body, not under the fold`);
      await page.close();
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
  await page.clickButton(await page.evaluate(() => document.querySelector('.fix-join[data-takes="after"]').textContent.trim()), { within: '.fix-joins', reveal: true });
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
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss'), { message: `the definition of ${word}` });
    await page.settled();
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
    await page.waitFor(() => window.__e2e.popup() === null, { message: `the card of ${word} closed` });
  }
  await page.close();
}

/**
 * A long undo offer leaves the word its width (Ane, 3 Dec: it went one letter a line). Since round A (MA1, MA2) the offer
 * sits on one line: its end ("one word") and Undo whole, only the word part may be cut.
 */
export async function phoneHeaderMessageLeavesTheWordWhole(ctx) {
  const page = await openBook(ctx, PHONE);
  await define(page, 'casa');
  await openOutlineTool(page);
  await page.clickButton(await page.evaluate(() => document.querySelector('.fix-join[data-takes="after"]').textContent.trim()), { within: '.fix-joins', reveal: true });
  await page.waitFor(() => / is now one word/.test(document.querySelector('.hl-popup .panel-message-line')?.textContent ?? ''), { message: 'the undo in the message line' });
  // A join takes the panel back low, with the message over it.
  const shape = await page.evaluate(() => {
    const word = document.querySelector('.hl-popup .word-panel-low-word');
    const lineHeight = parseFloat(getComputedStyle(word).lineHeight);
    const row = document.querySelector('.hl-popup .panel-message-line');
    const rest = row.querySelector('.message-line-text');
    const undo = row.querySelector('.undo-button').getBoundingClientRect();
    return {
      wordHeight: word.getBoundingClientRect().height,
      lineHeight,
      restCut: rest.scrollWidth > rest.clientWidth + 1,
      undoRight: undo.right,
      rowRight: row.getBoundingClientRect().right,
      said: rest.textContent,
    };
  });
  assert.ok(shape.wordHeight < shape.lineHeight * 1.6, `the word on one line (${shape.wordHeight} px, line ${shape.lineHeight} px)`);
  assert.equal(shape.restCut, false, '"one word" whole');
  assert.ok(shape.undoRight <= shape.rowRight + 1, 'Undo inside the message line');
  await page.close();
}

/** On a phone, stepping from one word to another leaves ‹ › and the levels where they were. */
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
  const withLine = page1;
  // Previous moves the popup to the word before (in "el suelo no mostraba"), which has no entry and no state line.
  await page.clickButton('Previous word', { within: '.hl-popup' });
  await page.waitFor(() => !/mostraba/.test(window.__e2e.popupLabel() ?? 'mostraba') && !window.__e2e.popup().querySelector('.hl-popup-loading'), {
    message: 'the popup on the word before',
    timeout: 8000,
  });
  await page.settled();
  const without = await layout();
  assert.equal(without.state, null, `no state line on the word before (${without.word})`);
  assert.ok(Math.abs(without.moves - withLine.moves) < 0.5, `Previous / Next at the same height (${withLine.moves} on mostraba, ${without.moves} on the word before)`);
  assert.ok(Math.abs(without.levels - withLine.levels) < 0.5, `the levels at the same height (${withLine.levels}, ${without.levels})`);
}

/**
 * Story R13: the card at the word on a wider screen holds the low panel, with Translate the sentence, which shows the
 * translation in the card; a click on another word while the card is open sets that word's level and brings the card
 * to it.
 */
export async function desktopCardTranslatesTheSentenceInPlace(ctx) {
  const page = await openBook(ctx, DESKTOP);
  await define(page, 'casa');
  const before = await page.buttonCenter('Translate the sentence', { within: '.hl-popup' });
  assert.ok(before, 'Translate the sentence in the card');
  await page.click(before.x, before.y);
  // The translation's place opens in the card (its progress is drawn in the button while it works).
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-translate')?.getAttribute('aria-pressed') === 'true' && window.__e2e.popup().querySelector('.word-panel-low-translation') !== null, { message: 'the translation in the card' });
  const level = (w) => page.evaluate((x) => window.__e2e.levelsOf(x)[0], w);
  const from = await level('jardín');
  const jardin = await page.wordRect('jardín', 0, { scroll: true });
  await page.click(jardin.x, jardin.y);
  await page.waitFor((w) => window.__e2e.popupLabel()?.endsWith(w), { message: 'the card on jardín' }, 'jardín');
  await page.waitFor((was) => window.__e2e.levelsOf('jardín')[0] !== was, { message: 'the click set its level' }, from);
}

/**
 * A laptop card opened before its definition has arrived keeps its levels where they were drawn: the answer grows it
 * upwards, the book scrolling the word up when the card is under it (Ane's rule: a control never moves under the
 * pointer). Before, a card under its word grew downwards as the answer and the verb form's line arrived, and its
 * levels moved 28 px down, so a quick press landed on the row above (full browser run, 21 Dec 2026).
 */
export async function laptopCardLevelsStayPutAsTheAnswerArrives(ctx) {
  for (const fraction of [0.25, 0.8]) {
    const page = await ctx.newPage({ width: 1280, height: 800, mobile: false, formTables: 'real' });
    const release = page.holdRequests('hablaba');
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 15_000, message: 'the Spanish table in use' });
    const rect = await page.evaluate((f) => {
      const span = window.__e2e.words('hablaba')[0];
      span.scrollIntoView({ block: 'center' });
      document.querySelector('.epub-scroller').scrollBy(0, span.getBoundingClientRect().top - f * innerHeight);
      return window.__e2e.rect(span);
    }, fraction);
    await page.rightClick(rect.x, rect.y);
    const learning = () =>
      page.evaluate(() => {
        const button = [...(window.__e2e.popup()?.querySelectorAll('.level-band button') ?? [])].find((b) => (b.getAttribute('aria-label') ?? '').startsWith('Learning'));
        if (!button) return null;
        const r = button.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top) };
      });
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band') !== null, { message: 'the card, still looking up' });
    await page.settled({ atLeast: 300 });
    const before = await learning();
    release();
    await page.waitFor(() => (window.__e2e.popup()?.textContent ?? '').includes('was doing'), { message: "the answer and the form's line" });
    await page.settled({ atLeast: 400 });
    const after = await learning();
    assert.deepEqual(after, before, `for a word at ${fraction * 100} % of the height, Learning stays where it was drawn`);
    const clear = await page.evaluate(() => {
      const word = window.__e2e.words('hablaba')[0].getBoundingClientRect();
      const card = window.__e2e.popup().getBoundingClientRect();
      return word.bottom <= card.top || word.top >= card.bottom || word.right <= card.left || word.left >= card.right;
    });
    assert.ok(clear, `for a word at ${fraction * 100} % of the height, the card leaves the word clear`);
    await page.close();
  }
}

/** Where the level buttons stand, in whole px. */
const levelRow = (page) =>
  page.evaluate(() => {
    const buttons = [...window.__e2e.popup().querySelectorAll('.level-band button')];
    return buttons.map((button) => {
      const r = button.getBoundingClientRect();
      return { name: button.getAttribute('aria-label') ?? button.textContent, x: Math.round(r.left), y: Math.round(r.top) };
    });
  });

/** Opens the panel of a word at this share of the screen's height, as a reader does on the device. */
async function openWordAt(page, text, fraction, press) {
  const rect = await page.evaluate(
    (wanted, f) => {
      const span = window.__e2e.words().find((word) => word.textContent === wanted);
      span.scrollIntoView({ block: 'center' });
      document.querySelector('.epub-scroller').scrollBy(0, span.getBoundingClientRect().top - f * innerHeight);
      return window.__e2e.rect(span);
    },
    text,
    fraction,
  );
  await page[press](rect.x, rect.y);
}

/**
 * The first word after a book is opened: its definition shows before the table of forms is in use, and the line on its
 * form (or a noun's article and plural) comes a moment later. The level buttons stay where they are all the while, so
 * a press already on its way lands on them. On a laptop they moved 28 to 34 px down (found on 2.4.0, 24 Dec 2026). A
 * word on the screen's first lines, and one in a chapter too short to scroll, cannot be scrolled up for it.
 */
export async function levelsStayPutAsTheFormsArrive(ctx) {
  const laptop = [{ width: 1280, height: 800, mobile: false }, 'rightClick'];
  const tablet = [{ width: 820, height: 1180, mobile: true }, 'longPress'];
  const phone = [{ width: 375, height: 812, mobile: true }, 'click'];
  const verb = ['spanish', 'hablaba', 'was doing'];
  const noun = ['germanLongWord', 'Geschwindigkeitsbegrenzung', 'plural'];
  const openings = [
    [...laptop, ...verb, 0.08],
    [...laptop, ...verb, 0.4],
    [...laptop, ...noun, 0.3],
    [...tablet, ...verb, 0.08],
    [...tablet, ...noun, 0.3],
    [...phone, ...verb, 0.3],
  ];
  for (const [size, press, book, word, lateText, fraction] of openings) {
    const which = `${word} at ${fraction * 100} % of a screen ${size.width} px wide`;
    const page = await ctx.newPage({ ...size, formTables: 'real' });
    const release = page.holdRequests('/forms/');
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books[book]);
    await page.settled({ atLeast: 600 });
    await openWordAt(page, word, fraction, press);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band') && !/Looking up/.test(window.__e2e.popup().textContent), { message: `the definition of ${which}` });
    await page.settled({ atLeast: 600 });
    const before = await levelRow(page);
    release();
    await page.waitFor((text) => window.__e2e.popup()?.textContent.includes(text), { timeout: 15_000, message: `the line that comes late for ${which}` }, lateText);
    await page.settled({ atLeast: 400 });
    const after = await levelRow(page);
    const moved = before.filter((button, i) => Math.abs(button.y - after[i].y) > 1 || button.x !== after[i].x);
    assert.deepEqual(moved, [], `the level buttons stay where they are for ${which}`);
    await page.close();
  }
}

/**
 * A second word opened on a laptop leaves the page where it is, but for what its own card grows by (the rule above). The
 * card is first drawn where the last word's stood, and measured there the page was scrolled by the distance between the
 * two cards (up to 214 px, 24 Dec 2026).
 */
export async function laptopASecondWordLeavesThePageWhereItIs(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const now = () =>
    page.evaluate(() => {
      const { top, bottom } = window.__e2e.popup().getBoundingClientRect();
      return { scrolled: document.querySelector('.epub-scroller').scrollTop, card: bottom - top };
    });
  for (const down of [0.2, 0.5]) {
    const word = await page.evaluate((share) => {
      const span = window.__e2e.words().find((w) => w.getBoundingClientRect().top >= share * innerHeight && w.textContent.length > 4);
      return { text: span.textContent, ...window.__e2e.rect(span) };
    }, down);
    // Its definition is still on its way as the card is drawn.
    const release = page.holdRequests(encodeURIComponent(word.text));
    const start = await page.evaluate(() => document.querySelector('.epub-scroller').scrollTop);
    await page.rightClick(word.x, word.y);
    await page.waitFor((w) => window.__e2e.popupLabel()?.endsWith(w), { message: `the card on ${word.text}` }, word.text);
    await page.settled({ atLeast: 300 });
    const drawn = await now();
    assert.equal(drawn.scrolled, start, `opening ${word.text} scrolls nothing`);
    release();
    await page.settled({ atLeast: 400 });
    const answered = await now();
    const grown = Math.max(0, answered.card - drawn.card);
    assert.ok(answered.scrolled - start <= grown + 1, `the page moved ${answered.scrolled - start} px for ${word.text}, whose card grew ${grown} px`);
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the card closed' });
  }
}
