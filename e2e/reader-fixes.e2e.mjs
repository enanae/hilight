/**
 * Fixes after the test readers of sprint U1 (docs/real-book-test-report.md,
 * "Sprint U1, test readers A and B" and "C, D and E"): Practice with a book
 * open, the sheet's height while the definition loads, the backup's notice,
 * the menus and panels from the keyboard, saving a phrase, the first visit's
 * tips, undo after a tap, labelled counts, right-to-left and vertical text,
 * the vocabulary panel's lookups, Contents on a book that opens on a cover,
 * and no toast for a saved phrase. With READER_FIXES_SHOTS set to a folder,
 * the tests also save screenshots of what they check there.
 */
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { zipStored } from './fixtures/zip.mjs';
import { addFromCopy, closeSettings, openCopies, openSettingsAt } from './lib/settings.mjs';
import { usableVerticalFont } from './lib/vertical-font.mjs';
import { pointsAlong } from './lib/points.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };
const DESKTOP = { width: 1280, height: 800, mobile: false };
const SHOTS = process.env.READER_FIXES_SHOTS || null;

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.settled({ atLeast: 250 });
  await page.screenshot(join(SHOTS, `${name}.png`));
}

/** Counts the page's Wiktionary requests, and can hold them until released. */
const FETCH_SCRIPT = `(() => {
  const orig = window.fetch.bind(window);
  const s = (window.__dict = { count: 0, words: [], entries: [], hold: false, held: [] });
  window.fetch = (input, init) => {
    const url = String(input && input.url ? input.url : input);
    if (!url.includes('wiktionary.org')) return orig(input, init);
    s.count++;
    s.words.push(decodeURIComponent(url.split('/').pop().split('?')[0]));
    const at = url.indexOf('/page/definition/');
    if (at >= 0) s.entries.push(decodeURIComponent(url.slice(at + 17).split('?')[0]));
    if (s.hold) return new Promise((resolve, reject) => s.held.push(() => orig(input, init).then(resolve, reject)));
    return orig(input, init);
  };
  window.__release = () => {
    s.hold = false;
    for (const go of s.held.splice(0)) go();
  };
})();`;

/**
 * A page with a book open. Fetch-ahead is off (the tests count the reader's own lookups) and the first
 * visit's hint is taken as seen (so no tips show), unless `hint`.
 */
async function open(ctx, { size = PHONE, book = ctx.books.spanish, settings = {}, hint = false } = {}) {
  const page = await ctx.newPage({ ...size, firstVisit: hint });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: FETCH_SCRIPT });
  await page.goto(ctx.appUrl);
  const all = { 'hilight-fetch-ahead': 'off', ...settings };
  await page.evaluate((s) => {
    for (const [key, value] of Object.entries(s)) localStorage.setItem(key, value);
  }, all);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  if (book) await page.openBook(book);
  return page;
}

const active = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return { tag: a?.tagName ?? null, id: a?.id ?? '', cls: a?.className ?? '', text: (a?.textContent ?? '').trim().slice(0, 40), label: a?.getAttribute?.('aria-label') ?? '' };
  });

const dialogTitle = (page) => page.evaluate(() => document.querySelector('dialog.modal[open] h2')?.textContent ?? null);

/** Long press a word and wait for its popup's header. */
async function press(page, text, nth = 0) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `"${text}" is in the book`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-tabs, .word-panel-low, .phrase-text'), { message: `the popup of ${text}` });
  return rect;
}

const loaded = (page) =>
  page.waitFor(() => {
    const p = window.__e2e.popup();
    return p && !p.querySelector('.hl-popup-loading') && p.querySelector('.hl-popup-controls');
  }, { message: 'the definition loaded', timeout: 8000 });

/** Slide a finger along `count` words of one line from the word `from`, and wait for the phrase's sheet. */
async function slide(page, from, count) {
  const run = await page.evaluate(
    (start, n) => {
      const h = window.__e2e;
      const words = h.words();
      const first = words.findIndex((s) => h.inView(s) && s.textContent === start);
      return words.slice(first, first + n).map((s) => h.rect(s));
    },
    from,
    count,
  );
  assert.equal(run.length, count, `${count} words from "${from}"`);
  await page.dragFinger(pointsAlong(run[0], run.at(-1)));
  await page.settled();
  await page.waitFor(() => (window.__e2e.popupLabel() ?? '').startsWith('Phrase: '), { message: 'the phrase sheet' });
  await page.settled({ atLeast: 200 });
}

// ─── 1. Practice with a book open ─────────────────────────────────────

export async function practiceFromTheDeskThePanelAndAKey(ctx) {
  const page = await open(ctx);
  // A saved word, so that the start screen has counts.
  await page.markWord('Marta');
  await page.openDesk();
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk' });
  await shot(page, 'phone-01-desk-practice');
  await page.clickButton('Practice', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the practice dialog from the desk' });
  const start = await page.evaluate(() => document.querySelector('dialog.modal[open]').textContent);
  assert.match(start, /Words due today/, `the start screen offers any words (${start})`);
  assert.doesNotMatch(start, /\d[\d,]*\s*(words?\s*)?(ready|due|overdue)\b/, 'no count of words ready (design rule 2)');
  await shot(page, 'phone-09-practice-start');
  await page.clickButton('Close', { within: 'dialog.modal[open]' });
  await page.waitFor(() => !document.querySelector('dialog.modal[open]'), { message: 'practice closed' });

  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.settled({ atLeast: 400 });
  // Practice has one door on the reading screen, the desk (story DD5): the panel has no Practice button.
  assert.equal(await page.evaluate(() => window.__e2e.button('Practice', '#vocab-panel')), null, 'no Practice button in the panel');
  await shot(page, 'phone-01-vocab-panel-practice');
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the practice dialog from the desk' });
  await page.clickButton('Close', { within: 'dialog.modal[open]' });
  await page.waitFor(() => !document.querySelector('dialog.modal[open]') && !document.querySelector('#vocab-panel.open'), { message: 'practice and the panel closed' });

  await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the practice dialog from L' });
  await page.key('Escape');
  await page.key('?');
  await page.waitFor(() => document.querySelector('dialog.modal[open].help-content'), { message: 'help' });
  await page.clickButton('The reading screen', { within: 'dialog.modal[open]' });
  await page.waitFor(() => document.querySelector('dialog.modal[open] .help-map-note'), { message: 'the map' });
  await page.evaluate(() => document.querySelector('dialog.modal[open] .help-pin-4').click());
  const menu = await page.evaluate(() => document.querySelector('dialog.modal[open] .help-map-note').textContent);
  assert.match(menu, /opens the menu: Vocabulary, Practice/, 'Help says where Practice is: in the menu');
  await page.evaluate(() => document.querySelector('dialog.modal[open] .frame-back').click());
  await page.clickButton('Keyboard', { within: 'dialog.modal[open]' });
  await page.waitFor(() => document.querySelector('dialog.modal[open] .help-keys'), { message: 'the keys' });
  const help = await page.evaluate(() => document.querySelector('dialog.modal[open]').textContent);
  assert.match(help, /Practise your saved words/, 'Help lists the key');
}

// ─── 2. The sheet keeps its height ────────────────────────────────────

const section = (partOfSpeech, senses) => ({ partOfSpeech, language: 'Spanish', definitions: senses.map((definition) => ({ definition, examples: [] })) });
const LONG_ENTRY = {
  es: [
    section('Noun', [
      'time (the indefinite continued progress of existence and events in the past, present and future regarded as a whole)',
      'weather (the state of the atmosphere at a given place and time, with respect to temperature, wind, cloudiness and precipitation)',
      'tense (a grammatical category that places the action or state expressed by a verb in the past, present or future)',
    ]),
    section('Adverb', ['a long while (for a period of time that is felt to be longer than it was)', 'in the end (after a long time, finally)']),
  ],
};

export async function sheetKeepsItsHeightWhileTheDefinitionLoads(ctx) {
  const words = ['del', 'río'];
  const saved = Object.fromEntries(words.map((w) => [w, ctx.fixtures.definitions[w]]));
  for (const w of words) ctx.fixtures.definitions[w] = LONG_ENTRY;
  try {
    for (const theme of ['light', 'dark']) {
      const page = await open(ctx, { settings: { 'hilight-theme': theme } });
      const measure = () =>
        page.evaluate(() => {
          const p = window.__e2e.popup();
          const y = (sel) => p.querySelector(sel)?.getBoundingClientRect().top ?? null;
          const body = p.querySelector('.hl-popup-body');
          const h = (sel) => Math.round((p.querySelector(sel)?.getBoundingClientRect().height ?? -1) * 10) / 10;
          return {
            label: window.__e2e.labelOf(p),
            more: y('.word-panel-low-line'),
            close: y('.panel-nav-close'),
            levels: y('.level-band'),
            scrolls: body.scrollHeight > body.clientHeight + 1,
            parts: { popup: h(':scope'), style: p.style.height, head: h('.hl-popup-head'), controls: h('.hl-popup-controls'), state: h('.hl-popup-state'), body: h('.hl-popup-body') },
          };
        });
      await page.evaluate(() => (window.__dict.hold = true));
      await press(page, 'casa');
      const first = await measure();
      await shot(page, `phone-02-sheet-placeholder-${theme}`);
      await page.evaluate(() => window.__release());
      await loaded(page);
      await page.settled({ atLeast: 300 });
      const after = await measure();
      await shot(page, `phone-02-sheet-loaded-short-${theme}`);
      await page.clickButton('Next word', { within: '.hl-popup' });
      await page.waitFor((l) => window.__e2e.popupLabel() !== l, { message: 'the next word' }, after.label);
      await loaded(page);
      // The next word opens low too (Ane, 4 Dec).
      await page.settled({ atLeast: 300 });
      const next = await measure();
      await shot(page, `phone-02-sheet-next-long-${theme}`);
      ctx.measure(`sheet | definition line top, ${theme}: placeholder / loaded / next word`, `${first.more} / ${after.more} / ${next.more}`, 'px');
      assert.ok(!next.scrolls, `the next word (${next.label}) has a long definition, and the low panel still does not scroll`);
      for (const [name, m] of [['loaded', after], ['next', next]]) {
        assert.ok(Math.abs(m.more - first.more) < 0.5, `the definition line stays: ${first.more} at first paint, ${m.more} ${name} (${JSON.stringify(first.parts)} → ${JSON.stringify(m.parts)})`);
        assert.ok(Math.abs(m.close - first.close) < 0.5, `close stays (${name})`);
        assert.ok(first.levels === null || Math.abs(m.levels - first.levels) < 0.5, `the level row stays (${name}: ${first.levels} → ${m.levels})`);
      }
      await page.close();
    }
  } finally {
    for (const w of words) {
      if (saved[w] === undefined) delete ctx.fixtures.definitions[w];
      else ctx.fixtures.definitions[w] = saved[w];
    }
  }
}

// ─── 3. A backup says what it did ─────────────────────────────────────

export async function backupSaysWhatItSaved(ctx) {
  const page = await open(ctx);
  const dir = ctx.tempDir('downloads');
  await page.allowDownloads(dir);
  for (const word of ['Marta', 'casa']) await page.markWord(word);
  await page.key('Escape');
  // Saved in Copies of your words (story KW5).
  await openCopies(page);
  await page.clickButton('Back up now', { within: '.copies-place' });
  // Said under the buttons (round A, MA4), not as a toast.
  const notice = await page.waitFor(() => document.querySelector('.copies-place .data-row-message')?.textContent, { message: 'the backup notice' });
  // Where it went first (R16 D3).
  assert.match(notice, /^(If Safari asks, tap Download\. The file goes to the Files app, in Downloads|The file goes to Downloads|The file goes to your Downloads folder, unless your browser asks where to save it)\. HiLight words, .+, \d{1,2} \w{3} \d{4}, \d{2}\.\d{2}\.json holds 2 words, 0 phrases, 0 notes and 1 book \(\d+ KB\)\.$/);
  await shot(page, 'phone-03-backup-notice');
  await page.waitFor((d) => readdirSync(d).some((f) => f.endsWith('.json')), { message: 'the file' }, dir).catch(() => {});
  await page.settled({ atLeast: 300 });
  assert.ok(readdirSync(dir).some((f) => /^HiLight words, .*\.json$/.test(f)), `the file was written (${readdirSync(dir).join(', ')})`);
}

// ─── 4. Menus and panels from the keyboard ────────────────────────────

export async function menusAndPanelsFromTheKeyboard(ctx) {
  const page = await open(ctx, { size: DESKTOP });
  const dir = ctx.tempDir('downloads');
  await page.allowDownloads(dir);
  const focused = async () => (await active(page)).text;

  // The vocabulary panel from the keyboard, once the book has saved words (a click marks one).
  for (const word of ['Marta', 'casa']) await page.markWord(word);
  await page.key('Escape');
  await page.key('v');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  // The panel's title takes focus (so the list's keys work at once); Tab goes on to Words, its first control (VT1).
  await page.waitFor(() => document.activeElement?.id === 'vocab-panel-title', { message: 'focus on the panel\'s title' });
  await page.key('Tab');
  await page.waitFor(() => document.activeElement?.textContent?.trim() === 'Words', { message: 'Tab reaches Words, the panel\'s first control' });
  await shot(page, 'desktop-04-vocab-keyboard');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Escape closes the panel' });
  const afterPanel = await active(page);
  assert.match(afterPanel.cls, /epub-scroller/, `the panel opened by a key gives focus to the text (${JSON.stringify(afterPanel)})`);

  // The desk, reached from the text with Shift+Tab: Enter opens it on its first place, Tab walks the places.
  await page.key('Tab', { shift: true });
  assert.equal((await active(page)).id, 'btn-desk', 'Shift+Tab from the text reaches the footline');
  await page.key('Enter');
  await page.waitFor(() => document.activeElement?.textContent === 'Vocabulary', { message: 'focus on Vocabulary, the first place' });
  await shot(page, 'desktop-04-desk-keyboard');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#desk'), { message: 'Escape closes the desk' });
  assert.equal((await active(page)).id, 'btn-desk');
  await page.key('Tab', { shift: true });
  await page.key('Tab');
  assert.equal((await active(page)).id, 'btn-desk', 'back on the footline by Tab');
  await page.key('Enter');
  await page.waitFor(() => document.activeElement?.textContent === 'Vocabulary', { message: 'the desk open again' });
  await page.key('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Practice');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('dialog.modal[open] .practice-note, .practice-content:is([open], .practice-column) .practice-sources'), { message: 'Practice from the desk by keys' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('dialog.modal[open]'), { message: 'practice closed' });
  // A place of the menu gives focus back to the text, where Space turns the page (PR 504, readers finding 9).
  const afterPractice = await active(page);
  assert.match(afterPractice.cls, /epub-scroller/, `focus back on the text after Practice (${JSON.stringify(afterPractice)})`);

  // Contents opened by a key: choosing an entry gives focus to the text, where Tab goes on word by word.
  await page.key('Escape');
  await page.key('t');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents' });
  // An entry's name, without the note under it.
  const entry = () => page.evaluate(() => document.activeElement?.querySelector('.toc-name')?.textContent ?? null);
  for (let i = 0; i < 6 && (await entry()) !== 'El puente'; i++) await page.key('Tab');
  assert.equal(await entry(), 'El puente', 'Tab reaches an entry');
  await page.key('Enter');
  // On a computer Contents stays open beside the page after a jump (W4); Escape closes it.
  await page.waitFor(() => document.querySelector('#toc-panel .toc-entry.now') && !window.__e2e.busy(), { message: 'El puente shown' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'Contents closed' });
  const afterContents = await active(page);
  assert.match(afterContents.cls, /epub-scroller/, `focus on the text after Contents (${JSON.stringify(afterContents)})`);
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'Tab from the text starts word by word' });
  await page.key('Escape');
  // Help opened by its key, closed by Escape: focus on the text, not the page.
  await page.key('?');
  await page.waitFor(() => document.querySelector('dialog.modal[open]'), { message: 'help' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('dialog.modal[open]'), { message: 'help closed' });
  assert.match((await active(page)).cls, /epub-scroller/, 'focus on the text after Help');
}

// ─── 5 and 13. Saving a phrase ────────────────────────────────────────

export async function savePhraseByTouch(ctx) {
  for (const theme of ['light', 'dark']) {
    const page = await open(ctx, { settings: { 'hilight-theme': theme } });
    await slide(page, 'vivía', 3);
    const label = () => page.evaluate(() => window.__e2e.popupLabel());
    assert.equal(await label(), 'Phrase: vivía en una');
    // No "Save phrase" button: a level saves it (story R12: none pressed until then); the ends move by their handles on the page.
    assert.equal(await page.buttonCenter('Save phrase', { within: '.hl-popup' }), null, 'no "Save phrase" button');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.hl-popup [aria-label="Phrase level"] [aria-pressed="true"]').length), 0, 'no level pressed until one saves it');
    assert.ok(await page.buttonCenter('Previous', { within: '.hl-popup', partial: true }), 'Previous in the phrase panel');
    assert.ok(await page.buttonCenter('Next', { within: '.hl-popup', partial: true }), 'Next in the phrase panel');
    await shot(page, `phone-05-phrase-sheet-${theme}`);
    if (theme === 'dark') {
      await page.close();
      continue;
    }
    const learning = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.hl-popup [aria-label="Phrase level"] button')].find((b) => b.getAttribute('aria-label') === 'Learning')));
    await page.click(learning.x, learning.y);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'saved as Learning' });
    await shot(page, 'phone-05-phrase-saved-state-line');
    // 13: closing the sheet raises no toast, and none sits on the vocabulary panel's footer.
    await page.tapOutsidePopup();
    await page.settled({ atLeast: 300 });
    assert.equal(await page.evaluate(() => document.querySelectorAll('.undo-toast').length), 0, 'no undo toast after the sheet closed');
    await page.openPlace('Vocabulary');
    await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the panel' });
    await page.settled({ atLeast: 500 });
    assert.equal(await page.evaluate(() => document.querySelectorAll('.undo-toast, .notice-toast').length), 0, 'no toast over the panel');
    await shot(page, 'phone-13-vocab-panel-no-toast');
    await page.clickButton('Close', { within: '#footline' });
    await page.close();
  }
}

export async function savePhraseWithNumberKeys(ctx) {
  const page = await open(ctx, { size: DESKTOP });
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'word by word' });
  await page.key('ArrowRight', { shift: true });
  await page.key('ArrowRight', { shift: true });
  await page.waitFor(() => (window.__e2e.popupLabel() ?? '').startsWith('Phrase: '), { message: 'a phrase of three words' });
  const chips = await page.evaluate(() => [...document.querySelectorAll('.hl-popup [aria-label="Phrase level"] .key-chip')].map((c) => c.textContent));
  assert.deepEqual(chips, ['1', '2', '3', 'I'], 'number chips on the phrase\'s levels, and I for Ignore at the end of the same row');
  await shot(page, 'desktop-05-phrase-sheet-keys');
  await page.key('3');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Known', { message: '3 saves it as Known' });
  await page.key('2');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: '2 makes it Learning' });
  await shot(page, 'desktop-05-phrase-saved-by-key');
}

// ─── 6. First-time tips (src/app/tips.ts) ─────────────────────────────

/** The tip on the page: its text and where it stands against the text, or null. */
const tipOnPage = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.slip-tip');
    if (!el) return null;
    return { bottom: el.getBoundingClientRect().bottom, text: el.textContent, footline: document.querySelector('#footline').getBoundingClientRect().top };
  });

/** Close the open definition or phrase with its × (a tap beside a word opens that word where a tap gives the meaning). */
async function closePopup(page) {
  const close = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.panel-nav-close, .hl-popup-close')));
  await page.click(close.x, close.y);
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
}

/** Hold a word, slide up into its levels and let go on `level`. */
async function chooseFromLevels(page, word, level) {
  const at = await page.wordRect(word, 0, { scroll: true });
  await page.holdFinger(at);
  await page.waitFor(() => document.querySelector('.level-ring'), { message: 'the levels above the word' });
  const cell = await page.evaluate((name) => {
    const label = [...document.querySelectorAll('.level-ring-label')].find((l) => l.textContent === name);
    const r = label.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, level);
  const above = { x: at.x, y: Math.max(cell.y, at.y - 30) };
  await page.moveFinger([...pointsAlong({ x: at.x, y: at.y }, above), ...pointsAlong(above, cell)]);
  await page.touch('touchEnd', []);
  await page.settled();
}

/**
 * Round A (MA8): no tip as a book opens and no outlined word. A tip comes only when a longer way was used: here, the
 * panel closed and the next new word tapped three times in a row brings the › tip, above the bottom bar. × closes it,
 * and it never comes again.
 */
export async function tipsComeOnlyAfterALongerWay(ctx) {
  const page = await open(ctx, { hint: true, settings: { 'hilight-touch-gestures': 'hold-menu' } });
  await page.settled({ atLeast: 500 });
  assert.equal(await tipOnPage(page), null, 'no tip as the book opens');
  assert.equal(await page.evaluate(() => window.__e2e.words().some((s) => s.classList.contains('hl-tip-word'))), false, 'no outlined word');
  // Four new words in a row, each opened by a tap with the panel closed between; slower than the phrase tip's few seconds.
  const words = await page.evaluate(() => {
    const h = window.__e2e;
    const all = h.words().filter((s) => h.inView(s) && s.dataset.level === '0');
    return all.slice(0, 4).map((s, i) => ({ ...h.rect(s), i }));
  });
  assert.equal(words.length, 4, 'four new words on screen');
  for (const [n, word] of words.entries()) {
    await page.click(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup(), { message: `word ${n + 1} open` });
    if (n < 3) {
      assert.equal(await tipOnPage(page), null, `no tip after ${n + 1} taps`);
      await closePopup(page);
      await page.settled({ atLeast: 4200 });
    }
  }
  const tip = await page.waitFor(() => document.querySelector('.slip-tip')?.textContent, { message: 'the › tip' });
  assert.match(tip, /›/);
  await shot(page, 'phone-06-tip-arrows');
  await page.clickButton('Close tip');
  await page.waitFor(() => document.querySelector('.slip-tip') === null, { message: 'the tip closed' });
  const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('hilight-tips')));
  assert.ok(stored.done.length > 0, `kept as shown (${JSON.stringify(stored)})`);
}

// ─── 7. Undo after a tap ──────────────────────────────────────────────

export async function aTapShowsNoMessage(ctx) {
  // A reader who has set a tap to mark a word.
  const page = await open(ctx, { settings: { 'hilight-touch-gestures': 'ring' } });
  // The owner's first finding (6 Dec) was a tap raising a separate "casa: learning · Undo" notice box; R21 design A
  // made it one message line. Since 9 Dec (Ane: "why do i still get notifs of the mark i put on a word") a tap that
  // marks shows no message at all: the word's mark is the sign.
  const notices = () =>
    page.evaluate(() => [...document.querySelectorAll('.app > .toast-area > *')].filter((el) => window.__e2e.visible(el)).map((el) => window.__e2e.text(el)));
  const nothingShown = async (w) => {
    const shown = await notices();
    assert.equal(shown.length, 0, `no message after the tap on ${w} (${JSON.stringify(shown)})`);
  };
  for (const w of ['casa', 'vivía', 'pequeña']) {
    const r = await page.wordRect(w, 0);
    await page.click(r.x, r.y);
    await page.waitFor((t) => window.__e2e.levelsOf(t).some((l) => l !== '0' && l !== undefined), { message: `${w} marked by the tap` }, w);
    await page.settled({ atLeast: 400 });
    await nothingShown(w);
  }
  await shot(page, 'phone-07-tap-no-message');
  // With the sheet open, a tap on another word marks it and closes the sheet (QM3), and again shows nothing.
  await press(page, 'agua');
  const rio = await page.wordRect('río', 1);
  await page.click(rio.x, rio.y);
  await page.waitFor(() => window.__e2e.popup() === null && window.__e2e.levelsOf('río').every((l) => l === '1'), { message: 'río marked, the sheet closed' });
  await page.settled({ atLeast: 400 });
  await nothingShown('río');
}

// ─── 10. Right to left and vertical text ──────────────────────────────

export async function arabicIsAlignedAndDirected(ctx) {
  const page = await open(ctx, { book: ctx.books.arabic });
  // The popup's header.
  await press(page, 'الولد');
  const head = await page.evaluate(() => {
    const word = window.__e2e.popup().querySelector('.word-panel-low-word');
    const main = word.parentElement.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(word);
    const text = range.getBoundingClientRect();
    return { dir: getComputedStyle(word).direction, gapRight: main.right - text.right, gapLeft: text.left - main.left };
  });
  assert.equal(head.dir, 'rtl', 'the headword runs right to left');
  // The header holds the word at its own width, before ▶ (the locked panel): the whole word shows.
  assert.ok(head.gapRight >= -0.5 && head.gapLeft >= -0.5, `the whole headword shows (${JSON.stringify(head)})`);
  await shot(page, 'phone-10-arabic-popup');
  // (A tap between two words looks for left-to-right neighbours: the close button instead.)
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  // The phrase on its low panel runs right to left too.
  await slide(page, 'كان', 3);
  const phrase = await page.waitFor(() => {
    const h = window.__e2e.popup()?.querySelector('.word-panel-low-word');
    return h && getComputedStyle(h).direction;
  }, { message: 'the phrase on its line' });
  assert.equal(phrase, 'rtl', 'the phrase runs right to left');
  await shot(page, 'phone-10-arabic-phrase-sheet');
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  // A practice card.
  await page.markWord('الولد');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await page.evaluate(() => document.querySelector('dialog.modal[open] .practice-source:last-of-type').click());
  await page.settled({ atLeast: 300 });
  // Pressed from the keyboard: the dialog opened by a key has focus on its close button; Start is reached with Tab.
  await page.evaluate(() => document.querySelector('dialog.modal[open] .practice-start').focus());
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('dialog.modal[open] .practice-word'), { message: 'a card' });
  const card = await page.evaluate(() => getComputedStyle(document.querySelector('dialog.modal[open] .practice-word')).direction);
  assert.equal(card, 'rtl', 'the card\'s word runs right to left');
  await shot(page, 'phone-10-arabic-practice-card');
}

export async function verticalBookOpensVerticalAndTheWordStaysClear(ctx) {
  // A book made in vertical text opens that way until the reader chooses Across for it (story V4).
  const page = await open(ctx, { book: ctx.books.japanese, settings: { 'hilight-analysers': JSON.stringify({ ja: 'no' }) } });
  assert.equal(await page.evaluate(() => getComputedStyle(window.__e2e.words()[0]).writingMode), 'vertical-rl', 'vertical as the book was made');
  await usableVerticalFont(page);
  // The columns are laid out as whole pages a moment after the text shows (PR 405): measure after that, as layout.e2e does.
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  await page.settled({ atLeast: 300 });
  await shot(page, 'phone-10-japanese-vertical');
  // The lowest word of a column on screen. Since whole pages with a foot margin (PRs 400 and 405, 8 Dec) the columns
  // end above the foot margin, a little above the screen's middle on the first page: the lowest word is the one a
  // sheet from the bottom would come closest to.
  const low = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words().filter((s) => h.inView(s) && s.dataset.word);
    const r = words.map((s) => ({ s, r: s.getBoundingClientRect() })).filter(({ r }) => r.top > innerHeight * 0.4 && r.height > 0 && r.left > innerWidth * 0.3 && r.right < innerWidth * 0.7).sort((a, b) => b.r.bottom - a.r.bottom)[0];
    if (!r) return null;
    r.s.setAttribute('data-e2e-low', '');
    return { x: r.r.left + r.r.width / 2, y: r.r.top + r.r.height / 2, text: r.s.textContent };
  });
  assert.ok(low, 'a word low in a column');
  await page.longPress(low.x, low.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the popup' });
  await page.settled({ atLeast: 500 });
  const overlap = await page.evaluate(() => {
    const w = window.__e2e.root().querySelector('[data-e2e-low]').getBoundingClientRect();
    const p = window.__e2e.popup().getBoundingClientRect();
    return { word: [w.top, w.bottom], popup: [p.top, p.bottom], covered: w.bottom > p.top && w.top < p.bottom && w.right > p.left && w.left < p.right };
  });
  assert.equal(overlap.covered, false, `the word is clear of the sheet (${JSON.stringify(overlap)})`);
  await shot(page, 'phone-10-japanese-vertical-low-word');
}

/**
 * The first tap in a vertical book on a phone, before the low panel's height is known: the panel drawn taller than
 * first guessed shortens the columns (VR1), and the words before the tapped one take more of them. The tapped word
 * stays on screen (red team 21 Dec, S-1: on a 393 × 659 phone the last word on screen moved off the left edge).
 */
export async function verticalFirstTapKeepsTheWordOnScreen(ctx) {
  // With the language pack, as a reader who said yes to it: its panel is the taller one.
  const page = await open(ctx, { book: null, size: { width: 393, height: 659 }, settings: { 'hilight-analysers': JSON.stringify({ ja: 'yes' }) } });
  await page.openBook(ctx.books.japanese, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: 'the language pack ready' });
  await usableVerticalFont(page);
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  await page.settled({ quietMs: 500 });
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-low-panel-height')), null, 'the panel not drawn yet');
  // The last unknown word on screen, in the column furthest left: the one that moves furthest when the columns before
  // it take more room.
  const target = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words().filter((s) => h.inView(s) && s.dataset.level === '0');
    const w = words[words.length - 1];
    const r = w.getBoundingClientRect();
    // Found again by its text and its place among words of the same text: the spans are drawn again around the tap.
    const nth = h.words().filter((s) => s.textContent === w.textContent).indexOf(w);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, text: w.textContent, nth };
  });
  await page.click(target.x, target.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the popup' });
  await page.settled({ quietMs: 800 });
  const after = await page.evaluate((t) => {
    const w = window.__e2e.words().filter((s) => s.textContent === t.text)[t.nth];
    const r = w.getBoundingClientRect();
    return { left: r.left, right: r.right, inView: window.__e2e.inView(w), stored: localStorage.getItem('hilight-low-panel-height') };
  }, target);
  assert.notEqual(after.stored, null, 'the panel was drawn and its height kept');
  assert.ok(after.left >= 0 && after.right <= 393 && after.inView, `"${target.text}" stays on screen (${JSON.stringify(after)})`);
}

/**
 * The page of a vertical book stays as it is from word to word: once the panel of a word with a line for its ending has
 * been drawn, a word without one, a word with a reading and a word in a phrase rearrange nothing (24 Dec 2026: the
 * columns were as short as each word's panel was tall, and the whole page was laid out again at nearly every new word).
 */
export async function verticalPageStaysStillFromWordToWord(ctx) {
  const page = await open(ctx, { book: null, size: PHONE, settings: { 'hilight-analysers': JSON.stringify({ ja: 'yes' }) } });
  await page.openBook(ctx.books.japanese, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: 'the language pack ready' });
  await usableVerticalFont(page);
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  await page.settled({ quietMs: 500 });
  const step = async (n) => {
    const at = await page.evaluate((i) => {
      const words = window.__e2e.words().filter((w) => window.__e2e.inView(w) && w.dataset.word);
      const r = words[Math.min(i, words.length - 1)].getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, n);
    await page.click(at.x, at.y);
    await page.waitFor(() => window.__e2e.popup(), { message: 'the popup' });
    await page.settled({ quietMs: 500 });
    return page.evaluate(() => {
      const popup = window.__e2e.popup();
      const lowest = Math.max(...window.__e2e.words().filter((w) => window.__e2e.inView(w, true)).map((w) => w.getBoundingClientRect().bottom));
      return { columns: window.__e2e.scroller().clientHeight, panel: Math.round(popup.getBoundingClientRect().height), covered: lowest > popup.getBoundingClientRect().top };
    });
  };
  const seen = [];
  for (let n = 0; n < 24; n += 2) seen.push(await step(n));
  assert.ok(seen.every((s) => !s.covered), `no panel covers a word (${JSON.stringify(seen)})`);
  assert.ok(new Set(seen.map((s) => s.panel)).size > 1, 'panels of different heights were opened');
  const changes = seen.slice(1).filter((s, i) => s.columns !== seen[i].columns).length;
  assert.ok(changes <= 1, `the columns keep their length from word to word (${JSON.stringify(seen)})`);
}

// ─── 11. The vocabulary panel's lookups ───────────────────────────────

export async function vocabularyPanelLooksUpOnlyWhatIsOnScreen(ctx) {
  const page = await open(ctx);
  const file = join(ctx.tempDir('words'), 'words.json');
  const words = Array.from({ length: 300 }, (_, i) => ({ language: 'es', word: `palabra${String(i).padStart(3, '0')}`, level: 1 + (i % 2) }));
  writeFileSync(file, JSON.stringify({ app: 'hilight', backup: 1, created: '2026-11-30T00:00:00Z', words, settings: {} }));
  // Opened in Copies of your words (story KW5): what it would do is shown first (KW3).
  await openCopies(page);
  const said = await addFromCopy(page, file);
  assert.match(said, /^Added from the backup: 300 words/);
  await closeSettings(page);
  await page.settled({ atLeast: 500 });
  const start = await page.evaluate(() => window.__dict.count);
  const startEntries = await page.evaluate(() => window.__dict.entries.length);
  // A visit: the book's words listed, then scrolled to the end.
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the panel again' });
  // The book's words are not marked yet: they wait behind the underlined "Aa" of the level row (R19 Q2, GV1).
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-list li'), { message: 'the book\'s words listed' });
  await page.settled({ atLeast: 3000 });
  const onOpen = (await page.evaluate(() => window.__dict.count)) - start;
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => document.querySelector('.vocab-scroll').scrollBy(0, 400));
    // A quick scroll: a fixed pace, shorter than a row's dwell before its lookup (ROW_DWELL_MS). Waiting for the page
    // to settle here let every row passed dwell long enough to be looked up.
    await sleep(150);
  }
  await page.settled({ atLeast: 3000 });
  const visit = (await page.evaluate(() => window.__dict.count)) - start;
  // A short word the dictionary lacks is also asked for in capitals, as a short form (usa: USA): one word, not two.
  const looked = await page.evaluate((from) => new Set(window.__dict.entries.slice(from).map((entry) => entry.toLowerCase())).size, startEntries);
  await page.clickButton('Close vocabulary', { within: '#vocab-panel .frame-last' });
  await page.settled({ atLeast: 1500 });
  const after = (await page.evaluate(() => window.__dict.count)) - start;
  ctx.measure('vocabulary panel | Wiktionary requests for 300 saved words: on opening (3 s)', onOpen, '');
  ctx.measure('vocabulary panel | Wiktionary requests for 300 saved words: whole visit, list scrolled to the end', visit, '');
  ctx.measure('vocabulary panel | Wiktionary requests for 300 saved words: after closing', after, '');
  ctx.measure('vocabulary panel | words looked up in the visit (a word the dictionary lacks costs two requests: the entry, then a search)', looked, '');
  assert.ok(onOpen > 0 && onOpen < 300, `some words on screen are looked up, not all (${onOpen} requests)`);
  assert.ok(looked <= 30, `at most 30 words looked up in a visit (${looked}, ${visit} requests)`);
  assert.equal(after, visit, 'none after the panel closed');
}

// ─── 12. Contents on a book that opens on a cover ─────────────────────

/** A 1 × 1 PNG. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** A book shaped like the test readers' novel: a cover file (an image), a blurb, a title page, two chapters. `blurbEntry`: the blurb has an entry of its own. */
function coverBook(dir, blurbEntry) {
  const page = (title, body) =>
    `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="es" lang="es"><head><meta charset="UTF-8"/><title>${title}</title></head><body>${body}</body></html>`;
  const text = 'El niño vivía con sus tíos en una casa de la calle. Nadie sabía que era especial, y él tampoco lo sabía todavía.';
  const sections = [
    ['cover.xhtml', page('Cubierta', '<div><img src="cover.png" alt=""/></div>')],
    ['blurb.xhtml', page('Sinopsis', `<p>${text}</p><p>${text}</p>`)],
    ['title.xhtml', page('Título', '<h1>El libro de prueba</h1>')],
    ['c1.xhtml', page('Uno', `<h2>1 El niño</h2><p>${text}</p><p>${text}</p>`)],
    ['c2.xhtml', page('Dos', `<h2>2 La carta</h2><p>${text}</p>`)],
  ];
  const toc = [['Cubierta', 'cover.xhtml'], ...(blurbEntry ? [['Sinopsis', 'blurb.xhtml']] : []), ['El libro de prueba', 'title.xhtml'], ['1 El niño', 'c1.xhtml'], ['2 La carta', 'c2.xhtml']];
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="es">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:e2e-cover-${blurbEntry ? 2 : 1}</dc:identifier><dc:title>Libro con cubierta ${blurbEntry ? 2 : 1}</dc:title><dc:language>es</dc:language><meta property="dcterms:modified">2026-11-30T00:00:00Z</meta></metadata>
  <manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="img" href="cover.png" media-type="image/png"/>${sections.map(([f], i) => `<item id="s${i}" href="${f}" media-type="application/xhtml+xml"/>`).join('')}</manifest>
  <spine>${sections.map((_, i) => `<itemref idref="s${i}"/>`).join('')}</spine>
</package>`;
  const nav = page('Contents', `<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol>${toc.map(([l, h]) => `<li><a href="${h}">${l}</a></li>`).join('')}</ol></nav>`);
  const bytes = zipStored([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
    ['OEBPS/content.opf', opf],
    ['OEBPS/nav.xhtml', nav],
    ['OEBPS/cover.png', PNG],
    ...sections.map(([f, html]) => [`OEBPS/${f}`, html]),
  ]);
  const file = join(dir, `cover-${blurbEntry ? 'blurb-entry' : 'no-blurb-entry'}.epub`);
  writeFileSync(file, bytes);
  return file;
}

export async function contentsMarksTheEntryAfterACover(ctx) {
  for (const blurbEntry of [false, true]) {
    const book = coverBook(ctx.tempDir('books'), blurbEntry);
    const page = await open(ctx, { book: null });
    await page.setInputFiles('input[type="file"][accept*=".epub"]', [book]);
    await page.waitFor(() => document.querySelector('.reader-area.open') && !window.__e2e.busy() && document.querySelector('#footline .footline-place'), { message: 'the book open', timeout: 15000 });
    await page.settled({ atLeast: 500 });
    const current = async () => {
      await page.openPlace('Contents');
      await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents' });
      await page.settled({ atLeast: 400 });
      const result = await page.evaluate(() => ({
        current: [...document.querySelectorAll('#toc-panel [aria-current="true"] .toc-name')].map((e) => e.textContent.trim()),
      }));
      return result;
    };
    const first = await current();
    // The reader opens on the first file with words (the blurb) or on the cover; either way the cover's entry is only current on the cover.
    if (first.current.includes('Cubierta')) assert.deepEqual(first.current, ['Cubierta']);
    else {
      assert.deepEqual(first.current, blurbEntry ? ['Sinopsis'] : [], `the blurb (${blurbEntry ? 'its own entry' : 'no entry'}): ${JSON.stringify(first)}`);
    }
    await shot(page, `phone-12-contents-after-cover-${blurbEntry ? 'blurb-entry' : 'no-blurb-entry'}`);
    // To chapter 1 and back to Contents: its entry is current.
    await page.clickButton('1 El niño', { within: '#toc-panel' });
    await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'chapter 1' });
    assert.deepEqual((await current()).current, ['1 El niño']);
    await page.close();
  }
}

/** The Spanish starter book until December 2026 (Gutenberg's Ratón Pérez). */
const STARTER_ES = new URL('../tests/fixtures/raton-perez.epub', import.meta.url).pathname;

/**
 * On a phone, the Spanish starter book's dedication (set 30% from the left) and its pictures (floated left and
 * right) leave the text its whole column, and in dark and sepia its black-on-white drawings take the page's colour
 * instead of standing as white boxes (live walk-through, 3 Dec).
 */
export async function picturesAndDedicationLeaveTheTextItsColumn(ctx) {
  for (const theme of ['dark', 'sepia']) {
    const page = await open(ctx, { book: STARTER_ES, settings: { 'hilight-theme': theme } });
    const found = await page.waitFor(
      () => {
        const root = window.__e2e.root();
        const book = root.querySelector('#hilight-book');
        const dedication = [...root.querySelectorAll('div, p')].find((el) => el.textContent.trim().startsWith('Hace cerca de'));
        const pictures = [...root.querySelectorAll('#hilight-book img')];
        if (!book || !dedication || pictures.length < 2 || pictures.some((img) => !img.complete)) return null;
        const column = book.getBoundingClientRect().width;
        const beside = pictures.filter((img) => {
          for (let el = img; el && el !== book; el = el.parentElement) if (getComputedStyle(el).float !== 'none') return true;
          return false;
        });
        return {
          dedicationShare: dedication.getBoundingClientRect().width / column,
          beside: beside.length,
          lineArt: pictures.filter((img) => img.hasAttribute('data-hl-line-art')).length,
          pictures: pictures.length,
        };
      },
      { message: 'the first story with its dedication and pictures', timeout: 15000 },
    );
    assert.ok(found.dedicationShare > 0.7, `the dedication takes most of the column, not ${Math.round(found.dedicationShare * 100)}%`);
    assert.equal(found.beside, 0, 'no picture floats beside the text on a phone');
    assert.ok(found.lineArt >= 2, `the drawings are taken for line art (${found.lineArt} of ${found.pictures})`);
    await page.evaluate(() => {
      const root = window.__e2e.root();
      [...root.querySelectorAll('.hl-word')].find((w) => w.textContent === 'advenimiento')?.scrollIntoView({ block: 'center' });
    });
    await shot(page, `phone-pictures-${theme}`);
    await page.close();
  }
}
