/**
 * Phrase selection (src/phrases/, gestures.ts): a finger sliding along a line
 * from a word, or a mouse dragging, selects words and opens the phrase's
 * sheet; a finger moving across the lines still scrolls; a tap still changes
 * a word and a long press still defines it. Phone size with touch unless a
 * test says desktop.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

const DESKTOP = { width: 1280, height: 800, mobile: false };
/** A folder to write screenshots into, when set. */
const SHOTS = process.env.PHRASE_SHOTS ?? '';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

async function openBook(ctx, path, size = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path);
  return page;
}

/** The centres of `count` neighbouring words of one block, from the nth word on screen that starts such a run; with their texts. */
async function wordsInARow(page, count, { from = 'Marta' } = {}) {
  return page.evaluate(
    (n, start) => {
      const h = window.__e2e;
      const words = h.words();
      const first = words.findIndex((s) => h.inView(s) && (start === '' || s.textContent === start));
      const run = words.slice(first, first + n);
      return run.map((s) => ({ ...h.rect(s), text: s.textContent, level: s.dataset.level }));
    },
    count,
    from,
  );
}

/** Points every `step` px from a to b. */
function path(a, b, step = 8) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
}

/** A finger put down at the first point, moved through the others a frame apart, lifted at the last. */
async function fingerDrag(page, points, frameMs = 16) {
  await page.touch('touchStart', [points[0]]);
  for (const p of points.slice(1)) {
    await sleep(frameMs);
    await page.touch('touchMove', [p]);
  }
  await sleep(frameMs);
  await page.touch('touchEnd', []);
  await sleep(80);
}

async function mouseDrag(page, points, { shift = false } = {}) {
  const modifiers = shift ? 8 : 0;
  await page.mouse('mouseMoved', points[0].x, points[0].y, { modifiers });
  await page.mouse('mousePressed', points[0].x, points[0].y, { button: 'left', buttons: 1, clickCount: 1, modifiers });
  for (const p of points.slice(1)) {
    await sleep(16);
    await page.mouse('mouseMoved', p.x, p.y, { button: 'left', buttons: 1, modifiers });
  }
  const last = points.at(-1);
  await page.mouse('mouseReleased', last.x, last.y, { button: 'left', buttons: 0, clickCount: 1, modifiers });
  await sleep(80);
}

/** The panel's name and its word lines (its Words tab), once it shows a phrase. */
async function phraseSheet(page, message = 'the phrase sheet') {
  // A phone's phrase sheet opens low (Ane, 4 Dec): the word lines are in the whole panel.
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message });
  await page.wholeSheet();
  return page.waitFor(
    () => {
      const popup = window.__e2e.popup();
      const label = window.__e2e.labelOf(popup) ?? '';
      if (!label.startsWith('Phrase: ')) return null;
      // The word lines are in the Words tab (story R12).
      if (!popup.querySelector('.phrase-word')) {
        popup.querySelectorAll('.word-panel-tabs button')[1]?.click();
        return null;
      }
      const r = popup.getBoundingClientRect();
      return {
        label,
        lines: [...popup.querySelectorAll('.phrase-word')].map((b) => b.querySelector('.level-mark')?.textContent ?? ''),
        tinted: [...window.__e2e.root().querySelectorAll('.hl-word.hl-phrase')].map((s) => s.textContent),
        inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
      };
    },
    { message },
  );
}

const scrollTop = (page) => page.evaluate(() => window.__e2e.scroller().scrollTop);

export async function phoneDragAlongALineSelectsThreeWords(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  const [a, , c] = await wordsInARow(page, 3);
  assert.equal(Math.round(a.y), Math.round(c.y), 'the three words are on one line');
  const top = await scrollTop(page);
  await fingerDrag(page, path(a, c));
  const sheet = await phraseSheet(page);
  assert.equal(sheet.label, 'Phrase: Marta vivía en');
  assert.deepEqual(sheet.lines, ['Marta', 'vivía', 'en']);
  assert.deepEqual(sheet.tinted, ['Marta', 'vivía', 'en']);
  assert.ok(sheet.inside, 'the sheet is on screen');
  const after = await wordsInARow(page, 3);
  assert.deepEqual(after.map((w) => w.level), [a.level, a.level, a.level], 'no word changed its level');
  assert.ok(Math.abs((await scrollTop(page)) - top) < 2, 'the page did not scroll');
  // A tap on the page outside the sheet closes it and takes the tint away.
  await page.tapOutsidePopup();
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-phrase').length), 0, 'no tint left');
}

/**
 * The owner's phone (Safari) scrolled the page when a finger selecting along a line went down to the next one.
 * The finger here slides along the end of a line, then down and back onto the next line: the selection follows it,
 * every touchmove of the drag is cancelled (what stops Safari's scrolling; Chrome's emulation would not scroll
 * anyway), the page stays, and one outline is drawn over both lines.
 */
export async function phoneSelectionGoesOnToTheNextLine(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  const run = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    // A word on screen that ends its line, with two words before it on that line and two after it in the same block.
    for (let i = 2; i + 2 < words.length; i++) {
      const [a, b, c, d, e] = words.slice(i - 2, i + 3);
      if (![a, b, c, d, e].every((w) => h.inView(w)) || a.parentElement.closest('p') !== e.parentElement.closest('p')) continue;
      const [ra, rc, rd, re] = [a, c, d, e].map(h.rect);
      if (Math.abs(ra.y - rc.y) < 2 && rd.y > rc.y + 5 && Math.abs(rd.y - re.y) < 2) return [a, b, c, d, e].map((w) => ({ ...h.rect(w), text: w.textContent }));
    }
    return null;
  });
  assert.ok(run, 'a line break inside a paragraph on screen');
  await page.evaluate(() => {
    const top = window.__e2e.scroller().scrollTop;
    window.__moves = { all: 0, cancelled: 0, scrolled: 0 };
    addEventListener('touchmove', (e) => {
      window.__moves.all++;
      if (e.defaultPrevented) window.__moves.cancelled++;
      window.__moves.scrolled = Math.max(window.__moves.scrolled, Math.abs(window.__e2e.scroller().scrollTop - top));
    });
  });
  const top = await scrollTop(page);
  // Along the line to its last word, then down-left onto the second word of the next line.
  const [a, , c, , e] = run;
  const points = [...path(a, c), ...path(c, { x: e.x, y: e.y }).slice(1)];
  await fingerDrag(page, points);
  const sheet = await phraseSheet(page);
  const expected = run.map((w) => w.text);
  assert.deepEqual(sheet.tinted, expected, 'the selection followed the finger onto the next line');
  assert.ok(sheet.label.startsWith(`Phrase: ${expected[0]}`) && sheet.label.endsWith(expected.at(-1)), sheet.label);
  const moves = await page.evaluate(() => window.__moves);
  // The drag never scrolls the page. (Once the panel opens it may move the text once, by the least, to keep the
  // phrase clear of it: design rule 1.)
  assert.ok(moves.scrolled < 2, `the page did not scroll during the drag (${moves.scrolled} px)`);
  void top;
  // The first moves, under 10 px, come before the drag is known to be one.
  assert.ok(moves.cancelled >= moves.all - 3 && moves.cancelled > 10, `the drag's touchmoves were cancelled: ${JSON.stringify(moves)}`);
  const outline = await page.evaluate(() => {
    const svg = window.__e2e.root().querySelector('.hl-phrase-outline svg');
    // The words where they are now: the panel may have moved the text once.
    const words = [...window.__e2e.root().querySelectorAll('.hl-word.hl-phrase')].map(window.__e2e.rect);
    return svg ? { paths: svg.querySelectorAll('path').length, ...window.__e2e.rect(svg), first: words[0], last: words.at(-1) } : null;
  });
  assert.ok(outline && outline.paths >= 1, 'an outline is drawn');
  assert.ok(outline.top <= outline.first.top && outline.bottom >= outline.last.bottom, `the outline covers both lines: ${JSON.stringify(outline)}`);
  if (SHOTS) await page.screenshot(`${SHOTS}/selection-two-lines-phone.png`);
  await page.tapOutsidePopup();
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('.hl-phrase-outline')), null, 'the outline goes with the sheet');
}

export async function phoneScrollTapAndHoldStillWork(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  const [word] = await wordsInARow(page, 1, { from: 'casa' });
  const top = await scrollTop(page);
  // A finger on a word moving up the screen scrolls the page down.
  await fingerDrag(page, path(word, { x: word.x + 6, y: word.y - 300 }, 15));
  await page.waitFor((t) => window.__e2e.scroller().scrollTop > t + 100, { message: 'the page scrolled by the finger' }, top);
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no sheet after a scroll');
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-phrase').length), 0, 'no tint after a scroll');
  // A tap while the page still glides after the flick only stops it (fix story S14): the glide is let end first.
  await page.waitFor(async () => {
    const at = window.__e2e.scroller().scrollTop;
    await new Promise((r) => setTimeout(r, 200));
    return window.__e2e.scroller().scrollTop === at;
  }, { message: 'the page stopped gliding' });
  // A tap still moves a word along.
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: 'casa moved to learning by a tap' }, rect.word);
  // A press held still still defines.
  const held = await page.wordRect('casa', 0);
  await page.longPress(held.x, held.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the definition of casa' });
}

export async function phoneRightToLeftSelectsInReadingOrder(ctx) {
  const page = await openBook(ctx, ctx.books.arabic);
  const run = await wordsInARow(page, 3, { from: '' });
  assert.ok(run[0].x > run[2].x, 'Arabic runs right to left');
  await fingerDrag(page, path(run[0], run[2]));
  const sheet = await phraseSheet(page);
  assert.deepEqual(sheet.lines, run.map((w) => w.text), 'the lines in reading order');
  assert.ok(sheet.label.startsWith(`Phrase: ${run[0].text}`), sheet.label);
}

/**
 * Some Linux machines (the cloud test machines) fall back for kanji to a font with no vertical metrics: in vertical
 * text every kanji then has no height and they all overlap, so no finger can find one. A phone or a Mac has a proper
 * Japanese font. When the words have no height, the test gives the book an installed font that has them.
 */
async function usableVerticalFont(page) {
  const flat = await page.evaluate(() => window.__e2e.words().some((s) => window.__e2e.inView(s, true) && s.getBoundingClientRect().height === 0));
  if (!flat) return;
  await page.evaluate(() => {
    window.__e2e.content().style.fontFamily = "'IPAGothic', 'IPAexGothic', 'Noto Sans CJK JP', sans-serif";
  });
  await page.waitFor(() => !window.__e2e.words().some((s) => window.__e2e.inView(s, true) && s.getBoundingClientRect().height === 0), {
    message: 'kanji with a height in vertical text (no Japanese font with vertical metrics on this machine)',
  });
}

export async function phoneVerticalTextSelectsDownAColumn(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' }));
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.japanese);
  const vertical = await page.waitFor(() => getComputedStyle(window.__e2e.scroller()).writingMode, { message: 'the writing mode' });
  if (vertical !== 'vertical-rl') {
    // The setting's storage key is not the one guessed: the rest of this test needs vertical text.
    throw new Error(`vertical text not on (writing mode ${vertical})`);
  }
  await usableVerticalFont(page);
  const run = await wordsInARow(page, 3, { from: '' });
  assert.ok(run[2].y > run[0].y && Math.abs(run[2].x - run[0].x) < 4, 'three words down one column');
  await fingerDrag(page, path(run[0], run[2]));
  const sheet = await phraseSheet(page);
  assert.deepEqual(sheet.lines, run.map((w) => w.text));
  await page.tapOutsidePopup().catch(() => {});
  // Sideways from a word scrolls the columns.
  const left = await page.evaluate(() => window.__e2e.scroller().scrollLeft);
  const [w] = await wordsInARow(page, 1, { from: '' });
  await fingerDrag(page, path(w, { x: w.x + 250, y: w.y + 5 }, 15));
  await page.waitFor((l) => Math.abs(window.__e2e.scroller().scrollLeft - l) > 100, { message: 'the columns scrolled sideways' }, left);
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no sheet after a sideways scroll');
}

export async function desktopMouseDragClickHoldAndKeys(ctx) {
  const page = await openBook(ctx, ctx.books.spanish, DESKTOP);
  const [a, , c] = await wordsInARow(page, 3, { from: 'una' });
  await mouseDrag(page, path(a, c));
  const sheet = await phraseSheet(page);
  assert.equal(sheet.label, 'Phrase: una casa pequeña');
  assert.deepEqual(sheet.lines, ['una', 'casa', 'pequeña']);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the line for casa with its meaning' });
  assert.equal(await page.evaluate(() => window.getSelection()?.toString() ?? ''), '', 'the browser selected no text');
  // A click on the line opens the word; Back returns to the phrase.
  await page.clickButton('casa', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the definition of casa' });
  await page.clickButton('Back to the phrase', { within: '.hl-popup', partial: true });
  await phraseSheet(page, 'the sheet again after Back');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'Escape closed the sheet' });
  // Closed without a level, the phrase was not saved (Ane, 4 Dec): nothing to undo.

  // A click still moves a word along; a held press still defines.
  // The second "casa": the first is in the chapter's heading.
  const word = await page.wordRect('casa', 1);
  await page.click(word.x, word.y);
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: 'casa to learning by a click' }, word.word);
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'a held press defines casa' });

  // Shift with the forward arrow adds the next words; Shift+click goes to a word further on.
  await page.key('ArrowRight', { shift: true });
  await page.key('ArrowRight', { shift: true });
  assert.equal((await phraseSheet(page, 'the sheet from Shift+arrow')).label, 'Phrase: casa pequeña junto');
  const far = (await wordsInARow(page, 4, { from: 'pequeña' }))[3];
  await page.mouse('mouseMoved', far.x, far.y);
  await page.mouse('mousePressed', far.x, far.y, { button: 'left', buttons: 1, clickCount: 1, modifiers: 8 });
  await page.mouse('mouseReleased', far.x, far.y, { button: 'left', buttons: 0, clickCount: 1, modifiers: 8 });
  await sleep(80);
  const extended = await phraseSheet(page, 'the sheet after Shift+click');
  assert.equal(extended.label, 'Phrase: casa pequeña junto al río');
}

/**
 * In iOS Safari (a shorter visible height than 812 px) the scrolling part of the phrase sheet ended in the middle of
 * "Download and translate". With no browser translator, the whole sentence's sheet asks before the one-time download;
 * at its default height the question, its button and "No thanks" are whole above the level row.
 */
export async function phoneDownloadQuestionIsWholeInTheSheet(ctx) {
  for (const height of [812, 640, 560]) {
    const page = await ctx.newPage({ width: 375, height });
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `Object.defineProperty(globalThis, 'Translator', { value: undefined, configurable: true });`,
    });
    await page.goto(ctx.appUrl);
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
    await page.openBook(ctx.books.spanish);
    const rect = await page.wordRect('casa', 0, { scroll: true });
    await page.longPress(rect.x, rect.y);
    await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the definition of casa' });
    // S opens the whole sentence as a phrase (the panel's own "Translate the sentence" translates in place).
    await page.key('s');
    // The sentence's sheet opens low on a phone (Ane, 4 Dec): the question is in the whole panel.
    await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the sentence sheet' });
    await page.wholeSheet();
    await page.waitFor(() => document.querySelector('.hl-popup .phrase-translation .question-main'), { message: 'the download question' });
    await page.settled({ atLeast: 400 });
    const seen = await page.evaluate(() => {
      const popup = window.__e2e.popup();
      // Shown from the top of the popup to the top of its controls: the question leads the sheet, outside the part that scrolls.
      const body = { top: popup.getBoundingClientRect().top, bottom: popup.querySelector('.hl-popup-controls').getBoundingClientRect().top };
      const box = (el) => el.getBoundingClientRect();
      const download = window.__e2e.button('Download and translate', popup);
      const noThanks = window.__e2e.button('No thanks', popup);
      const question = popup.querySelector('.question-main');
      return { body: { top: body.top, bottom: body.bottom }, parts: [question, download, noThanks].map((el) => ({ top: box(el).top, bottom: box(el).bottom })) };
    });
    for (const part of seen.parts) {
      assert.ok(part.top >= seen.body.top - 0.5 && part.bottom <= seen.body.bottom + 0.5, `at ${height} px the question and its buttons are whole in the sheet: ${JSON.stringify(seen)}`);
    }
    if (SHOTS) await page.screenshot(`${SHOTS}/download-question-${height}.png`);
    await page.close?.();
  }
}

/**
 * In iOS Safari the outline around a long sentence included the empty width after the last word of a short line.
 * A sentence of several lines (large text): beside each line, the outline reaches no further than that line's
 * last printed character (plus the outline's own 3 px and its line width).
 */
export async function phoneOutlineFollowsEachLineOfALongSentence(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-text-size', '30'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  const rect = await page.wordRect('ventana', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of ventana', { message: 'the definition of ventana' });
  // S opens the whole sentence as a phrase (the panel's own "Translate the sentence" translates in place).
  await page.key('s');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-phrase-outline svg path'), { message: 'the outline' });
  await page.settled({ atLeast: 300 });
  const seen = await page.evaluate(() => {
    const root = window.__e2e.root();
    const words = [...root.querySelectorAll('.hl-word.hl-phrase')];
    // Each line's printed characters (a comma after a line's last word included), by line: their right edge.
    const whole = document.createRange();
    whole.setStartBefore(words[0]);
    whole.setEndAfter(words.at(-1));
    const walker = document.createTreeWalker(whole.commonAncestorContainer, NodeFilter.SHOW_TEXT);
    const boxes = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!whole.intersectsNode(node)) continue;
      for (const run of node.data.matchAll(/\S+/gu)) {
        const range = document.createRange();
        range.setStart(node, run.index);
        range.setEnd(node, run.index + run[0].length);
        boxes.push(...range.getClientRects());
      }
    }
    const lines = new Map();
    for (const w of [{ getClientRects: () => boxes }]) {
      for (const r of w.getClientRects()) {
        const key = Math.round(r.top);
        lines.set(key, { top: r.top, bottom: r.bottom, right: Math.max(lines.get(key)?.right ?? 0, r.right) });
      }
    }
    // The outline's right edge beside the middle of each line, found by hit testing its painted stroke is not possible: read the path's points.
    const svg = root.querySelector('.hl-phrase-outline svg');
    const box = svg.getBoundingClientRect();
    const d = [...svg.querySelectorAll('path')].map((p) => p.getAttribute('d')).join(' ');
    const points = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: box.left + Number(m[1]), y: box.top + Number(m[2]) }));
    return { lines: [...lines.values()].sort((a, b) => a.top - b.top), points };
  });
  assert.ok(seen.lines.length >= 3, `the sentence runs over several lines (${seen.lines.length})`);
  // The path's vertical edges: beside each line, the rightmost edge that spans its middle is at most 6 px past its last word.
  const edges = seen.points.slice(1).map((p, i) => [seen.points[i], p]).filter(([a, b]) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 4);
  for (const line of seen.lines) {
    const mid = (line.top + line.bottom) / 2;
    const far = Math.max(...edges.filter(([a, b]) => Math.min(a.y, b.y) <= mid && Math.max(a.y, b.y) >= mid).map(([a]) => a.x));
    assert.ok(far <= line.right + 6, `beside the line at ${Math.round(line.top)}, the outline stays within its last word: ${far} > ${line.right}`);
  }
  if (SHOTS) await page.screenshot(`${SHOTS}/outline-long-sentence.png`);
}

/**
 * Motion round 4, study 2B: a finger dragged past a phrase's 12-word limit sees a firm line just after the twelfth
 * word, where the phrase stopped, while it stays past it; the line goes when the finger lifts.
 */
export async function phoneAPhraseAtItsLimitShowsAFirmLineWhereItStopped(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  const run = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    for (let i = 0; i + 14 < words.length; i++) {
      const block = words[i].closest('p');
      const run = words.slice(i, i + 14);
      if (run.every((w) => h.inView(w) && w.closest('p') === block)) return run.map((w) => ({ ...h.rect(w), text: w.textContent }));
    }
    return null;
  });
  assert.ok(run, 'fourteen words of one paragraph on screen');
  const points = run.flatMap((w, i) => (i === 0 ? [w] : path(run[i - 1], w).slice(1)));
  await page.touch('touchStart', [points[0]]);
  for (const p of points.slice(1)) {
    await sleep(16);
    await page.touch('touchMove', [p]);
  }
  await sleep(50);
  const stop = await page.evaluate(() => {
    const word = window.__e2e.root().querySelector('.hl-word.hl-phrase-stop');
    return word && { text: word.textContent, side: word.dataset.hlStop };
  });
  assert.deepEqual(stop, { text: run[11].text, side: 'right' }, 'a firm line after the twelfth word while the finger is past it');
  await page.touch('touchEnd', []);
  await phraseSheet(page);
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('.hl-phrase-stop')), null, 'the line goes when the finger lifts');
}
