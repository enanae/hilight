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
import { closeSettings, openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };
const DESKTOP = { width: 1280, height: 800, mobile: false };
const SHOTS = process.env.READER_FIXES_SHOTS || null;

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await sleep(250);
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
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-tabs, .phrase-text'), { message: `the popup of ${text}` });
  return rect;
}

const loaded = (page) =>
  page.waitFor(() => {
    const p = window.__e2e.popup();
    return p && !p.querySelector('.hl-popup-loading') && p.querySelector('.hl-popup-controls');
  }, { message: 'the definition loaded', timeout: 8000 });

/** Points every `step` px from a to b. */
function path(a, b, step = 8) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
}

async function fingerDrag(page, points) {
  await page.touch('touchStart', [points[0]]);
  for (const p of points.slice(1)) {
    await sleep(16);
    await page.touch('touchMove', [p]);
  }
  await sleep(16);
  await page.touch('touchEnd', []);
  await sleep(80);
}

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
  await fingerDrag(page, path(run[0], run.at(-1)));
  await page.waitFor(() => (window.__e2e.popupLabel() ?? '').startsWith('Phrase: '), { message: 'the phrase sheet' });
  await sleep(200);
}

// ─── 1. Practice with a book open ─────────────────────────────────────

export async function practiceFromTheDeskThePanelAndAKey(ctx) {
  const page = await open(ctx);
  // A saved word, so that the start screen has counts.
  const marta = await page.wordRect('Marta', 0);
  await page.click(marta.x, marta.y);
  await page.openDesk();
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk' });
  await shot(page, 'phone-01-desk-practice');
  await page.clickButton('Practice', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the practice dialog from the desk' });
  const start = await page.evaluate(() => document.querySelector('dialog.modal[open]').textContent);
  assert.match(start, /Any of my Spanish words/, `the start screen offers any words (${start})`);
  assert.doesNotMatch(start, /\bready\b|\bdue\b/, 'no count of words ready (design rule 2)');
  await shot(page, 'phone-09-practice-start');
  await page.clickButton('Close', { within: 'dialog.modal[open]' });
  await page.waitFor(() => !document.querySelector('dialog.modal[open]'), { message: 'practice closed' });

  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await sleep(400);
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
  await page.clickButton('4. The desk', { within: 'dialog.modal[open]' });
  const desk = await page.evaluate(() => document.querySelector('dialog.modal[open] .help-map-note').textContent);
  assert.match(desk, /opens the desk: Vocabulary, Practice/, 'Help says where Practice is: a place on the desk');
  // Below the fold of a phone's screen: pressed as the keyboard would.
  await page.evaluate(() => [...document.querySelectorAll('dialog.modal[open] .help-fold')].find((b) => b.textContent.includes('Keys on a laptop')).click());
  await page.waitFor(() => document.querySelector('dialog.modal[open] .help-keyboard'), { message: 'the keys' });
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
            more: y('.word-panel-tabs'),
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
      await sleep(300);
      const after = await measure();
      await shot(page, `phone-02-sheet-loaded-short-${theme}`);
      await page.clickButton('Next word', { within: '.hl-popup' });
      await page.waitFor((l) => window.__e2e.popupLabel() !== l, { message: 'the next word' }, after.label);
      await loaded(page);
      await sleep(300);
      const next = await measure();
      await shot(page, `phone-02-sheet-next-long-${theme}`);
      ctx.measure(`sheet | tabs top, ${theme}: placeholder / loaded / next word`, `${first.more} / ${after.more} / ${next.more}`, 'px');
      assert.ok(!next.scrolls, `the next word (${next.label}) has a long definition, and Here still does not scroll`);
      for (const [name, m] of [['loaded', after], ['next', next]]) {
        assert.ok(Math.abs(m.more - first.more) < 0.5, `the tabs stay: ${first.more} at first paint, ${m.more} ${name} (${JSON.stringify(first.parts)} → ${JSON.stringify(m.parts)})`);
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
  for (const word of ['Marta', 'casa']) {
    const r = await page.wordRect(word, 0);
    await page.click(r.x, r.y);
  }
  // Back up is on Settings' Data page, beside Open a backup (story DD4).
  await openSettingsAt(page, 'data');
  await page.evaluate(() => [...document.querySelectorAll('.modal button')].find((b) => b.textContent.trim() === 'Back up').scrollIntoView({ block: 'center' }));
  await sleep(300);
  await page.clickButton('Back up', { within: '.modal' });
  const notice = await page.waitFor(() => document.querySelector('.notice-toast')?.textContent, { message: 'the backup notice' });
  assert.match(notice, /^hilight-backup-\d{4}-\d{2}-\d{2}\.json holds 2 words, 0 phrases and 0 notes\.$/);
  await shot(page, 'phone-03-backup-notice');
  await page.waitFor((d) => readdirSync(d).some((f) => f.endsWith('.json')), { message: 'the file' }, dir).catch(() => {});
  await sleep(300);
  assert.ok(readdirSync(dir).some((f) => /^hilight-backup-.*\.json$/.test(f)), `the file was written (${readdirSync(dir).join(', ')})`);
}

// ─── 4. Menus and panels from the keyboard ────────────────────────────

export async function menusAndPanelsFromTheKeyboard(ctx) {
  const page = await open(ctx, { size: DESKTOP });
  const dir = ctx.tempDir('downloads');
  await page.allowDownloads(dir);
  const focused = async () => (await active(page)).text;

  // The vocabulary panel's ⋯ menu: the two Forget buttons, usable once the book has saved words (a click marks one).
  for (const word of ['Marta', 'casa']) {
    const r = await page.wordRect(word, 0);
    await page.click(r.x, r.y);
  }
  await page.key('v');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  // The panel's title takes focus (so the list's keys work at once); Tab goes on to the ⋯ button, its first control.
  await page.waitFor(() => document.activeElement?.id === 'vocab-panel-title', { message: 'focus on the panel\'s title' });
  await page.key('Tab');
  await page.waitFor(() => document.activeElement?.getAttribute('aria-label') === 'More', { message: 'Tab reaches the ⋯ button, the panel\'s first control' });
  await page.waitFor(() => [...document.querySelectorAll('#vocab-menu [role="menuitem"]')].every((b) => !b.disabled), { message: 'both Forget buttons usable' });
  await page.key('Enter');
  await page.waitFor(() => document.activeElement?.textContent?.trim() === 'Forget this book’s words', { message: 'focus on the first item' });
  await shot(page, 'desktop-04-vocab-menu-keyboard');
  await page.key('ArrowDown');
  assert.equal(await focused(), 'Forget all my words');
  await page.key('ArrowDown');
  assert.equal(await focused(), 'Forget this book’s words', 'the down arrow goes round');
  await page.key('ArrowUp');
  assert.equal(await focused(), 'Forget all my words', 'the up arrow goes round');
  await page.key('Home');
  assert.equal(await focused(), 'Forget this book’s words');
  await page.key('End');
  assert.equal(await focused(), 'Forget all my words');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#vocab-menu.open'), { message: 'Escape closes the menu' });
  assert.equal((await active(page)).label, 'More', 'focus back on the ⋯ button');
  assert.ok(await page.evaluate(() => document.querySelector('#vocab-panel.open') !== null), 'the panel stays open');
  await page.key('ArrowDown');
  await page.waitFor(() => document.activeElement?.textContent?.trim() === 'Forget this book’s words', { message: 'the down arrow opens it on its first item' });
  await page.key('Tab');
  await page.waitFor(() => !document.querySelector('#vocab-menu.open'), { message: 'Tab closes the menu' });
  assert.equal((await active(page)).label, 'More', 'focus back on the ⋯ button after Tab');
  await page.key(' ');
  await page.waitFor(() => document.activeElement?.textContent?.trim() === 'Forget this book’s words', { message: 'Space opens it' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#vocab-menu.open'), { message: 'Escape closes the menu again' });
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
  assert.equal((await active(page)).id, 'btn-desk', 'focus back on the footline after Practice');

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

export async function savePhraseByTouchWithItsEnds(ctx) {
  for (const theme of ['light', 'dark']) {
    const page = await open(ctx, { settings: { 'hilight-theme': theme } });
    await slide(page, 'vivía', 3);
    const label = () => page.evaluate(() => window.__e2e.popupLabel());
    assert.equal(await label(), 'Phrase: vivía en una');
    // No "Save phrase" button: a level saves it; the ends' controls are behind the menu.
    assert.equal(await page.buttonCenter('Save phrase', { within: '.hl-popup' }), null, 'no "Save phrase" button');
    assert.ok(await page.evaluate(() => /Unknown/.test(document.querySelector('.hl-popup [aria-label="Phrase level"] [aria-current]')?.textContent ?? '')), 'Unknown is pressed until a level saves it');
    assert.equal(await page.buttonCenter('Add the word before', { within: '.hl-popup' }), null, 'the ends are not adjusted until asked');
    assert.ok(await page.buttonCenter('Previous', { within: '.hl-popup', partial: true }), 'Previous in the phrase sheet');
    assert.ok(await page.buttonCenter('Next', { within: '.hl-popup', partial: true }), 'Next in the phrase sheet');
    await shot(page, `phone-05-phrase-sheet-${theme}`);
    // The menu by touch.
    await page.clickButton('More', { within: '.hl-popup' });
    await page.waitFor(() => document.querySelector('.hl-popup [role="menu"]'), { message: 'the phrase menu' });
    const rows = await page.evaluate(() => [...document.querySelectorAll('.hl-popup [role="menu"] [role^="menuitem"]')].map((r) => r.querySelector('.hl-popup-menu-label').textContent));
    assert.deepEqual(rows, ['Adjust the ends'], 'the phrase menu\'s rows');
    await shot(page, `phone-05-phrase-menu-${theme}`);
    await page.clickButton('Adjust the ends', { within: '.hl-popup' });
    await page.clickButton('Add the word before', { within: '.hl-popup' });
    await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en una', { message: 'a word added at the start' });
    await page.clickButton('Remove the last word', { within: '.hl-popup' });
    await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'a word dropped at the end' });
    assert.ok(await page.evaluate(() => document.querySelector('.hl-popup [aria-label="Add the word before"]').disabled), 'nothing before the paragraph\'s first word');
    await shot(page, `phone-05-phrase-ends-${theme}`);
    await page.clickButton('Done', { within: '.hl-popup' });
    await page.waitFor(() => document.querySelector('.hl-popup .phrase-words') && !document.querySelector('.hl-popup .phrase-ends'), { message: 'the word lines again' });
    if (theme === 'dark') {
      await page.close();
      continue;
    }
    const learning = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.hl-popup [aria-label="Phrase level"] button')].find((b) => /Learning/.test(b.textContent))));
    await page.click(learning.x, learning.y);
    await page.waitFor(() => /Phrase saved as Learning/.test(document.querySelector('.hl-popup .hl-popup-state')?.textContent ?? ''), { message: 'the state line says so' });
    await shot(page, 'phone-05-phrase-saved-state-line');
    // 13: closing the sheet raises no toast, and none sits on the vocabulary panel's footer.
    await page.tapOutsidePopup();
    await sleep(300);
    assert.equal(await page.evaluate(() => document.querySelectorAll('.undo-toast').length), 0, 'no undo toast after the sheet closed');
    await page.openPlace('Vocabulary');
    await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the panel' });
    await sleep(500);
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
  assert.deepEqual(chips, ['1', '2', '3'], 'number chips on the phrase\'s levels');
  await shot(page, 'desktop-05-phrase-sheet-keys');
  await page.key('3');
  await page.waitFor(() => /Phrase saved as Known/.test(document.querySelector('.hl-popup .hl-popup-state')?.textContent ?? ''), { message: '3 saves it as Known' });
  await page.key('2');
  await page.waitFor(() => /Phrase saved as Learning/.test(document.querySelector('.hl-popup .hl-popup-state')?.textContent ?? ''), { message: '2 makes it Learning' });
  await shot(page, 'desktop-05-phrase-saved-by-key');
  // The phrase's menu from the keyboard: Tab into the sheet, Enter on "More" opens it on its first row, the arrows move, Escape closes only the menu.
  await page.evaluate(() => document.querySelector('.hl-popup .hl-popup-menu-btn').focus());
  await page.key('Enter');
  await page.waitFor(() => document.activeElement?.closest('.hl-popup [role="menu"]'), { message: 'the menu open on its first row' });
  const first = await page.evaluate(() => document.activeElement.textContent);
  await page.key('ArrowDown');
  const second = await page.evaluate(() => document.activeElement.textContent);
  assert.notEqual(first, second, 'the arrow moved to the next row');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.hl-popup [role="menu"]') && document.activeElement?.classList.contains('hl-popup-menu-btn'), { message: 'the menu closed, focus on its button' });
  assert.ok(await page.evaluate(() => window.__e2e.popup() !== null), 'the sheet stays open');
  // "Add a note" from the menu, by the keyboard: the note view.
  await page.key('Enter');
  await page.waitFor(() => document.activeElement?.closest('.hl-popup [role="menu"]'), { message: 'the menu again' });
  await page.key('End');
  assert.match(await page.evaluate(() => document.activeElement.textContent), /Add a note/);
  await page.key('Enter');
  await page.waitFor(() => document.activeElement?.classList.contains('hl-note-input'), { message: 'the note view' });
  await shot(page, 'desktop-05-phrase-note-view');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('[aria-label="Phrase level"]'), { message: 'back to the sheet' });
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
  await page.touch('touchStart', [{ x: at.x, y: at.y }]);
  await sleep(650);
  await page.waitFor(() => document.querySelector('.level-ring'), { message: 'the levels above the word' });
  const cell = await page.evaluate((name) => {
    const label = [...document.querySelectorAll('.level-ring-label')].find((l) => l.textContent === name);
    const r = label.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, level);
  const above = { x: at.x, y: Math.max(cell.y, at.y - 30) };
  for (const p of [...path({ x: at.x, y: at.y }, above), ...path(above, cell)]) {
    await sleep(16);
    await page.touch('touchMove', [p]);
  }
  await sleep(16);
  await page.touch('touchEnd', []);
  await sleep(200);
}

export async function tipsTeachOneGestureAtATimeThenGoForGood(ctx) {
  const page = await open(ctx, { hint: true, settings: { 'hilight-touch-gestures': 'hold-menu' } });
  const first = await tipOnPage(page);
  assert.match(first?.text ?? '', /Tap a word to see what it means/, 'the first tip on the first visit');
  // Round 6 (Q10): a slip over the page, just above the footline.
  assert.ok(first.bottom <= first.footline && first.bottom >= first.footline - 20, `just above the footline (${first.bottom}, ${first.footline})`);
  assert.ok(await page.evaluate(() => window.__e2e.words().some((s) => s.classList.contains('hl-tip-word'))), 'a word to try it on');
  await shot(page, 'phone-06-tip-tap');

  const marta = await page.wordRect('Marta', 0, { scroll: true });
  await page.click(marta.x, marta.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the definition from a tap' });
  assert.equal(await tipOnPage(page), null, 'no tip while the definition is open');
  await closePopup(page);
  await page.waitFor(() => /› goes on to the next new word/.test(document.querySelector('.slip-tip')?.textContent ?? ''), { message: 'the second tip: the arrows' });
  await shot(page, 'phone-06-tip-arrows');

  // An open word, then its ›.
  await page.click(marta.x, marta.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the definition again' });
  await page.clickButton('Next word', { within: '.hl-popup' });
  await closePopup(page);
  await page.waitFor(() => /slide along the line/.test(document.querySelector('.slip-tip')?.textContent ?? ''), { message: 'the third tip: a phrase' });

  await slide(page, 'vivía', 3);
  await page.waitFor(() => /Drag a dot/.test(window.__e2e.popup()?.querySelector('.tip-in-sheet')?.textContent ?? ''), { message: 'the ends tip in the sheet' });
  await shot(page, 'phone-06-tip-ends');
  await closePopup(page);

  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)') || window.__e2e.words().length > 0, { message: 'the app again' });
  await page.openBook(ctx.books.spanish).catch(() => {});
  await page.waitForBook();
  assert.equal(await tipOnPage(page), null, 'the tips done stay done');

  const other = await open(ctx, { hint: true, settings: { 'hilight-touch-gestures': 'hold-menu' } });
  await other.clickButton('No more tips');
  await other.waitFor(() => document.querySelector('.slip-tip') === null, { message: 'tips off' });
  assert.equal(JSON.parse(await other.evaluate(() => localStorage.getItem('hilight-tips'))).off, true);
}

// ─── 7. Undo after a tap ──────────────────────────────────────────────

export async function tapRaisesNoNotice(ctx) {
  const page = await open(ctx);
  // The owner's finding: a tap changes the word's level and says nothing (no "casa: learning · Undo" notice).
  const toasts = () => page.evaluate(() => document.querySelectorAll('.app > .toast-area > *, .undo-toast, .notice-toast').length);
  for (const w of ['casa', 'vivía', 'pequeña']) {
    const r = await page.wordRect(w, 0);
    await page.click(r.x, r.y);
    await page.waitFor((t) => window.__e2e.levelsOf(t).some((l) => l !== '0' && l !== undefined), { message: `${w} marked by the tap` }, w);
    await sleep(400);
    assert.equal(await toasts(), 0, `no notice after the tap on ${w}`);
  }
  await shot(page, 'phone-07-tap-no-notice');
  // With the sheet open, a tap on another word moves the sheet and marks nothing.
  await press(page, 'agua');
  const before = await page.counts();
  const rio = await page.wordRect('río', 1);
  await page.click(rio.x, rio.y);
  await page.waitFor(() => /río/.test(window.__e2e.popupLabel() ?? ''), { message: 'the sheet on río' });
  assert.deepEqual(await page.counts(), before, 'nothing marked');
}

// ─── 10. Right to left and vertical text ──────────────────────────────

export async function arabicIsAlignedAndDirected(ctx) {
  const page = await open(ctx, { book: ctx.books.arabic });
  // The popup's header.
  await press(page, 'الولد');
  const head = await page.evaluate(() => {
    const word = window.__e2e.popup().querySelector('.hl-popup-head .hl-popup-word');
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
  // The phrase sheet's word lines.
  await slide(page, 'كان', 3);
  const lines = await page.evaluate(() =>
    [...window.__e2e.popup().querySelectorAll('.phrase-word-head')].map((h) => {
      const range = document.createRange();
      range.selectNodeContents(h);
      const box = h.getBoundingClientRect();
      return { dir: getComputedStyle(h).direction, right: box.right - range.getBoundingClientRect().right, text: h.textContent };
    }),
  );
  assert.ok(lines.length > 0 && lines.every((l) => l.dir === 'rtl' && l.right < 4), `word lines run and align right to left (${JSON.stringify(lines)})`);
  await shot(page, 'phone-10-arabic-phrase-sheet');
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  // A practice card.
  const word = await page.wordRect('الولد', 0, { scroll: true });
  await page.click(word.x, word.y);
  await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await page.evaluate(() => document.querySelector('dialog.modal[open] .practice-source:last-of-type').click());
  await sleep(300);
  // Pressed from the keyboard: the dialog opened by a key has focus on its close button; Start is reached with Tab.
  await page.evaluate(() => document.querySelector('dialog.modal[open] .practice-start').focus());
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('dialog.modal[open] .practice-word'), { message: 'a card' });
  const card = await page.evaluate(() => getComputedStyle(document.querySelector('dialog.modal[open] .practice-word')).direction);
  assert.equal(card, 'rtl', 'the card\'s word runs right to left');
  await shot(page, 'phone-10-arabic-practice-card');
}

export async function verticalBookOpensVerticalAndTheWordStaysClear(ctx) {
  // The default setting is horizontal: the book opens horizontal, as the test reader found.
  const plain = await open(ctx, { book: ctx.books.japanese, settings: { 'hilight-analysers': JSON.stringify({ ja: 'no' }) } });
  assert.equal(await plain.evaluate(() => getComputedStyle(window.__e2e.words()[0]).writingMode), 'horizontal-tb', 'horizontal with the default setting');
  await plain.close();
  const page = await open(ctx, { book: ctx.books.japanese, settings: { 'hilight-vertical': 'book', 'hilight-analysers': JSON.stringify({ ja: 'no' }) } });
  assert.equal(await page.evaluate(() => getComputedStyle(window.__e2e.words()[0]).writingMode), 'vertical-rl', 'vertical with "as the book says"');
  await shot(page, 'phone-10-japanese-vertical');
  // A word low in a column on screen.
  const low = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words().filter((s) => h.inView(s) && s.dataset.word);
    const r = words.map((s) => ({ s, r: s.getBoundingClientRect() })).filter(({ r }) => r.top > innerHeight * 0.62 && r.left > innerWidth * 0.3 && r.right < innerWidth * 0.7).sort((a, b) => b.r.bottom - a.r.bottom)[0];
    if (!r) return null;
    r.s.setAttribute('data-e2e-low', '');
    return { x: r.r.left + r.r.width / 2, y: r.r.top + r.r.height / 2, text: r.s.textContent };
  });
  assert.ok(low, 'a word low in a column');
  await page.longPress(low.x, low.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the popup' });
  await sleep(500);
  const overlap = await page.evaluate(() => {
    const w = window.__e2e.root().querySelector('[data-e2e-low]').getBoundingClientRect();
    const p = window.__e2e.popup().getBoundingClientRect();
    return { word: [w.top, w.bottom], popup: [p.top, p.bottom], covered: w.bottom > p.top && w.top < p.bottom && w.right > p.left && w.left < p.right };
  });
  assert.equal(overlap.covered, false, `the word is clear of the sheet (${JSON.stringify(overlap)})`);
  await shot(page, 'phone-10-japanese-vertical-low-word');
}

// ─── 11. The vocabulary panel's lookups ───────────────────────────────

export async function vocabularyPanelLooksUpOnlyWhatIsOnScreen(ctx) {
  const page = await open(ctx);
  const file = join(ctx.tempDir('words'), 'words.json');
  const words = Array.from({ length: 300 }, (_, i) => ({ language: 'es', word: `palabra${String(i).padStart(3, '0')}`, level: 1 + (i % 2) }));
  writeFileSync(file, JSON.stringify({ app: 'hilight', backup: 1, created: '2026-11-30T00:00:00Z', words, settings: {} }));
  // Opened from Settings' Data page, where Back up and Open a backup sit (story DD4).
  await openSettingsAt(page, 'data');
  await page.setInputFiles('.backup-open-input', [file]);
  // A restore that changed words says so with Undo beside it.
  await page.waitFor(() => /Restored 300 words/.test(document.querySelector('.undo-toast')?.textContent ?? ''), { message: 'the words imported' });
  await closeSettings(page);
  await sleep(500);
  const start = await page.evaluate(() => window.__dict.count);
  const startEntries = await page.evaluate(() => window.__dict.entries.length);
  // A visit: the saved words listed (not only this book's), then scrolled to the end.
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the panel again' });
  await page.choose('Show', 'saved', { within: '#vocab-panel' });
  await sleep(3000);
  const onOpen = (await page.evaluate(() => window.__dict.count)) - start;
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => document.querySelector('.vocab-scroll').scrollBy(0, 400));
    await sleep(150);
  }
  await sleep(3000);
  const visit = (await page.evaluate(() => window.__dict.count)) - start;
  const looked = await page.evaluate((from) => new Set(window.__dict.entries.slice(from)).size, startEntries);
  await page.clickButton('Close', { within: '#footline' });
  await sleep(1500);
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
    await sleep(500);
    const current = async () => {
      await page.openPlace('Contents');
      await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents' });
      await sleep(400);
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

const STARTER_ES = new URL('../public/starters/es.epub', import.meta.url).pathname;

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
