/**
 * The word panel check with 102 readers (8 Dec) and the focus group (9 Dec): the low word panel is as tall as its
 * definition, Listen sits beside the word and the level's name above the levels, a word just
 * marked pulses once as the panel moves on (Ane: "Move on, marked word pulses"), and Settings draws the choice of
 * moving on or staying (Ane: "a setting with a nice illustration").
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { epubBytes } from './edge-books.mjs';
import { RecordedDictionary } from './lib/recorded-dictionary.mjs';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const DICT = new URL('../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;
const GERMAN = new URL('../public/starters/de.epub', import.meta.url).pathname;
const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/**
 * Invented German words: with a definition that fits beside the word, with one that fills a line of its own under the
 * word, and with one of two such lines. A real word may be given a shorter definition of HiLight's own at any time
 * (gerne was, 25 Dec 2026, and the two tests that needed its long one failed on dev); an invented word never is.
 */
const SHORT = ['drulf', 'klompert'];
const LONG = ['blimper', 'flanzig'];
const LONGEST = 'zwolprig';
const DEFINITIONS = {
  ...Object.fromEntries(SHORT.map((word) => [word, 'gladly'])),
  ...Object.fromEntries(LONG.map((word) => [word, 'willingly, with great pleasure'])),
  [LONGEST]: 'gladly, willingly, readily, with great pleasure, without having to be asked twice',
};
/** Schwester is a real word: its article and plural stand beside it, and leave its short definition no room there. */
const INVENTED_SENTENCE = 'Ich lese blimper drulf und klompert flanzig drulf Schwester klompert zwolprig.';

/** The words of the book of invented words, answered as Wiktionary answers; the others from the recorded dictionary. */
function inventedOrRecorded() {
  const recorded = new RecordedDictionary(DICT).answerer();
  return (request) => {
    const url = new URL(request.url);
    const word = decodeURIComponent(url.pathname.split('/').pop());
    const definition = url.pathname.includes('/page/definition/') && request.method !== 'OPTIONS' ? DEFINITIONS[word] : undefined;
    if (definition === undefined) return recorded(request);
    return [200, JSON.stringify({ de: [{ partOfSpeech: 'Adverb', language: 'German', definitions: [{ definition, examples: [] }] }] })];
  };
}

/** A phone with the book of invented words. */
function phoneWithInventedWords(ctx, size) {
  const path = join(ctx.tempDir(), 'invented.epub');
  writeFileSync(path, epubBytes({ title: 'Erfundene Wörter', lang: 'de', sections: [{ body: `<p>${INVENTED_SENTENCE}</p>`.repeat(12) }] }));
  return germanPhone(ctx, size, path);
}

/** A 375 px phone with the German starter book (or another), its definitions from the recorded dictionary. */
async function germanPhone(ctx, size = { width: 375, height: 812 }, book = GERMAN) {
  const page = await ctx.newPage({ ...size, formTables: 'real' });
  page.answerOutside(inventedOrRecorded());
  await page.goto(ctx.appUrl);
  // Pictures for Ane are taken in dark mode (10 Dec).
  if (process.env.E2E_SHOTS) {
    await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book, { timeout: 60_000 });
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

/** Tap the first `word` on the page, and wait for its low word panel. */
async function openWord(page, word) {
  const index = await page.evaluate((w) => window.__e2e.words().findIndex((el) => el.textContent === w), word);
  assert.ok(index >= 0, `${word} is in the book`);
  return openWordAt(page, index);
}

export async function theLowWordPanelIsAsTallAsItsDefinition(ctx) {
  // Word panel focus group (9 Dec): no empty line under a short definition. Two words with a definition of one line share
  // one top edge; a longer definition, and Schwester's, which carries its article and plural from the first frame
  // (Ane, 10 Dec) and leaves the definition no room beside it, raise the panel by a line at most.
  const page = await phoneWithInventedWords(ctx);
  const tops = {};
  for (const word of [...SHORT, ...LONG, 'Schwester']) {
    tops[word] = (await openWord(page, word)).top;
    await page.key('Escape');
    await settle(page);
  }
  const [short, otherShort] = SHORT;
  assert.equal(tops[short], tops[otherShort], `one top edge for one-line definitions: ${JSON.stringify(tops)}`);
  // 60 px more since the ergonomics round (9 Dec): ‹ and Next word have a row of their own above Close.
  assert.ok(812 - tops[short] <= 290, `a one-line definition's panel is no taller than 290 px: ${812 - tops[short]}`);
  for (const word of [...LONG, 'Schwester']) {
    assert.ok(tops[short] - tops[word] > 0 && tops[short] - tops[word] <= 30, `${word}'s second line grows the panel by a line at most: ${JSON.stringify(tops)}`);
  }
}

export async function steppingWordToWordKeepsTheButtonsAndHoldsNoEmptyBand(ctx) {
  // Stepping with ›, the panel is as tall as each word's own content: no empty band is kept from a longer
  // definition (Ane, 10 Dec, a band above the level buttons after "fuera"). It stands on the screen's bottom, so
  // Next word stays under the finger.
  for (const size of [{ width: 375, height: 812 }, { width: 320, height: 568 }]) {
    const page = await phoneWithInventedWords(ctx, size);
    await openWord(page, LONG[0]);
    const read = () =>
      page.evaluate(() => {
        const p = window.__e2e.popup();
        const line = p.querySelector('.word-panel-low-line').getBoundingClientRect();
        const row = p.querySelector('.word-panel-low-row').getBoundingClientRect();
        const next = window.__e2e.rect(window.__e2e.button('Next word', '.hl-popup'));
        return { height: Math.round(p.getBoundingClientRect().height), band: Math.round(line.bottom - row.bottom), next: `${Math.round(next.x)},${Math.round(next.y)}` };
      });
    const seen = [await read()];
    for (let i = 0; i < 4; i++) {
      await page.clickButton('Next word', { within: '.hl-popup' });
      await settle(page, 700);
      seen.push(await read());
      if (process.env.E2E_SHOTS && i === 0 && size.width === 375) await page.screenshot(`${process.env.E2E_SHOTS}/stepped-after-a-longer-definition.png`);
    }
    // And back again with ‹, past the longer definition (Ane, 10 Dec: "going back or next").
    for (let i = 0; i < 5; i++) {
      await page.clickButton('Previous word', { within: '.hl-popup' });
      await settle(page, 700);
      seen.push(await read());
    }
    assert.ok(seen[1].height < seen[0].height, `the panel is lower for the shorter definition at ${size.width} px: ${JSON.stringify(seen)}`);
    assert.equal(new Set(seen.map((s) => s.next)).size, 1, `Next word stays put at ${size.width} px: ${JSON.stringify(seen)}`);
    assert.ok(seen.every((s) => s.band <= 2), `no empty band under the word's line at ${size.width} px: ${JSON.stringify(seen)}`);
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
        // By their names: Translate the sentence also holds its hidden "Translating…" label, to keep its width (PR 625).
        buttons: [...p.querySelectorAll('.word-panel-low-actions button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()),
        named: shown('.level-band-chosen'),
      };
    });
  const before = await read();
  assert.ok(before.listenBeside, 'Listen beside the word');
  // Open in Vocabulary ends the row since 10 Dec (Ane), out of the word's line.
  assert.deepEqual(before.buttons, ['Translate the sentence', 'Fix', 'Add to your lists', 'Open in Vocabulary']);
  assert.equal(before.named, false, 'no words name the chosen level');
}

export async function translateShowsItsProgressInsideItsButton(ctx) {
  const page = await germanPhone(ctx);
  await openWordAt(page, 12);
  // "die Schwester · plural Schwestern" can come after the definition, and takes a line.
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-plural'), { message: 'the noun’s plural' });
  await settle(page, 600);
  const before = await page.evaluate(() => ({ top: Math.round(window.__e2e.popup().getBoundingClientRect().top) }));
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
  await openSettingsAt(page, 'marking');
  const cells = await page.evaluate(() => [...document.querySelectorAll('.after-mark-thumb')].map((cell) => ({ label: cell.textContent.trim(), drawn: !!cell.querySelector('.after-mark-drawing .level-mark') })));
  assert.deepEqual(cells.map((c) => c.label), ['Go to the next word', 'Stay on the word']);
  assert.ok(cells.every((c) => c.drawn), 'each choice is drawn with a marked word');
  await page.evaluate(() => document.querySelectorAll('.after-mark-thumb input')[1].scrollIntoView({ block: 'center' }));
  const stay = await page.evaluate(() => window.__e2e.rect(document.querySelectorAll('.after-mark-thumb')[1]));
  await page.click(stay.x, stay.y);
  await settle(page);
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-word-mode-move-on')), 'off', 'Stay on the word switches moving on off');
}

/** The word panel names no level in words (Ane, 10 Dec): the level row shows it. */
export async function theWordPanelNamesNoLevel(ctx) {
  const page = await germanPhone(ctx);
  await openWordAt(page, 12);
  await settle(page, 1500);
  const shown = await page.evaluate(() => {
    const p = window.__e2e.popup();
    return {
      // LevelNamesFit lays the names out unseen, to measure them: only a name the reader can see counts.
      name: [...p.querySelectorAll('[class*="level-name"]')].find((el) => el.checkVisibility({ visibilityProperty: true }))?.textContent ?? null,
      bandLine: [...p.querySelectorAll('.level-band-chosen')].some((el) => el.getClientRects().length > 0),
    };
  });
  assert.deepEqual(shown, { name: null, bandLine: false }, 'no level named on the panel');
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
    const page = await phoneWithInventedWords(ctx, size);
    for (const word of [LONG[0], 'Schwester']) {
      await openWord(page, word);
      const m = await page.evaluate(() => {
        const p = window.__e2e.popup();
        const box = (s) => p.querySelector(s).getBoundingClientRect();
        const panel = p.getBoundingClientRect();
        const line = box('.word-panel-low-line');
        const buttons = [...p.querySelectorAll('.word-panel-low-actions button')].map((b) => ({ name: b.getAttribute('aria-label'), ...b.getBoundingClientRect().toJSON() }));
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
      const where = `${size.width} px, ${word}`;
      assert.deepEqual(m.edges, [16, 16, 16, 16, 16], `${where}: every row starts 16 px in`);
      assert.deepEqual(m.ends, [16, 16, 16, 16, 16], `${where}: every row ends 16 px in`);
      assert.equal(m.top, 16, `${where}: 16 px above the word's line`);
      assert.deepEqual(m.rows, [8, 8, 8, 8, 16], `${where}: 8 px between rows, 16 above Close`);
      assert.deepEqual(m.order, ['Translate the sentence', 'Fix', 'Add to your lists', 'Open in Vocabulary'], where);
      assert.equal(m.smallTogether, 8, `${where}: Lists and Open in Vocabulary side by side, 8 px apart`);
      assert.ok(m.between.every((gap, i) => gap === 8 || (i === 0 && m.order.length === 4 && gap > 8)), `${where}: 8 px between buttons (${m.between})`);
      // Closed before the next word: a definition under its word makes the panel taller, over the next word on a small phone.
      await page.clickButton('Close', { within: '.hl-popup' });
      await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
    }
  }
}

export async function theWordsLineSharesOneMiddle(ctx) {
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    const page = await phoneWithInventedWords(ctx, size);
    for (const word of [LONGEST, 'Schwester']) {
      await openWord(page, word);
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
          openInRow: p.querySelector('.word-panel-low-actions .word-panel-low-open') !== null,
          fixDrawn: p.querySelector('.word-panel-low-fix svg') !== null && p.querySelector('.word-panel-low-fix').textContent.trim() === '',
        };
      });
      const at = `${line.word} at ${size.width} px`;
      assert.ok(line.listenOff <= 1, `${at}: Listen's middle is the word's (${line.listenOff.toFixed(1)} px off)`);
      if (line.beside) assert.ok(line.baselineOff <= 1, `${at}: the definition's first line stands on the word's baseline (${line.baselineOff.toFixed(1)} px off)`);
      assert.ok(!line.openInLine && line.openInRow, `${at}: Open in Vocabulary ends the row of buttons, not the word's line`);
      assert.ok(line.fixDrawn, `${at}: Fix is drawn, its name kept for screen readers`);
      if (word === LONGEST) assert.ok(line.lines >= 2, `${at}: a long definition (${line.lines} lines)`);
      await page.key('Escape');
      await settle(page);
    }
    await page.close();
  }
}
