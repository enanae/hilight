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
  // Word panel focus group (9 Dec): no empty line under a short definition. Stufe and mir fit on one line and share
  // one top edge; gerne's longer definition, and Schwester's, which carries its article and plural from the first
  // frame (Ane, 10 Dec) and leaves the definition no room beside it, raise the panel by a line at most.
  const page = await germanPhone(ctx);
  const tops = {};
  for (const index of [3, 12, 40, 6]) {
    const opened = await openWordAt(page, index);
    tops[opened.word] = opened.top;
    await page.key('Escape');
    await settle(page);
  }
  assert.equal(tops.Stufe, tops.mir, `one top edge for one-line definitions: ${JSON.stringify(tops)}`);
  // 60 px more since the ergonomics round (9 Dec): ‹ and Next word have a row of their own above Close.
  assert.ok(812 - tops.mir <= 290, `a one-line definition's panel is no taller than 290 px: ${812 - tops.mir}`);
  for (const word of ['gerne', 'Schwester']) {
    assert.ok(tops.mir - tops[word] > 0 && tops.mir - tops[word] <= 30, `${word}'s second line grows the panel by a line at most: ${JSON.stringify(tops)}`);
  }
}

export async function steppingWordToWordKeepsTheTopEdge(ctx) {
  // Focus group follow-up (9 Dec): the panel grows for gerne's longer definition and keeps that height for the words
  // after it, so the top edge never jumps while the reader steps with ›; it is as tall as its content when opened again.
  for (const size of [{ width: 375, height: 812 }, { width: 320, height: 568 }]) {
    const page = await germanPhone(ctx, size);
    const first = await openWordAt(page, 6);
    const tops = [first.top];
    // The word stays where it was too: the room kept from a longer definition goes under it (Ane, 10 Dec, "el chico").
    const wordTop = () => page.evaluate(() => Math.round(window.__e2e.popup().querySelector('.word-panel-low-word').getBoundingClientRect().top));
    const words = [await wordTop()];
    for (let i = 0; i < 4; i++) {
      await page.clickButton('Next word', { within: '.hl-popup' });
      await settle(page, 700);
      tops.push(await page.evaluate(() => Math.round(window.__e2e.popup().getBoundingClientRect().top)));
      words.push(await wordTop());
      if (process.env.E2E_SHOTS && i === 0 && size.width === 375) await page.screenshot(`${process.env.E2E_SHOTS}/stepped-after-a-longer-definition.png`);
    }
    assert.equal(new Set(tops).size, 1, `one top edge while stepping at ${size.width} px: ${JSON.stringify(tops)}`);
    assert.ok(Math.max(...words) - Math.min(...words) <= 2, `the word stays in its place while stepping at ${size.width} px: ${JSON.stringify(words)}`);
    await page.key('Escape');
    await settle(page);
    const again = await openWordAt(page, 3);
    assert.ok(again.top > first.top, `opened again on a short definition, the panel is lower (${first.top}, ${again.top})`);
  }
}

export async function listenIsBesideTheWordAndNoLineNamesTheLevel(ctx) {
  // Word panel focus group (9 Dec): Listen beside the word, as on the computer's card; Translate the sentence and Fix stay
  // visible. The chosen level is not named in words on the low panel: the level row shows it (Ane, 10 Dec, "redundant").
  const page = await germanPhone(ctx);
  await openWordAt(page, 12);
  const read = () =>
    page.evaluate(() => {
      const p = window.__e2e.popup();
      const box = (s) => p.querySelector(s)?.getBoundingClientRect() ?? null;
      const word = box('.word-panel-low-word');
      const listen = box('.word-panel-low-row > .word-panel-low-listen');
      const shown = (s) => [...p.querySelectorAll(s)].some((el) => el.getClientRects().length > 0);
      return {
        listenBeside: listen !== null && Math.abs(listen.top + listen.height / 2 - (word.top + word.height / 2)) < 12,
        // By their names: Translate the sentence also holds its hidden "Translating..." label, to keep its width (PR 625).
        buttons: [...p.querySelectorAll('.word-panel-low-actions > button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()),
        named: shown('.level-band-chosen'),
      };
    });
  const before = await read();
  assert.ok(before.listenBeside, 'Listen beside the word');
  // Open in Vocabulary ends the row since 10 Dec (Ane), out of the word's line.
  assert.deepEqual(before.buttons, ['Translate the sentence', 'Fix', 'Open in Vocabulary']);
  assert.equal(before.named, false, 'no words name the chosen level');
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
  // The strike is started from code only with motion on (word-mode.ts, knock); with reduced motion the mark alone shows it.
  await page.setReducedMotion(false);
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
  await page.wholeSheet();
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
        name: p.querySelector('.word-panel-head .level-band-chosen, .word-panel-head [class*="level-name"]')?.textContent ?? null,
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
  assert.equal(context.name, null, `the word's row names no level, the level row shows it (Ane, 10 Dec): ${JSON.stringify(context)}`);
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
export async function theLowPanelKeepsOneSpacingRule(ctx) {
  // Ane, 10 Dec ("like 6 different spacings going on on the low panel"): one rule, style guide part 4 "Spacing". The
  // edges 16 px (top, left, right), 8 px between buttons side by side and between rows, 16 px above Close (a group of
  // its own); Fix and Open in Vocabulary, the two small buttons, together at the row's end.
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    const page = await germanPhone(ctx, size);
    for (const index of [6, 12]) {
      await openWordAt(page, index);
      const m = await page.evaluate(() => {
        const p = window.__e2e.popup();
        const box = (s) => p.querySelector(s).getBoundingClientRect();
        const panel = p.getBoundingClientRect();
        const line = box('.word-panel-low-line');
        const buttons = [...p.querySelectorAll('.word-panel-low-actions > button')].map((b) => ({ name: b.getAttribute('aria-label'), ...b.getBoundingClientRect().toJSON() }));
        const band = box('.word-panel-band');
        const levels = box('.word-panel-levels');
        const moves = [...p.querySelectorAll('.panel-nav > button:not(.panel-nav-close)')].map((b) => b.getBoundingClientRect().toJSON());
        const close = box('.panel-nav-close');
        const r = (n) => Math.round(n);
        const lastRow = buttons.filter((b) => r(b.top) === r(buttons.at(-1).top));
        return {
          edges: [line, buttons[0], levels, moves[0], close].map((b) => r(b.left - panel.left)),
          ends: [line, buttons.at(-1), levels, moves.at(-1), close].map((b) => r(panel.right - b.right)),
          top: r(line.top - panel.top - p.clientTop),
          rows: [r(buttons[0].top - line.bottom), r(band.top - Math.max(...buttons.map((b) => b.bottom))), r(levels.top - band.top), r(moves[0].top - levels.bottom), r(close.top - moves[0].bottom)],
          between: [...lastRow.slice(1).map((b, i) => r(b.left - lastRow[i].right)), ...moves.slice(1).map((b, i) => r(b.left - moves[i].right))],
          order: buttons.map((b) => b.name),
          smallTogether: r(buttons.at(-1).left - buttons.at(-2).right),
        };
      });
      const where = `${size.width} px, word ${index}`;
      assert.deepEqual(m.edges, [16, 16, 16, 16, 16], `${where}: every row starts 16 px in`);
      assert.deepEqual(m.ends, [16, 16, 16, 16, 16], `${where}: every row ends 16 px in`);
      assert.equal(m.top, 16, `${where}: 16 px above the word's line`);
      assert.deepEqual(m.rows, [8, 8, 8, 8, 16], `${where}: 8 px between rows, 16 above Close`);
      assert.deepEqual(m.order, ['Translate the sentence', 'Fix', 'Open in Vocabulary'], where);
      assert.equal(m.smallTogether, 8, `${where}: Fix and Open in Vocabulary side by side, 8 px apart`);
      assert.ok(m.between.every((gap, i) => gap === 8 || (i === 0 && m.order.length === 3 && gap > 8)), `${where}: 8 px between buttons (${m.between})`);
      // Closed before the next word: a definition under its word makes the panel taller, over the next word on a small phone.
      await page.clickButton('Close', { within: '.hl-popup' });
      await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
    }
  }
}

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
