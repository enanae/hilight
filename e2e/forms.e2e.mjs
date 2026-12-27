/**
 * One status for all forms of a word (sprint F1, src/vocab/vocabulary.ts): a
 * level set on any form belongs to its dictionary form, and every form on the
 * page shows it in the same frame. The test book's last paragraph has
 * "mostraban" and "mostraba"; the canned dictionary has both as forms of
 * "mostrar", and "era" as a noun and as a form of "ser".
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

const DESKTOP = { width: 1280, height: 800, mobile: false };
/** Where the popup's screenshots go, for a person to look at; set HILIGHT_SHOTS to keep them. */
const SHOTS = process.env.HILIGHT_SHOTS ?? null;

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.settled({ atLeast: 300 });
  await page.screenshot(`${SHOTS}/${name}.png`);
}

async function openChapter(ctx, title, size = {}, stored = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  if (Object.keys(stored).length > 0) {
    await page.evaluate((values) => Object.entries(values).forEach(([k, v]) => localStorage.setItem(k, v)), stored);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  if (title) {
    await page.openPlace('Contents');
    await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
    await page.clickButton(title, { within: '#toc-panel' });
    await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: `${title} shown` });
  }
  return page;
}

/** Long-press a word and wait for its definition; closed again with `close`. */
async function lookUp(page, text, { close = true, nth = 0 } = {}) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `"${text}" is on the page`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor((t) => window.__e2e.popupLabel() === `Definition of ${t}`, { message: `the definition of ${text}` }, text);
  // Closed before its answer came, the word had not told which word it is a form of (27 Dec 2026).
  await page.waitFor(() => [...(window.__e2e.popup()?.querySelectorAll('.word-panel-low-gloss') ?? [])].some(({ textContent }) => textContent && !textContent.includes('Looking up')), { message: 'the entry shown' });
  if (close) {
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
  }
}

/** The words saved in the vocabulary store (the bottom bar's saved count, before the footline). */
const savedCount = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('hilight-vocab');
        open.onsuccess = () => {
          const count = open.result.transaction('words').objectStore('words').count();
          count.onsuccess = () => resolve(count.result);
        };
      }),
  );

export async function phoneMarkingAFormMarksEveryFormInTheSameFrame(ctx) {
  const page = await openChapter(ctx, 'La montaña');
  // Both forms looked up: the dictionary says each is a form of mostrar.
  await lookUp(page, 'mostraba');
  await lookUp(page, 'mostraban');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('mostraba')), ['0']);

  // Every frame from here on records both words' levels; none may show one changed and not the other.
  await page.evaluate(() => {
    const h = window.__e2e;
    window.__frames = [];
    window.__recording = true;
    const tick = () => {
      window.__frames.push([...h.levelsOf('mostraban'), ...h.levelsOf('mostraba')].join(''));
      if (window.__recording) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.markWord('mostraban');
  await page.waitFor(() => window.__e2e.levelsOf('mostraban').join('') === '1' && window.__e2e.levelsOf('mostraba').join('') === '1', {
    message: 'both forms learning',
  });
  await page.settled({ atLeast: 100 });
  const frames = await page.evaluate(() => {
    window.__recording = false;
    return window.__frames;
  });
  assert.ok(frames.includes('11'), 'a frame with both forms learning');
  assert.deepEqual(
    frames.filter((f) => f !== '00' && f !== '11'),
    [],
    'no frame shows one form changed without the other',
  );

  // Saved as one word, and counted as one: the forms of a dictionary word count as that word (reader.ts, countWords).
  for (let i = 0; i < 20 && (await savedCount(page)) !== 1; i++) await sleep(50);
  assert.equal(await savedCount(page), 1, 'one word saved');
  await page.waitFor(() => window.__e2e.counts().learning === 1, { message: 'one learning word in the bar' });

  // The popup on either form does not add "Level of mostrar, shared by its forms" (the owner's finding: the entry names mostrar).
  await lookUp(page, 'mostraba', { close: false });
  const owner = await page.evaluate(() => window.__e2e.popup().querySelector('.hl-popup-owner')?.textContent ?? null);
  assert.equal(owner, null);
  await shot(page, 'phone-status-of-mostrar');
  await page.key('Escape');
  // Closing the panel goes back in the page's history: a reload sent before that has ended is dropped by Chrome, and
  // no load event ever comes (failed 4 runs in 5 on 20 Dec 2026).
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
  await page.settled({ atLeast: 300 });

  // After a reload: the level is on mostrar, and the forms still know it from the lemma cache.
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.levelsOf('mostraba').join('') === '1' && window.__e2e.levelsOf('mostraban').join('') === '1', {
    message: 'both forms learning after a reload',
  });
  assert.equal(await savedCount(page), 1);
}

export async function phoneFormArrivingLaterTakesTheWordsLevel(ctx) {
  const page = await openChapter(ctx, 'La montaña');
  // mostraba marked before mostraban's form is known (unless fetch-ahead looked it up first: the same end).
  await lookUp(page, 'mostraba');
  await page.markWord('mostraba');
  await page.waitFor(() => window.__e2e.levelsOf('mostraba').join('') === '1', { message: 'mostraba learning' });
  // Measured from mostraba, as looking a word up may scroll the page to show it above the panel: only a change in the
  // text's own layout counts as a jump.
  const placeOf = async () => {
    const [word, anchor] = [await page.wordRect('mostraban', 0), await page.wordRect('mostraba', 0)];
    return [word.x - anchor.x, word.y - anchor.y, word.width];
  };
  const before = await placeOf();
  // The lookup answers: mostraban takes mostrar's level, and nothing moves on the page.
  await lookUp(page, 'mostraban');
  await page.waitFor(() => window.__e2e.levelsOf('mostraban').join('') === '1', { message: 'mostraban takes the level of mostrar' });
  assert.deepEqual(await placeOf(), before, 'no jump in the layout');
}

/**
 * Open the Fix tab's "looked up as" tool (story FX4) and, with `every`, make the choice hold for every time the word
 * is printed, as the Forms tab's old "Counts as" row did.
 */
async function openFormTool(page, { every = true } = {}) {
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.clickButton('Definition', { within: '.hl-popup', partial: true, reveal: true });
  await page.clickButton('If no definition fits, look it up as another word', { within: '.hl-popup', partial: true, reveal: true });
  if (every) await page.clickButton('Every', { within: '.fix-where', partial: true, reveal: true });
}

export async function desktopAFormWithTwoDictionaryFormsFollowsTheReadersChoice(ctx) {
  const page = await openChapter(ctx, null, DESKTOP);
  await lookUp(page, 'era', { close: false });
  // The choice is on the panel's Fix tab, under Definition, "If no definition fits, look it up as another word".
  await openFormTool(page);
  // The noun comes first: the status follows "era" until the reader chooses "ser".
  const offered = await page.evaluate(() =>
    [...window.__e2e.popup().querySelectorAll('.fix-choices button')].map((b) => `${b.textContent}:${b.getAttribute('aria-pressed')}`),
  );
  assert.deepEqual(offered, ['era:true', 'ser:false']);
  await shot(page, 'desktop-status-follows-era-ser');
  await page.clickButton('ser', { within: '.fix-choices', reveal: true });
  // Kept as a correction: the word is saved (and looked up) as ser from now on.
  await page.waitFor(() => window.__e2e.words('era').every((s) => s.dataset.word === 'ser'), { message: 'era saved as ser' });
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
  await page.markWord('era');
  await page.waitFor(() => window.__e2e.levelsOf('ser').every((l) => l === '1'), { message: 'era learning, as ser' });
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.words('era').length > 0 && window.__e2e.words('era').every((s) => s.dataset.word === 'ser' && s.dataset.level === '1'), {
    message: 'the choice and the level after a reload',
  });

  // The popup on desktop names the word the status belongs to, too.
  await page.goToChapter('La montaña', { message: 'La montaña' });
  await lookUp(page, 'mostraban');
  await lookUp(page, 'mostraba', { close: false });
  await page.key('2');
  await page.waitFor(() => window.__e2e.levelsOf('mostraban').join('') === '1', { message: 'mostraban learning, marked on mostraba' });
  assert.equal(await page.evaluate(() => window.__e2e.popup()?.querySelector('.hl-popup-owner') ?? null), null, 'no "Level of …" line');
  await shot(page, 'desktop-status-of-mostrar');
}

/**
 * The owner's finding (2026-12-01): choosing which word the status follows, when that word is
 * Known, ended the word-by-word mode. The popup stays open, on the same word, either way.
 */
export async function phoneChoosingTheWordTheStatusFollowsKeepsTheModeOnTheWord(ctx) {
  // "Go to the next word after marking" off: the panel stays on era after a level, which this test follows.
  const page = await openChapter(ctx, null, {}, { 'hilight-word-mode-move-on': 'off' });
  // As in Safari, which has no scroll anchoring to hide a jump of the text.
  await page.evaluate(() => (window.__e2e.scroller().style.overflowAnchor = 'none'));
  await lookUp(page, 'era', { close: false });
  await openFormTool(page);
  // The sheet fits each view of its tab (Ane, 6 Dec), so the text may shift to keep era just above it; era stays in view.
  const eraAboveTheSheet = () =>
    page.evaluate(() => {
      const era = window.__e2e.words('era')[0].getBoundingClientRect();
      const sheet = window.__e2e.popup().getBoundingClientRect();
      return era.top >= window.__e2e.scroller().getBoundingClientRect().top && era.bottom <= sheet.top;
    });
  const stays = async (why) => {
    await page.settled({ atLeast: 400 });
    assert.equal(await page.evaluate(() => window.__e2e.popupLabel() ?? null), 'Definition of era', why);
    assert.ok(await page.evaluate(() => window.__e2e.popup()?.querySelector('.hl-popup-moves') !== null), `${why}: Previous and Next are there`);
    assert.ok(await eraAboveTheSheet(), `${why}: era stays in view above the panel`);
    // The panel stays on Fix: the word in the text is the same, only what it is looked up as changed.
    assert.ok(await page.evaluate(() => window.__e2e.popup().querySelector('.fix-tab') !== null), `${why}: still on Fix`);
  };
  await page.clickButton('ser', { within: '.fix-choices', reveal: true });
  await page.waitFor(() => window.__e2e.words('era').every((s) => s.dataset.word === 'ser'), { message: 'era saved as ser' });
  await stays('the popup stays on era after following ser');
  // Fix is a step of its own, without the levels (Ane, 10 Dec): back on the word's low panel, ser becomes Known; Undo
  // on the top row takes back that last step (round A, MA1), and the popup stays on era.
  const backToTheWord = async () => {
    // Opened from the definitions, the tool steps back to them, then to the Fix list, then to the word.
    for (const step of ['Back to the definitions', 'Back to the Fix list']) {
      if (await page.evaluate((name) => window.__e2e.button(name, '.hl-popup') !== null, step)) await page.clickButton(step, { within: '.hl-popup' });
    }
    await page.clickButton('Back to the word', { within: '.hl-popup' });
    await page.waitFor(() => window.__e2e.popup()?.classList.contains('word-panel-low-sheet'), { message: 'the low word panel' });
  };
  const staysOnTheWord = async (why) => {
    await page.settled({ atLeast: 400 });
    assert.equal(await page.evaluate(() => window.__e2e.popupLabel() ?? null), 'Definition of era', why);
    assert.ok(await eraAboveTheSheet(), `${why}: era stays in view above the panel`);
  };
  await backToTheWord();
  await page.clickButton('Known', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.levelsOf('ser').every((l) => l === '2'), { message: 'ser known' });
  await staysOnTheWord('the popup stays on era after marking it Known');
  await page.clickButton('Undo', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.levelsOf('ser').every((l) => l === '0'), { message: 'the mark undone' });
  await staysOnTheWord('the popup stays on era after the undo');
  // Known again; then era is its own word again, and following ser, now Known, keeps the popup too.
  await page.clickButton('Known', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.levelsOf('ser').every((l) => l === '2'), { message: 'ser known again' });
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.clickButton('Definition', { within: '.hl-popup', partial: true, reveal: true });
  await page.clickButton('If no definition fits, look it up as another word', { within: '.hl-popup', partial: true, reveal: true });
  await page.clickButton('Every', { within: '.fix-where', partial: true, reveal: true });
  await page.clickButton('era', { within: '.fix-choices', reveal: true });
  await page.waitFor(() => window.__e2e.words('era').every((s) => s.dataset.word === 'era'), { message: 'era its own word again' });
  await stays('the popup stays on era as its own word');
  // A choice goes back to Fix's list, with its Undo row; the tool opens again from its row. Making era its own word
  // again leaves the tool open: ‹ Fix goes back (the Fix tab did, before the page had none, WP7).
  // Opened from the definitions, the tool steps back to them (red team 21 Dec, L9).
  await page.clickButton('Back to the definitions', { within: '.hl-popup' });
  await page.clickButton('If no definition fits, look it up as another word', { within: '.hl-popup', partial: true, reveal: true });
  await page.clickButton('Every', { within: '.fix-where', partial: true, reveal: true });
  await page.clickButton('ser', { within: '.fix-choices', reveal: true });
  await page.waitFor(() => window.__e2e.words('era').every((s) => s.dataset.word === 'ser' && s.dataset.level === '2'), { message: 'era follows ser, which is Known' });
  await stays('the popup stays on era after following ser, which is Known');
}
