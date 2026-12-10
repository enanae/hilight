/**
 * The low word sheet on a phone (stories LP1 to LP7): it opens low with one line about the word, the levels and
 * ‹ Close › in the place they have in the whole panel; a tap on the line or a drag of the handle gives the whole
 * panel, and the size is kept from word to word; Recall and "Show the definition: When I tap" cover the definition in
 * the line; the state line after a mark grows the sheet upwards only; held in the left hand, ‹ moves to the right end.
 */
import assert from 'node:assert/strict';
import { closeSettings, openSettingsAt } from './lib/settings.mjs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);

/** The sheet as it stands: its box, whether it is low, its line, and the boxes of its levels, arrows and Close. */
const sheet = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    if (!popup) return null;
    const rect = (el) => (el ? window.__e2e.rect(el) : null);
    const r = popup.getBoundingClientRect();
    return {
      top: r.top,
      height: r.height,
      bottom: r.bottom,
      // The line that names the chosen level (Ane, 6 Dec, Row 3: it took the key's place): at the end of the button row
      // in a word's low sheet since the focus group of 9 Dec, under the level row elsewhere.
      key: (() => {
        const named = [...popup.querySelectorAll('.word-panel-low-level, .level-band-chosen')].find((el) => el.getClientRects().length > 0);
        return named ? named.getBoundingClientRect().height : 0;
      })(),
      low: popup.querySelector('.word-panel-low') !== null,
      line: (popup.querySelector('.word-panel-low-row') ?? popup.querySelector('.word-panel-low'))?.textContent ?? null,
      // Where a tap on the line lands: on the word (or the phrase), clear of Listen beside it, which is a button of its own.
      lineBox: rect(popup.querySelector('.word-panel-low-word') ?? popup.querySelector('.word-panel-low')),
      tabs: popup.querySelector('[role="tablist"]') !== null,
      show: rect(popup.querySelector('.word-panel-low-show')),
      // Where a finger takes the sheet: its handle, or the top of the low sheet, which has none (Ane, 10 Dec).
      handle: rect(popup.querySelector('.hl-popup-handle')) ?? { x: r.left + r.width / 2, y: r.top + 10, width: 0, height: 0 },
      // The row of level buttons: the line naming the chosen level moves around it (focus group, 9 Dec).
      levels: rect(popup.querySelector('.level-band-row')),
      back: rect(popup.querySelector('[aria-label="Previous word"]')),
      next: rect(popup.querySelector('[aria-label="Next word"]')),
      close: rect(popup.querySelector('.panel-nav-close')),
      toBook: rect(popup.querySelector('.panel-nav-to-book')),
      word: popup.querySelector('#popup-name, .word-panel-low-word, .hl-popup-word')?.textContent ?? null,
      state: popup.querySelector('.panel-message-line')?.textContent ?? null,
    };
  });

/** A finger down at (x, y), moved by `dy` in steps, and lifted. */
/**
 * A slow pull up from the low panel that passes the middle between it and the page, where the sheet settles at the page.
 * 260 px since the focus group of 9 Dec, when the low panel became as tall as its content (223 px for casa, 278 before).
 */
const PAST_THE_MIDDLE = 260;

async function drag(page, x, y, dy, steps = 16) {
  await page.touch('touchStart', [{ x, y }]);
  for (let i = 1; i <= steps; i++) {
    await page.touch('touchMove', [{ x, y: y + (dy * i) / steps }]);
    await wait(page, 16);
  }
  await wait(page, 150);
  await page.touch('touchEnd', []);
  await wait(page, 700);
}

export async function openCasa(ctx, { setup = null } = {}) {
  const page = await ctx.newPage();
  if (setup) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: setup });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await tapWord(page, 'casa', 0);
  return page;
}

async function tapWord(page, text, nth) {
  const word = await page.wordRect(text, nth, { scroll: true });
  await page.longPress(word.x, word.y);
  // The definition, or Show definition in its place.
  await page.waitFor(() => /house|Show definition/.test(window.__e2e.popup()?.textContent ?? ''), { message: `the sheet of "${text}"` });
  await wait(page, 400);
}

const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1, `${what}: ${a} and ${b} differ by more than 1 px`);
const samePlace = (a, b, what) => {
  near(a.x, b.x, `${what} across`);
  near(a.y, b.y, `${what} down`);
};

export async function theSheetOpensLowWithOneLineTheLevelsAndClose(ctx) {
  const page = await openCasa(ctx);
  const low = await sheet(page);
  assert.ok(low.low, 'the one line shows');
  assert.equal(low.tabs, false, 'no tabs in the low sheet');
  assert.match(low.line, /casa/);
  assert.match(low.line, /house/);
  assert.equal(low.key, 0, 'no line names the chosen level: the level row shows it (Ane, 10 Dec)');
  // 12 px more than before round A: the 40 px top row holds the message and Undo beside the handle (MA1).
  // 10 px more since the iPhone-native round: the level row sits in a filled track (2 px inset each side)
  // and phone text is one step larger (17 px body), plus the gap above the line naming the chosen level.
  // 30 px less since 7 Dec (Ane: the gaps around the line were too big): a 24 px top row, a 44 px line, 8 px to the levels.
  // 189 px, and since the word panel round (WP2) 47 px more for Listen, Translate the sentence and Fix.
  // Since the focus group of 9 Dec the panel is as tall as its content, and the line naming the level is at the end of
  // the button row instead of a row of its own under the levels.
  // 60 px more since the ergonomics round (9 Dec): ‹ and a wide Next word stand in a row of their own above Close.
  // 10 px less since the spacing scale (Ane, 10 Dec, style guide part 4): a 16 px top row, a 36 px line, 8 px between rows.
  assert.ok(Math.abs(low.height - 273) <= 6, `about 273 px high with three levels (${low.height}, key ${low.key})`);
  assert.equal(await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-say, .here-translate')), null, 'no ▶ and no Translate the sentence');
  assert.equal(await page.evaluate(() => window.__e2e.labelOf(window.__e2e.popup())), 'Definition of casa', 'the sheet is named by its word');
}

export async function theLevelsAndCloseSitWhereTheyDoInTheWholePanel(ctx) {
  // Word panel round (WP7): the low panel grows into the page; the levels stay put and Back to the book takes Close's place.
  const page = await openCasa(ctx);
  const low = await sheet(page);
  await page.click(low.lineBox.x, low.lineBox.y);
  await wait(page, 700);
  const full = await sheet(page);
  assert.equal(full.low, false, 'a tap on the line opens the page');
  assert.ok(full.tabs, 'with its tabs');
  assert.ok(full.height > low.height + 100, `taller (${low.height} → ${full.height})`);
  samePlace(low.levels, full.levels, 'the levels');
  assert.ok(full.toBook, 'Back to the book');
  assert.ok(Math.abs(full.toBook.y - low.close.y) <= 1, `Back to the book where Close was (${low.close.y} → ${full.toBook.y})`);
  // Since the ergonomics round (9 Dec) the page keeps ‹ and Next word above Back to the book, where the low panel has them.
  samePlace(low.back, full.back, '‹');
  samePlace(low.next, full.next, 'Next word');
}

export async function aDragUpGivesThePageAndDownGoesBackLowThenCloses(ctx) {
  // Word panel round (WP7): a drag up grows the low panel into the page; down goes low again, then closes.
  const page = await openCasa(ctx);
  const low = await sheet(page);
  await drag(page, low.handle.x, low.handle.y, -PAST_THE_MIDDLE);
  const full = await sheet(page);
  assert.equal(full.low, false, 'dragged up, the page');
  samePlace(low.levels, full.levels, 'the levels after the drag');
  await drag(page, full.handle.x, full.handle.y, full.height - low.height);
  const back = await sheet(page);
  assert.ok(back.low, 'dragged down from the page, low again');
  samePlace(low.levels, back.levels, 'the levels back low');
  await drag(page, back.handle.x, back.handle.y, back.height * 0.8);
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'dragged down from low, the sheet closes' });
}

export async function eachWordOpensLow(ctx) {
  // Ane, 4 Dec: Next takes the panel back low. Since the word panel round (WP9), Back to the book shrinks the page back
  // to the low panel on the same word, and the next word opens low from there.
  const page = await openCasa(ctx);
  const low = await sheet(page);
  await page.click(low.lineBox.x, low.lineBox.y);
  await wait(page, 700);
  const full = await sheet(page);
  assert.equal(full.low, false, 'a tap on the line opens the page');
  await page.click(full.toBook.x, full.toBook.y);
  await wait(page, 700);
  const back = await sheet(page);
  assert.ok(back.low, 'Back to the book: low again');
  assert.equal(back.line, low.line, 'on the same word');
  near(back.levels.y, low.levels.y, 'the levels are where they were');
  await page.click(low.next.x, low.next.y);
  await wait(page, 500);
  const next = await sheet(page);
  assert.ok(next.low, 'the next word opens low');
  near(next.levels.y, low.levels.y, 'the levels are where they were');
  await page.click(low.back.x, low.back.y);
  await wait(page, 500);
  assert.ok((await sheet(page)).low, 'the previous word opens low too');
  // Closed and a word tapped again: low.
  await page.click(low.close.x, low.close.y);
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  await tapWord(page, 'casa', 1);
  assert.ok((await sheet(page)).low, 'opened again, low');
}

export async function aLearningWordShowsShowDefinitionInTheLine(ctx) {
  // The test on Learning words is a setting, off unless turned on (Ane, 8 Dec).
  const page = await openCasa(ctx, { setup: `try { localStorage.setItem('hilight-test-learning-words', 'on'); } catch {}` });
  const first = await sheet(page);
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.click(first.close.x, first.close.y);
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  await tapWord(page, 'casa', 1);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-show'), { message: 'Show definition in the line' });
  const covered = await sheet(page);
  assert.doesNotMatch(covered.line, /house/, 'the definition is covered');
  await page.click(covered.show.x, covered.show.y);
  await wait(page, 300);
  const shown = await sheet(page);
  assert.match(shown.line, /house/, 'Show definition uncovers it in the line');
  assert.ok(shown.low, 'still low');
  near(shown.height, covered.height, 'the sheet does not grow');
}

export async function whenITapCoversEveryDefinition(ctx) {
  const page = await openCasa(ctx, { setup: `try { localStorage.setItem('hilight-word-sheet-definition', 'tap'); } catch {}` });
  const covered = await sheet(page);
  assert.ok(covered.show, 'Show definition in the line');
  assert.doesNotMatch(covered.line, /house/);
  await page.click(covered.show.x, covered.show.y);
  await wait(page, 300);
  const shown = await sheet(page);
  assert.match(shown.line, /house/);
  near(shown.height, covered.height, 'the sheet does not grow');
  assert.ok(shown.low, 'a tap on Show definition does not open the whole panel');
}

/** SP1: a mark keeps the panel's height and every row its place; no message comes after it (Ane, 9 Dec). */
export async function aMarkKeepsTheSheetsHeight(ctx) {
  const page = await openCasa(ctx);
  const before = await sheet(page);
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'Learning chosen' });
  await wait(page, 300);
  const after = await sheet(page);
  assert.equal(after.state, null, 'no message after the mark');
  samePlace(before.levels, after.levels, 'the levels');
  samePlace(before.close, after.close, 'Close');
  samePlace(before.next, after.next, '›');
  near(before.bottom, after.bottom, 'the bottom edge');
  near(before.top, after.top, 'the top edge');
}

export async function theLeftHandSwapsTheArrows(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openSettingsAt(page, 'study');
  await page.clickButton('Left hand', { within: '.modal' });
  await page.clickButton('After I tap Show definition', { within: '.modal' });
  const pressed = await page.evaluate(() => [...document.querySelectorAll('.modal [aria-pressed="true"]')].map((b) => b.textContent.trim()));
  assert.ok(pressed.includes('Left hand') && pressed.includes('After I tap Show definition'), `both choices picked (${pressed.join(', ')})`);
  await closeSettings(page);
  await tapWord(page, 'casa', 0);
  const s = await sheet(page);
  // Since the ergonomics round (9 Dec) Next word is in the middle for either hand; ‹ moves to the end away from the
  // left thumb, and Close is under them.
  const right = await page.evaluate(() => innerWidth);
  assert.ok(s.next.x < s.back.x && s.back.x > right / 2, `‹ at the right end, Next word left of it (${s.next.x}, ${s.back.x})`);
  assert.ok(s.close.y > s.next.y, `Close under Next word (${s.close.y}, ${s.next.y})`);
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-reading-hand')), 'left', 'kept');
}

export async function theDesktopCardIsUnchanged(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the card' });
  const s = await sheet(page);
  assert.equal(s.low, false, 'no low line on a desktop card');
  assert.ok(s.tabs, 'its tabs');
}

/** A quick flick up from the line or the handle settles at the whole panel, never stuck between (Ane, 4 Dec). */
export async function aQuickFlickUpSettlesAtTheWholePanel(ctx) {
  for (const from of ['lineBox', 'handle']) {
    // 'handle': the top of the low sheet, where a handle was until 10 Dec.
    const page = await openCasa(ctx);
    const low = await sheet(page);
    const start = low[from];
    await page.touch('touchStart', [{ x: start.x, y: start.y }]);
    for (let i = 1; i <= 4; i++) {
      await page.touch('touchMove', [{ x: start.x, y: start.y - 60 * i }]);
      await wait(page, 8);
    }
    await page.touch('touchEnd', []);
    await wait(page, 900);
    const after = await sheet(page);
    const dragged = await page.evaluate(() => window.__e2e.popup().classList.contains('hl-popup-dragged'));
    assert.equal(dragged, false, `from the ${from}: the drag has ended`);
    assert.ok(after.tabs, `from the ${from}: the whole panel`);
    const head = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.word-panel-head')));
    assert.ok(head.y - head.height / 2 >= after.top + 20, `from the ${from}: the heading is below the handle, not cut (${head.y}, ${after.top})`);
    samePlace(low.levels, after.levels, `from the ${from}: the levels`);
    await page.close();
  }
}

/** A phrase of `count` words from the `nth` "from", chosen with a finger drawn across it. */
async function selectPhrase(page, from, count, nth = 0) {
  const words = await page.evaluate(
    (f, n, k) => {
      const h = window.__e2e;
      const all = h.words();
      const at = all.indexOf(all.filter((s) => s.textContent === f)[k]);
      all[at].scrollIntoView({ block: 'center' });
      return all.slice(at, at + n).map((s) => h.rect(s));
    },
    from,
    count,
    nth,
  );
  const [a, b] = [words[0], words.at(-1)];
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
  await page.touch('touchStart', [{ x: a.x, y: a.y }]);
  for (let i = 1; i <= steps; i++) {
    await wait(page, 16);
    await page.touch('touchMove', [{ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }]);
  }
  await wait(page, 16);
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
  await wait(page, 500);
}

export async function aPhraseOpensLowToo(ctx) {
  // Ane, 4 Dec: the low panel, its pull up and its quick flick are for phrases as for words.
  const page = await openCasa(ctx);
  const word = await sheet(page);
  await page.click(word.close.x, word.close.y);
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  await selectPhrase(page, 'Marta', 3);
  const low = await sheet(page);
  assert.ok(low.low, 'the phrase opens low');
  assert.equal(low.tabs, false, 'no tabs');
  const label = await page.evaluate(() => window.__e2e.popupLabel());
  assert.ok(low.line.startsWith(label.slice('Phrase: '.length)), `the line starts with the phrase (${low.line})`);
  samePlace(word.levels, low.levels, 'the levels where a word has them');
  samePlace(word.close, low.close, 'Close where a word has it');
  await page.click(low.lineBox.x, low.lineBox.y);
  await wait(page, 700);
  const full = await sheet(page);
  assert.ok(full.tabs && !full.low, 'a tap on the line opens the whole phrase panel');
  samePlace(low.levels, full.levels, 'the levels in the whole panel');
  // A quick flick up from the line of another phrase: the whole panel, not stuck partway.
  await page.click(full.close.x, full.close.y);
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  await selectPhrase(page, 'Marta', 3, 1);
  const second = await sheet(page);
  assert.ok(second.low, 'a new phrase opens low again');
  const start = second.lineBox;
  await page.touch('touchStart', [{ x: start.x, y: start.y }]);
  for (let i = 1; i <= 4; i++) {
    await page.touch('touchMove', [{ x: start.x, y: start.y - 60 * i }]);
    await wait(page, 8);
  }
  await page.touch('touchEnd', []);
  await wait(page, 900);
  const flicked = await sheet(page);
  assert.ok(flicked.tabs, 'flicked up: the whole phrase panel');
  assert.equal(await page.evaluate(() => window.__e2e.popup().classList.contains('hl-popup-dragged')), false, 'the drag has ended');
}

export async function aPhraseMarkedLowStaysLow(ctx) {
  const page = await openCasa(ctx);
  const word = await sheet(page);
  await page.click(word.close.x, word.close.y);
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  await selectPhrase(page, 'Marta', 3);
  const before = await sheet(page);
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'Learning chosen' });
  await wait(page, 300);
  const after = await sheet(page);
  assert.ok(after.low, 'still low');
  assert.equal(after.state, null, 'no message after the mark');
  samePlace(before.levels, after.levels, 'the levels stay under the finger');
}

export async function aDragFromTheLineKeepsTheLineUntilTheLift(ctx) {
  // Safari on an iPhone sends the rest of a touch to the part it went down on, even once that part has left the page:
  // the line must stay until the finger lifts, or the lift is lost and the sheet stays stuck (Ane, 4 Dec).
  const page = await openCasa(ctx);
  const low = await sheet(page);
  await page.evaluate(() => (window.__e2e.popup().querySelector('.word-panel-low').__pressed = true));
  await page.touch('touchStart', [{ x: low.lineBox.x, y: low.lineBox.y }]);
  for (let i = 1; i <= 10; i++) {
    await page.touch('touchMove', [{ x: low.lineBox.x, y: low.lineBox.y - (PAST_THE_MIDDLE / 10) * i }]);
    await wait(page, 16);
  }
  const during = await page.evaluate(() => {
    const p = window.__e2e.popup();
    return { same: p.querySelector('.word-panel-low')?.__pressed === true, height: p.getBoundingClientRect().height };
  });
  assert.ok(during.same, 'the line the finger went down on is still there');
  assert.ok(during.height > low.height + 100, `the sheet follows the finger (${low.height} → ${during.height})`);
  await page.touch('touchEnd', []);
  await wait(page, 900);
  const after = await sheet(page);
  assert.ok(after.tabs && !after.low, 'let go: the whole panel');
  samePlace(low.levels, after.levels, 'the levels');
}

export async function theLineShowsTheArticleTheDictionaryGives(ctx) {
  // Word panel round (WP4): a noun's article comes from its Wiktionary headword line, kept on the device.
  const kept = JSON.stringify({ 'es\ncasa': [{ partOfSpeech: 'Noun', genders: ['f'], plural: 'casas', hanja: null }] });
  const page = await openCasa(ctx, { setup: `localStorage.setItem('hilight-head-facts-3', ${JSON.stringify(kept)});` });
  await page.waitFor(() => /la\s*casa/.test(window.__e2e.popup()?.querySelector('.word-panel-low')?.textContent ?? ''), { message: 'la casa in the line' });
  const line = await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low').textContent);
  assert.doesNotMatch(line, /casas/, 'a Spanish line shows no plural');
}

export async function aNounHasItsArticleFromTheFirstFrame(ctx) {
  // Ane, 10 Dec: "for nouns there's a lag before the article is added". The form tables on the device know a noun's
  // gender, so its article stands before it from the first frame the word is drawn, and the word never moves.
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => performance.getEntriesByType('resource').some((r) => r.name.includes('paradigms.es')), { message: 'the Spanish tables are fetched ahead', timeout: 15000 });
  await wait(page, 1500);
  await page.evaluate(() => {
    window.__frames = [];
    const look = () => {
      const word = window.__e2e.popup()?.querySelector('.word-panel-low-word');
      if (word) {
        const article = window.__e2e.popup().querySelector('.word-panel-low-article');
        window.__frames.push({ left: Math.round(word.getBoundingClientRect().left), article: article?.textContent ?? null });
      }
      if (window.__frames.length < 90) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await tapWord(page, 'casa', 0);
  await wait(page, 1200);
  const frames = await page.evaluate(() => window.__frames);
  assert.ok(frames.length > 10, `the line was drawn (${frames.length} frames)`);
  assert.deepEqual([...new Set(frames.map((f) => f.article))], ['la'], 'la before casa in every frame');
  assert.equal(new Set(frames.map((f) => f.left)).size, 1, `the word never moves (${[...new Set(frames.map((f) => f.left))].join(', ')})`);
}

export async function backFromThePageReadingOnClosesThePanelAndRingsTheWord(ctx) {
  // Word panel round (WP9): back low from the page, the panel stays until the reader reads on; then it closes and a
  // thin ring stays on the word until the next tap.
  const page = await openCasa(ctx);
  const low = await sheet(page);
  await drag(page, low.handle.x, low.handle.y, -PAST_THE_MIDDLE);
  const full = await sheet(page);
  assert.equal(full.low, false, 'dragged up, the page');
  await page.click(full.toBook.x, full.toBook.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low') != null, { message: 'Back to the book, low again' });
  await wait(page, 500);
  assert.equal(await page.evaluate(() => document.querySelector('.book-host')?.shadowRoot?.querySelector('.hl-word-ring') ?? null), null, 'no ring while the panel is open');
  await page.evaluate(() => window.__e2e.scroller().scrollBy(0, innerHeight));
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'reading on past the word closes the panel' });
  await page.waitFor(() => document.querySelector('.book-host')?.shadowRoot?.querySelector('.hl-word-ring') != null, { message: 'the word keeps a ring' });
  await page.evaluate(() => window.__e2e.scroller().scrollBy(0, -innerHeight));
  await wait(page, 300);
  const word = await page.wordRect('casa', 0);
  await page.click(word.x + 200, word.y + 200);
  await page.waitFor(() => document.querySelector('.book-host')?.shadowRoot?.querySelector('.hl-word-ring') == null, { message: 'the next tap takes the ring away' });
}

export async function theFullPanelHasTheTabsUsedWhileReading(ctx) {
  // Word panel tabs round (9 Dec): the full panel's tabs are what a reader uses while reading, Context, Define and
  // Forms; Context ends with Translate the sentence and Add a note, and nothing in it is cut off. Every sentence with the
  // word and its family are on the word's page in Vocabulary, which the head's Open in Vocabulary opens.
  const page = await openCasa(ctx);
  const low = await sheet(page);
  await drag(page, low.handle.x, low.handle.y, -PAST_THE_MIDDLE);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.here-sentence-actions') != null, { message: 'Context with its buttons' });
  const seen = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    const body = popup.querySelector('.hl-popup-body');
    return {
      tabs: [...popup.querySelectorAll('[role="tab"]')].map((t) => t.dataset.label),
      buttons: [...popup.querySelectorAll('.here-sentence-actions > button')].map((b) => b.textContent.trim()),
      sentences: popup.querySelector('.word-page-sentences') !== null,
      cut: body.scrollHeight - body.clientHeight,
    };
  });
  assert.deepEqual(seen.tabs, ['Context', 'Define', 'Forms']);
  assert.deepEqual(seen.buttons, ['Translate the sentence', 'Add a note']);
  assert.equal(seen.sentences, false, 'no list of every sentence in the panel');
  assert.ok(seen.cut <= 1, `Context shows whole: ${seen.cut} px cut`);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => [...document.querySelectorAll('[role="tab"]')].some((tab) => tab.textContent.trim() === 'Family'), { message: 'the word page in Vocabulary, with its family' });
}

export async function aWordsPartsSitOnOneRowBetweenTheLineAndTheButtons(ctx) {
  // Word parts round (WP1, combined check K1): the parts the family file gives, with their meanings, as plain text.
  const page = await ctx.newPage();
  page.answerWith('/hilight/families/es.json.gz', {
    format: 1,
    kind: 'roots',
    words: { casa: { g: 'little house', p: ['ca', 'sa'] }, ca: { g: 'little' }, sa: { g: 'house' } },
    families: {},
    roots: {},
    stems: {},
    affixes: {},
  });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await tapWord(page, 'casa', 0);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-parts') !== null, { message: 'the parts row' });
  const row = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    const box = (el) => el.getBoundingClientRect();
    const parts = popup.querySelector('.word-panel-low-parts');
    return {
      text: parts.textContent.replace(/\s+/g, ' ').trim(),
      buttons: parts.querySelectorAll('button').length,
      partsTop: box(parts).top,
      partsBottom: box(parts).bottom,
      lineBottom: box(popup.querySelector('.word-panel-low-row')).bottom,
      actionsTop: box(popup.querySelector('.word-panel-low-actions')).top,
      oneLine: parts.scrollWidth <= parts.clientWidth + 1 && box(parts).height < 30,
    };
  });
  assert.match(row.text, /ca\s*little\s*\+\s*sa\s*house/, 'each part with its meaning, joined by +');
  assert.equal(row.buttons, 0, 'plain text, not buttons');
  assert.ok(row.partsTop >= row.lineBottom - 1 && row.partsBottom <= row.actionsTop + 1, 'between the line and Listen, Translate the sentence and Fix');
  assert.ok(row.oneLine, 'on one line');
}

export async function theFamilyTabStartsWithTheWordsParts(ctx) {
  // Word parts round (WP3, combined check W1): the parts sit at the top of the Family tab as a pick-one row; choosing
  // one grows the family below from it, and the word itself is left out of that family.
  const page = await ctx.newPage();
  page.answerWith('/hilight/families/es.json.gz', {
    format: 1,
    kind: 'roots',
    words: {
      casa: { g: 'little house', p: ['ca', 'sa'] },
      ca: { g: 'little' },
      sa: { g: 'house' },
      casar: { g: 'to marry' },
      casita: { g: 'little house' },
      sal: { g: 'salt' },
      salero: { g: 'salt shaker' },
    },
    families: { casa: ['casar', 'casita'], sa: ['sal', 'salero', 'casa'] },
    roots: { casar: 'casa', casita: 'casa', sal: 'sa', salero: 'sa' },
    stems: {},
    affixes: {},
  });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await tapWord(page, 'casa', 0);
  const low = await sheet(page);
  await drag(page, low.handle.x, low.handle.y, -PAST_THE_MIDDLE);
  // The parts button at the end of Context opens the family, which starts on those parts (no Family tab since 9 Dec).
  await page.clickButton('The parts of casa', { within: '.hl-popup', partial: true, reveal: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.vb-parts') != null, { message: 'the parts above the tree' });
  const relatives = () => page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.vb-tree-relatives .vb-node-word')].map((n) => n.textContent));
  assert.deepEqual((await relatives()).sort(), ['casar', 'casita']);
  const sa = await page.evaluate(() => {
    const cell = [...window.__e2e.popup().querySelectorAll('.vb-parts > button')].find((b) => b.textContent.startsWith('sa'));
    cell.scrollIntoView({ block: 'center' });
    const box = cell.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });
  await page.click(sa.x, sa.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.vb-parts > button[aria-pressed="true"]')?.textContent.startsWith('sa'), { message: 'sa chosen' });
  assert.deepEqual((await relatives()).sort(), ['sal', 'salero'], 'the family of sa, without casa itself');
}

export async function contextPointsToTheWordsPartsOnFamily(ctx) {
  // Root cause 5 of the parts walkthrough (Ane, 9 Dec: the page keeps opening on Context): Context starts with one
  // button showing the parts, which opens the Family tab on them.
  const page = await ctx.newPage();
  page.answerWith('/hilight/families/es.json.gz', {
    format: 1,
    kind: 'roots',
    words: { casa: { g: 'little house', p: ['ca', 'sa'] }, ca: { g: 'little' }, sa: { g: 'house' }, casar: { g: 'to marry' } },
    families: { casa: ['casar'] },
    roots: { casar: 'casa' },
    stems: {},
    affixes: {},
  });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await tapWord(page, 'casa', 0);
  const low = await sheet(page);
  await drag(page, low.handle.x, low.handle.y, -PAST_THE_MIDDLE);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.family-pointer') != null, { message: 'the parts button on Context' });
  if (process.env.SHOT_DIR) await page.screenshot(`${process.env.SHOT_DIR}/family-pointer.png`);
  const pointer = await page.evaluate(() => {
    const button = window.__e2e.popup().querySelector('.family-pointer');
    const box = button.getBoundingClientRect();
    return { text: button.textContent, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });
  assert.equal(pointer.text, 'ca + sa');
  await page.click(pointer.x, pointer.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.vb-parts') != null, { message: 'the Family tab with the parts' });
}

export async function aRelativeOpenedFromTheWordPanelGoesBackToTheWord(ctx) {
  // Ane, 10 Dec: a word opened from the family of the word studied in the word panel goes back to that word, on its
  // Family tab, before it goes back to the book.
  const page = await ctx.newPage();
  page.answerWith('/hilight/families/es.json.gz', {
    format: 1,
    kind: 'roots',
    words: { casa: { g: 'little house', p: ['ca', 'sa'] }, ca: { g: 'little' }, sa: { g: 'house' }, casar: { g: 'to marry' } },
    families: { casa: ['casar'] },
    roots: { casar: 'casa' },
    stems: {},
    affixes: {},
  });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await tapWord(page, 'casa', 0);
  const low = await sheet(page);
  await drag(page, low.handle.x, low.handle.y, -PAST_THE_MIDDLE);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.family-pointer') != null, { message: 'the parts button on Context' });
  await page.evaluate(() => window.__e2e.popup().querySelector('.family-pointer').click());
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.vb-tree-relatives .vb-node') != null, { message: 'the family tree' });
  await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.vb-tree-relatives .vb-node')].find((n) => n.textContent.includes('casar')).click());
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.vb-tp-open') != null, { message: 'Open entry' });
  await page.evaluate(() => window.__e2e.popup().querySelector('.vb-tp-open').click());
  const shown = () =>
    page.evaluate(() => {
      const sheet = document.querySelector('.vocab-panel .vt-word');
      return sheet && { word: sheet.getAttribute('aria-label'), tab: sheet.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim(), back: sheet.querySelector('.vt-word-back')?.textContent.trim() };
    });
  await page.waitFor(() => document.querySelector('.vocab-panel .vt-word')?.getAttribute('aria-label') === 'casar', { message: "casar's page in Vocabulary" });
  assert.equal((await shown()).back, 'Back to casa', 'Back names the word studied');
  await page.evaluate(() => document.querySelector('.vocab-panel .vt-word-back').click());
  await page.waitFor(() => document.querySelector('.vocab-panel .vt-word')?.getAttribute('aria-label') === 'casa', { message: "casa's page" });
  assert.deepEqual(await shown(), { word: 'casa', tab: 'Family', back: 'Back to the book' }, 'back on casa, on its Family tab');
}

export async function theLinesEndOpensTheVocabularyWordPage(ctx) {
  // Word panel round (WP3): the line ends with a button named Open in Vocabulary. Since the word panel tabs round
  // (9 Dec) it opens the word's page in Vocabulary, as the laptop's card does; a tap on the line grows the full panel.
  const page = await openCasa(ctx);
  const open = await page.buttonCenter('Open in Vocabulary', { within: '.hl-popup' });
  assert.ok(open, 'Open in Vocabulary at the line\'s end');
  await page.click(open.x, open.y);
  await page.waitFor(() => window.__e2e.popup() === null && [...document.querySelectorAll('[role="tab"]')].some((tab) => tab.textContent.trim() === 'Family'), { message: 'the word page in Vocabulary' });
  // It goes back where the reader came from (Ane, 9 Dec): the book, not a list they never opened.
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#vocab-panel button')].some((b) => b.textContent.trim() === 'Back to list')), false, 'no Back to list');
  await page.clickButton('Back to the book', { within: '#vocab-panel' });
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Vocabulary closed, back in the book' });
}

export async function aLaptopCardOpensTheWordInVocabularyAndEscComesBack(ctx) {
  // Word panel round (WP12): the card's Open in Vocabulary opens the word's Vocabulary word page in the right-hand
  // column, the book staying still; Escape closes Vocabulary and the same word's card opens again.
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the card' });
  const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null && document.querySelector('.vt-word-sheet, .vocab-panel [aria-label="casa"], .vt-sheet') !== null, { message: 'the Vocabulary word page of casa' });
  await wait(page, 500);
  await page.screenshot('/tmp/wp12-laptop.png');
  assert.equal(await page.evaluate(() => window.__e2e.scroller().scrollTop), before, 'the book stays still');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popupLabel?.() === 'Definition of casa' || window.__e2e.popup()?.textContent.includes('house'), { message: 'back on casa, its card open' });
}

export async function thePagePullsOnUpToTheWholeScreenAndBackStepsDown(ctx) {
  // Ane, 8 Dec: "the word pane cannot be pulled up to fill the whole screen". The page stops first under the word's
  // line; a further pull takes it up to the whole room between the bars, and the back gesture or a pull down comes
  // back one stop at a time.
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await tapWord(page, 'casa', 4);
  const low = await sheet(page);
  await drag(page, low.handle.x, low.handle.y, -PAST_THE_MIDDLE);
  const under = await sheet(page);
  assert.equal(under.low, false, 'dragged up, the page');
  const word = await page.wordRect('casa', 4);
  assert.ok(word.y < under.top, `the page stops under the word's line (word ${word.y}, page top ${under.top})`);
  await drag(page, under.handle.x, under.handle.y, -400);
  const whole = await sheet(page);
  assert.ok(whole.height > under.height + 40, `pulled on, the page grows past the word (${under.height} -> ${whole.height})`);
  // The book's name keeps its bar (as Vocabulary's own page does on a phone); the page takes everything under it.
  assert.ok(whole.top <= 48, `the page takes the whole room below the book's name (top ${whole.top})`);
  assert.ok(await page.evaluate(() => window.__e2e.popup().classList.contains('hl-popup-sheet-full')), 'the whole page is marked as such');
  samePlace(under.levels, whole.levels, 'the levels stay put at the whole page');
  await page.evaluate(() => history.back());
  await wait(page, 700);
  const stepped = await sheet(page);
  assert.equal(stepped.low, false, 'one step back: still the page');
  assert.ok(Math.abs(stepped.height - under.height) < 2, `one step back: the stop under the word's line (${stepped.height} vs ${under.height})`);
  await page.evaluate(() => history.back());
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low') != null, { message: 'a second step back: low' });
  // A pull down from the whole page comes back to the stop under the word.
  const again = await sheet(page);
  await drag(page, again.handle.x, again.handle.y, -1200);
  const top = await sheet(page);
  assert.ok(top.height > under.height + 40, `a long pull from low goes on to the whole page (${top.height})`);
  await drag(page, top.handle.x, top.handle.y, (top.height - under.height) * 0.9);
  const down = await sheet(page);
  assert.ok(Math.abs(down.height - under.height) < 2 && !down.low, `pulled down from the whole page, the stop under the word (${down.height})`);
}

export async function aPhraseSaysHowOftenItIsInTheBookBeforeItIsSaved(ctx) {
  // Ane, 10 Dec: "see the count in the phrase panel while reading so i can decide whether it's worth saving it".
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await selectPhrase(page, 'La', 2);
  const label = await page.evaluate(() => window.__e2e.popupLabel());
  assert.equal(label, 'Phrase: La casa');
  // The book's icon and a number (Ane, 10 Dec: words beside Translate the sentence read as "translate it once"), named
  // in words for a screen reader.
  const counted = await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-times')?.getAttribute('aria-label') ?? null, { message: 'the count' });
  const shown = await page.evaluate(() => { const t = window.__e2e.popup().querySelector('.word-panel-low-times'); return { text: t.textContent, icon: t.querySelector('svg') !== null }; });
  const n = Number(/^(\d+) times in this book$/.exec(counted)?.[1]);
  assert.deepEqual(shown, { text: `×${n}`, icon: true }, 'the repeat sign and ×N (not a page number)');
  // Every "la casa" of the book, whatever its capitals, counts: more than the one chosen.
  const inBook = await page.evaluate(() => {
    const w = window.__e2e.words();
    return w.filter((s, i) => s.textContent.toLowerCase() === 'la' && w[i + 1]?.textContent.toLowerCase() === 'casa').length;
  });
  assert.ok(n >= 2 && n >= inBook, `${counted} (${inBook} in this chapter)`);
  assert.equal(await page.evaluate(() => window.__e2e.popup().querySelector('.level-band button[aria-pressed="true"]')), null, 'nothing saved');
}

// Ane, 10 Dec ("poniéndose", "poner"): a long word with its dictionary form left the definition a narrow column, three
// lines deep and cut, with the width under it empty. The definition goes beside the word only when it fits there on
// one line; otherwise it takes a line of its own at full width. The text is swapped in place: what is checked is
// the layout, at 390 and 320 px.
export async function aLongWordPutsItsDefinitionOnALineOfItsOwn(ctx) {
  const LONG = 'to put (cause to assume a specified state), to set (a table), to turn on (a device)';
  for (const width of [390, 320]) {
    const page = await ctx.newPage({ width, height: 844 });
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    await tapWord(page, 'casa', 0);
    const shape = async (word, base, gloss) => page.evaluate(([word, base, gloss]) => {
      const row = window.__e2e.popup().querySelector('.word-panel-low-row');
      row.querySelector('.word-panel-low-word').textContent = word;
      row.querySelectorAll('.word-panel-low-base, .word-panel-low-plural, .word-panel-low-article').forEach((e) => e.remove());
      if (base) {
        const b = document.createElement('span');
        b.className = 'word-panel-low-base book-lang';
        b.textContent = base;
        row.querySelector('.word-panel-low-listen').after(b);
      }
      const g = row.querySelector('.word-panel-low-gloss');
      g.textContent = gloss;
      const r = row.getBoundingClientRect(), d = g.getBoundingClientRect(), w = row.querySelector('.word-panel-low-word').getBoundingClientRect();
      return { rowLeft: r.left, rowWidth: r.width, left: d.left, width: d.width, top: d.top, wordBottom: w.bottom, cut: g.scrollHeight > g.clientHeight + 1 };
    }, [word, base, gloss]);
    const long = await shape('poniéndose', 'poner', LONG);
    near(long.left, long.rowLeft, `${width} px: the long word's definition starts at the row's edge`);
    near(long.width, long.rowWidth, `${width} px: and takes the whole row`);
    assert.ok(long.top >= long.wordBottom - 1, `${width} px: under the word`);
    assert.equal(long.cut, false, `${width} px: shown in full`);
    // A short phrase with a definition that would wrap beside it (Ane, 10 Dec, "Sin embargo"): under it too.
    const phrase = await shape('Sin embargo', '', 'however, notwithstanding, nevertheless, in spite of, nonetheless');
    near(phrase.left, phrase.rowLeft, `${width} px: a definition that does not fit on one line beside goes under`);
    near(phrase.width, phrase.rowWidth, `${width} px: at full width`);
    const short = await shape('casa', '', 'house');
    assert.ok(short.left > short.rowLeft + 40, `${width} px: a short word keeps its definition beside it`);
    await page.close();
  }
}

// Ane, 10 Dec ("i want to open directly on the phrase im looking at, and see all 44 instances of it"): the phrase
// panel's Open in Vocabulary opens the phrase's own page, its Context lists as many sentences as the panel counted,
// with no source label by the definition, and Back goes back to the book.
export async function aPhraseOpensItsOwnPageWithEveryPlaceItIsIn(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await selectPhrase(page, 'La', 2);
  const counted = await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-times')?.getAttribute('aria-label') ?? null, { message: 'the count' });
  const n = Number(/^(\d+) times in this book$/.exec(counted)?.[1]);
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-open'), { message: 'Open in Vocabulary' });
  await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-open').click());
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-sheet-phrase'), { message: "the phrase's own page" });
  const places = await page.waitFor(() => {
    const rows = document.querySelectorAll('#vocab-panel .vt-sheet-phrase .vt-phrase-place');
    return rows.length > 0 ? [...rows].map((r) => r.querySelector('.level-mark, mark, [class*="hl-level"]')?.textContent ?? r.textContent) : null;
  }, { message: 'the sentences' });
  assert.equal(places.length, n, `as many sentences as the panel counted (${counted})`);
  const head = await page.evaluate(() => document.querySelector('#vocab-panel .vt-sheet-phrase .vt-word-top').textContent);
  assert.doesNotMatch(head, /Dictionary|Translation/, 'no source label by the definition');
  const back = await page.evaluate(() => document.querySelector('#vocab-panel .vt-word-back').textContent.trim());
  assert.equal(back, 'Back to the book');
  await page.clickButton('Back to the book', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open') === null, { message: 'Vocabulary closed, the book again' });
}

// Ane, 10 Dec ("i want the open vocab button for phrases too!"): a phrase not saved yet has Open in Vocabulary in its
// low panel too; its page opens with every place it is in, and nothing is saved until a level is picked there.
export async function anUnsavedPhraseOpensItsPageWithoutBeingSaved(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await selectPhrase(page, 'La', 2);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-open'), { message: 'Open in Vocabulary before saving' });
  const savedCount = () => page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('hilight-phrases');
    open.onsuccess = () => {
      if (!open.result.objectStoreNames.contains('phrases')) return resolve(0);
      const all = open.result.transaction('phrases').objectStore('phrases').getAll();
      all.onsuccess = () => resolve(all.result.length);
    };
    open.onerror = () => resolve(0);
  }));
  await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-open').click());
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-sheet-phrase'), { message: "the phrase's page" });
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vt-phrase-place').length >= 2, { message: 'every place' });
  assert.equal(await page.evaluate(() => window.__e2e.button('Forget this phrase', document.querySelector('#vocab-panel')) !== null), false);
  await wait(page, 300);
  assert.equal(await savedCount(), 0, 'opening the page saves nothing');
  await page.clickButton('Learning', { within: '#vocab-panel .vt-word-levels', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-levels button[aria-pressed="true"]'), { message: 'a level picked' });
  await wait(page, 300);
  assert.equal(await savedCount(), 1, 'picking a level saves it');
}
