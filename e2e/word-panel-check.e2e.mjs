/**
 * The word panel check with 102 readers (8 Dec) and the focus group (9 Dec): the low word panel is as tall as its
 * definition, Listen sits beside the word and the level's name above the levels, a word just
 * marked pulses once as the panel moves on (Ane: "Move on, marked word pulses"), and Settings draws the choice of
 * moving on or staying (Ane: "a setting with a nice illustration").
 */
import assert from 'node:assert/strict';
import { RecordedDictionary } from './lib/recorded-dictionary.mjs';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const DICT = new URL('../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;
const GERMAN = new URL('../public/starters/de.epub', import.meta.url).pathname;
const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** A 375 px phone with the German starter book, its definitions from the recorded dictionary. */
async function germanPhone(ctx, size = { width: 375, height: 812 }) {
  const page = await ctx.newPage({ ...size, formTables: 'real' });
  page.answerOutside(new RecordedDictionary(DICT).answerer());
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(GERMAN, { timeout: 60_000 });
  await settle(page, 800);
  return page;
}

/** Tap the word at this place among the book's words, and wait for its low word panel. */
async function openWordAt(page, index) {
  await page.evaluate((i) => window.__e2e.words()[i].scrollIntoView({ block: 'center' }), index);
  await settle(page, 300);
  const at = await page.evaluate((i) => window.__e2e.rect(window.__e2e.words()[i]), index);
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss'), { message: 'the low word panel with a definition' });
  await settle(page, 600);
  return page.evaluate(() => ({ top: Math.round(window.__e2e.popup().getBoundingClientRect().top), word: window.__e2e.popup().querySelector('.word-panel-low-word')?.textContent }));
}

export async function theLowWordPanelIsAsTallAsItsDefinition(ctx) {
  // Word panel focus group (9 Dec): no empty line under a short definition. Stufe, Schwester and mir have one-line
  // definitions and share one top edge; gerne's longer one raises it by a line at most.
  const page = await germanPhone(ctx);
  const tops = {};
  for (const index of [3, 12, 40, 6]) {
    const opened = await openWordAt(page, index);
    tops[opened.word] = opened.top;
    await page.key('Escape');
    await settle(page);
  }
  const short = [tops.Stufe, tops.Schwester, tops.mir];
  assert.equal(new Set(short).size, 1, `one top edge for one-line definitions: ${JSON.stringify(tops)}`);
  // 60 px more since the ergonomics round (9 Dec): ‹ and Next word have a row of their own above Close.
  assert.ok(812 - short[0] <= 290, `a one-line definition's panel is no taller than 290 px: ${812 - short[0]}`);
  assert.ok(short[0] - tops.gerne > 0 && short[0] - tops.gerne <= 30, `a longer definition grows it by a line at most: ${JSON.stringify(tops)}`);
}

export async function steppingWordToWordKeepsTheTopEdge(ctx) {
  // Focus group follow-up (9 Dec): the panel grows for gerne's longer definition and keeps that height for the words
  // after it, so the top edge never jumps while the reader steps with ›; it is as tall as its content when opened again.
  for (const size of [{ width: 375, height: 812 }, { width: 320, height: 568 }]) {
    const page = await germanPhone(ctx, size);
    const first = await openWordAt(page, 6);
    const tops = [first.top];
    for (let i = 0; i < 4; i++) {
      await page.clickButton('Next word', { within: '.hl-popup' });
      await settle(page, 700);
      tops.push(await page.evaluate(() => Math.round(window.__e2e.popup().getBoundingClientRect().top)));
    }
    assert.equal(new Set(tops).size, 1, `one top edge while stepping at ${size.width} px: ${JSON.stringify(tops)}`);
    await page.key('Escape');
    await settle(page);
    const again = await openWordAt(page, 3);
    assert.ok(again.top > first.top, `opened again on a short definition, the panel is lower (${first.top}, ${again.top})`);
  }
}

export async function listenIsBesideTheWordAndTheLevelIsNamedAboveTheLevels(ctx) {
  // Word panel focus group (9 Dec): Listen beside the word, as on the computer's card; Translate the sentence and Fix stay
  // visible; the chosen level's name ends their row, right above the levels, and follows a new mark.
  const page = await germanPhone(ctx);
  await openWordAt(page, 12);
  const read = () =>
    page.evaluate(() => {
      const p = window.__e2e.popup();
      const box = (s) => p.querySelector(s)?.getBoundingClientRect() ?? null;
      const word = box('.word-panel-low-word');
      const listen = box('.word-panel-low-row > .word-panel-low-listen');
      const named = box('.word-panel-low-actions > .word-panel-low-level');
      const levels = box('.level-band-row');
      return {
        listenBeside: listen !== null && Math.abs(listen.top + listen.height / 2 - (word.top + word.height / 2)) < 12,
        // By their names: Translate the sentence also holds its hidden "Translating..." label, to keep its width (PR 625).
        buttons: [...p.querySelectorAll('.word-panel-low-actions > button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()),
        name: p.querySelector('.word-panel-low-level b')?.textContent ?? null,
        purpose: (() => {
          const span = p.querySelector('.word-panel-low-level span');
          const r = span?.getBoundingClientRect();
          return r && r.width > 0 && span.scrollWidth <= Math.ceil(r.width) ? span.textContent : null;
        })(),
        nameAbove: named !== null && named.bottom <= levels.top && levels.top - named.bottom < 30,
        nameWhole: named !== null && p.querySelector('.word-panel-low-level b').scrollWidth <= Math.ceil(named.width),
        bandLine: [...p.querySelectorAll('.level-band-chosen')].some((el) => el.getClientRects().length > 0),
      };
    });
  const before = await read();
  assert.ok(before.listenBeside, 'Listen beside the word');
  // Open in Vocabulary ends the row since 10 Dec (Ane), out of the word's line.
  assert.deepEqual(before.buttons, ['Translate the sentence', 'Fix', 'Open in Vocabulary']);
  assert.equal(before.name, 'Unknown');
  assert.equal(before.purpose, 'New to you', 'what the level is for shows under its name');
  assert.ok(before.nameAbove && before.nameWhole, `the level's name, whole, right above the levels: ${JSON.stringify(before)}`);
  assert.equal(before.bandLine, false, 'no second line naming the level under the levels');
  // Marked, the panel moves on to the next word (the setting's default); back on the word, its row names the new level.
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await settle(page, 800);
  await page.clickButton('Previous word', { within: '.hl-popup' });
  await settle(page, 800);
  assert.equal((await read()).name, 'Learning', 'the name follows the mark');
}

export async function translateShowsItsProgressInsideItsButton(ctx) {
  const page = await germanPhone(ctx);
  const before = await openWordAt(page, 12);
  await page.clickButton('Translate the sentence', { within: '.hl-popup' });
  await settle(page, 1200);
  const after = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    return { top: Math.round(popup.getBoundingClientRect().top), line: popup.querySelector('.word-panel-low-translation .hint')?.textContent ?? null };
  });
  // While it works (here the download, which never arrives), no line is added above the buttons.
  assert.equal(after.line, null, 'no line about the download');
  assert.equal(after.top, before.top, 'the panel did not grow');
}

/** Motion round 1 done wide (9 Dec, study B): the word just marked knocks once and keeps a fading copy of the fill. */
export async function aWordJustMarkedKnocksAndLeavesAFadingFillAsThePanelMovesOn(ctx) {
  const page = await germanPhone(ctx);
  const opened = await openWordAt(page, 12);
  await page.evaluate(() => {
    window.__pulsed = [];
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'attributes' && r.target.classList?.contains('hl-word-knock')) window.__pulsed.push(r.target.textContent);
        for (const added of r.addedNodes ?? []) if (added.classList?.contains('hl-word-trail')) window.__pulsed.push('trail');
      }
    }).observe(window.__e2e.root(), { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
  });
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor((w) => window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent !== w, { message: 'moved on to the next word' }, opened.word);
  const pulsed = await page.evaluate(() => window.__pulsed);
  assert.ok(pulsed.includes(opened.word), `the marked word knocked: ${JSON.stringify(pulsed)}`);
  assert.ok(pulsed.includes('trail'), `the fill left a fading copy on it: ${JSON.stringify(pulsed)}`);
  // Gone soon after, so copies never pile up in the book.
  await settle(page, 800);
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-word-trail').length), 0, 'the copy is gone');
}

export async function settingsDrawsGoingOnAndStaying(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openSettingsAt(page, 'study');
  const cells = await page.evaluate(() => [...document.querySelectorAll('.after-mark-thumb')].map((cell) => ({ label: cell.textContent.trim(), drawn: !!cell.querySelector('.after-mark-drawing .level-mark') })));
  assert.deepEqual(cells.map((c) => c.label), ['Go to the next word', 'Stay on the word']);
  assert.ok(cells.every((c) => c.drawn), 'each choice is drawn with a marked word');
  await page.evaluate(() => document.querySelectorAll('.after-mark-thumb input')[1].scrollIntoView({ block: 'center' }));
  const stay = await page.evaluate(() => window.__e2e.rect(document.querySelectorAll('.after-mark-thumb')[1]));
  await page.click(stay.x, stay.y);
  await settle(page);
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-word-mode-move-on')), 'off', 'Stay on the word switches moving on off');
}

/**
 * Full word panel focus group, round 2 (9 Dec): the page the low panel grows into names the level at the end of the
 * word's row, not on a line over the levels, and each tab is as tall as what it holds: Context up to the stop under
 * the word's line, a short Forms lower, a long Define up to the whole screen. The levels and Back to the book stay put.
 */
export async function eachTabOfTheFullPanelIsAsTallAsWhatItHolds(ctx) {
  const page = await germanPhone(ctx);
  await openWordAt(page, 12);
  const handle = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.hl-popup-handle')));
  await page.click(handle.x, handle.y);
  await settle(page, 1500);
  const read = () =>
    page.evaluate(() => {
      const p = window.__e2e.popup();
      const body = p.querySelector('.hl-popup-body');
      return {
        top: Math.round(p.getBoundingClientRect().top),
        cut: body.scrollHeight - body.clientHeight,
        // Empty room under what the tab holds.
        room: Math.round(body.getBoundingClientRect().bottom - Math.max(...[...body.querySelectorAll('.forms-view > *, .meanings-view > *')].map((el) => el.getBoundingClientRect().bottom), 0)),
        name: p.querySelector('.word-panel-head > .word-panel-low-level b')?.textContent ?? null,
        bandLine: [...p.querySelectorAll('.level-band-chosen')].some((el) => el.getClientRects().length > 0),
        levels: Math.round(p.querySelector('.level-band-row').getBoundingClientRect().top),
      };
    });
  const tab = async (name) => {
    await page.clickButton(name, { within: '.hl-popup .word-panel-tabs' });
    await settle(page, 1200);
    return read();
  };
  const context = await read();
  assert.equal(context.name, 'Unknown', `the word's row names the level: ${JSON.stringify(context)}`);
  assert.equal(context.bandLine, false, 'no line naming the level over the levels');
  const forms = await tab('Forms');
  // Forms holds its tense (lesen → lese, then ich lese beside wir lesen): the panel ends where the tense ends.
  assert.ok(forms.cut <= 1, `Forms shows whole: ${forms.cut} px cut`);
  assert.ok(forms.room < 48, `no empty band under Forms: ${forms.room} px`);
  const define = await tab('Define');
  assert.ok(define.top < context.top - 60, `Define, with four definitions, rises above Context: ${define.top} vs ${context.top}`);
  assert.ok(define.cut <= 1, `Define shows whole: ${define.cut} px cut`);
  assert.equal(new Set([context.levels, forms.levels, define.levels]).size, 1, 'the levels stay in one place');
  const back = await tab('Context');
  assert.equal(back.top, context.top, 'Context goes back to the stop under the word');
}

/**
 * The word's line in the low panel (Ane, 10 Dec, with "Tendrá"): the word, Listen and the definition share one line, and a
 * definition of two lines wraps under itself without moving Listen off the word. Open in Vocabulary ends the row of
 * buttons under the line, beside Translate the sentence and Fix (drawn as a marked word and a pencil), so the line keeps
 * its width for the definition.
 */
export async function theWordsLineSharesOneMiddle(ctx) {
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    const page = await germanPhone(ctx, size);
    // gerne: a definition of two lines; Schwester: one line.
    for (const index of [6, 12]) {
      await openWordAt(page, index);
      const line = await page.evaluate(() => {
        const p = window.__e2e.popup();
        // Where a text's first line sits: a mark of no size at its start lies on its baseline.
        const baseline = (el) => {
          const mark = document.createElement('span');
          mark.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
          el.prepend(mark);
          const y = mark.getBoundingClientRect().top;
          mark.remove();
          return y;
        };
        const middle = (el) => {
          const r = el.getBoundingClientRect();
          return r.top + r.height / 2;
        };
        const word = p.querySelector('.word-panel-low-word');
        const gloss = p.querySelector('.word-panel-low-gloss');
        const glossBox = gloss.getBoundingClientRect();
        return {
          word: word.textContent,
          lines: Math.round(glossBox.height / parseFloat(getComputedStyle(gloss).lineHeight)),
          beside: glossBox.top < word.getBoundingClientRect().bottom,
          listenOff: Math.abs(middle(p.querySelector('.word-panel-low-listen')) - middle(word)),
          baselineOff: Math.abs(baseline(gloss) - baseline(word)),
          openInLine: p.querySelector('.word-panel-low-line .word-panel-low-open') !== null,
          openInRow: p.querySelector('.word-panel-low-actions > .word-panel-low-open') !== null,
          fixDrawn: p.querySelector('.word-panel-low-fix svg') !== null && p.querySelector('.word-panel-low-fix').textContent.trim() === '',
        };
      });
      const at = `${line.word} at ${size.width} px`;
      assert.ok(line.listenOff <= 1, `${at}: Listen's middle is the word's (${line.listenOff.toFixed(1)} px off)`);
      if (line.beside) assert.ok(line.baselineOff <= 1, `${at}: the definition's first line stands on the word's baseline (${line.baselineOff.toFixed(1)} px off)`);
      assert.ok(!line.openInLine && line.openInRow, `${at}: Open in Vocabulary ends the row of buttons, not the word's line`);
      assert.ok(line.fixDrawn, `${at}: Fix is drawn, its name kept for screen readers`);
      if (index === 6) assert.ok(line.lines >= 2 || size.width > 380, `${at}: a long definition (${line.lines} lines)`);
      await page.key('Escape');
      await settle(page);
    }
    await page.close();
  }
}
