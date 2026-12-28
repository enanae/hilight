/**
 * Stepping through words (src/app/word-mode.ts, popup-keys.ts): one word in
 * focus with its definition open, started from a long press, a tap or Tab,
 * ended only by Escape, the close button or a tap outside a word.
 * Desktop size unless a test says phone.
 */
import assert from 'node:assert/strict';

const DESKTOP = { width: 1000, height: 700, mobile: false };

export const knownDefects = {};

async function openBook(ctx, path, size = DESKTOP, before = null) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  if (before) {
    await page.evaluate(before);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path);
  return page;
}

/** The word in focus: its index among the word spans, text, level, box, and the popup's label and step line. */
function focus(page) {
  return page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const index = words.findIndex((s) => s.classList.contains('hl-pressed'));
    const span = words[index];
    const popup = h.popup();
    return {
      index,
      text: span?.textContent ?? null,
      level: span?.dataset.level ?? null,
      name: span ? span.dataset.name !== undefined : false,
      rect: span ? h.rect(span) : null,
      open: popup !== null,
      label: window.__e2e.labelOf(popup) ?? null,
      step: popup?.querySelector('.word-panel-state')?.textContent ?? null,
    };
  });
}

/** Wait until the word in focus is another than `index` (and the popup is open); returns it. */
async function movedFrom(page, index, message) {
  await page.waitFor((i) => {
    const words = window.__e2e.words();
    const at = words.findIndex((s) => s.classList.contains('hl-pressed'));
    return at >= 0 && at !== i && window.__e2e.popup() !== null;
  }, { message }, index);
  return focus(page);
}

/** Long press a word (scrolled into the middle first) and wait for its definition. */
async function define(page, text, nth = 0) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `the word ${text}`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor((t) => window.__e2e.words().some((s) => s.classList.contains('hl-pressed') && s.textContent === t) && window.__e2e.popup() !== null, { message: `the definition of ${text}` }, text);
  return focus(page);
}

/** With "Go to the next word" on, Ignore in the mode leaves it on and moves to the next word; the I key does the same. */
export async function nameKeepsTheModeOnAndMovesOn(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  const marta = await define(page, 'Marta');
  await page.key('i');
  const after = await movedFrom(page, marta.index, 'I moved on from Marta');
  assert.ok(after.index > marta.index, `the next word after Marta (${after.text})`);
  assert.ok(after.open, 'the mode is still on');
  // As a name once the whole book has been read, before that as a word in every form.
  assert.equal(await page.evaluate(() => window.__e2e.words('Marta')[0].matches('[data-name], [data-skip]')), true, 'Marta is ignored now');

  // Tomás may lie under the card: the mode is ended first, then started again on him.
  await page.key('Escape');
  const tomas = await define(page, 'Tomás');
  // The name button is under "No definition found", else "It is a name" on the Fix tab.
  const direct = await page.buttonCenter('Ignore', { within: '.hl-popup' });
  if (!direct) await page.clickButton('Fix', { within: '.hl-popup' });
  const label = 'Ignore';
  // In a low window the card keeps clear of Tomás's sentence and its body scrolls: the button is scrolled to first.
  await page.evaluate((l) => [...window.__e2e.popup().querySelectorAll('button')].find((b) => b.textContent.includes(l))?.scrollIntoView({ block: 'nearest' }), label);
  await page.clickButton(label, { within: '.hl-popup', partial: !direct });
  const next = await movedFrom(page, tomas.index, 'the button moved on from Tomás');
  assert.ok(next.index > tomas.index && next.open, `the mode moved to ${next.text} and stays on`);
}

/** A digit marks and stays; Shift with a digit marks and moves; Space gives the last level again and moves. Started from the Review button. */
export async function digitsMarkAndStayShiftAndSpaceMove(ctx) {
  // "Go to the next word after marking" off: a digit marks and stays, as this test follows.
  const page = await openBook(ctx, ctx.books.spanish, { ...DESKTOP, moveOn: false });
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'Review opened a definition' });
  const first = await focus(page);
  const firstVisible = await page.evaluate(() => window.__e2e.words().indexOf(window.__e2e.firstVisible()));
  assert.equal(first.index, firstVisible, 'Review starts at the first word on screen (none is known yet)');

  await page.key('2');
  await page.waitFor((i) => window.__e2e.words()[i].dataset.level === '1', { message: '2 made the word learning' }, first.index);
  const stayed = await focus(page);
  assert.equal(stayed.index, first.index, 'a digit stays on the word');
  assert.ok(stayed.open);

  await page.key('3', { shift: true });
  await page.waitFor((i) => window.__e2e.words()[i].dataset.level === '2', { message: 'Shift+3 made the word known' }, first.index);
  const second = await movedFrom(page, first.index, 'Shift+3 moved on');
  assert.ok(second.index > first.index);

  await page.key(' ');
  await page.waitFor((i) => window.__e2e.words()[i].dataset.level === '2', { message: 'Space gave the last level (known)' }, second.index);
  const third = await movedFrom(page, second.index, 'Space moved on');
  assert.ok(third.index > second.index);

  // Another key leaves the mode on; Escape ends it.
  await page.key('k');
  assert.ok((await focus(page)).open, 'K does nothing while the mode is on');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'Escape ended the mode' });
}

/** Up / down and along the line in horizontal text. */
export async function arrowsInHorizontalText(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  const casa = await define(page, 'casa');
  await page.key('ArrowRight');
  const right = await movedFrom(page, casa.index, 'right arrow');
  assert.ok(right.index > casa.index, 'right goes forward');
  await page.key('ArrowLeft');
  const left = await movedFrom(page, right.index, 'left arrow');
  assert.equal(left.index, casa.index, 'left comes back');
  await page.key('ArrowDown');
  const down = await movedFrom(page, left.index, 'down arrow');
  assert.ok(down.rect.top > left.rect.bottom - 2, `down goes to a lower line (${left.rect.top} → ${down.rect.top})`);
  await page.key('ArrowUp');
  const up = await movedFrom(page, down.index, 'up arrow');
  assert.ok(Math.abs(up.rect.top - left.rect.top) < 4, 'up comes back to the first line');
}

/** In right-to-left text the left arrow goes forward. */
export async function arrowsInRightToLeftText(ctx) {
  const page = await openBook(ctx, ctx.books.arabic);
  const start = await page.evaluate(() => {
    const h = window.__e2e;
    return h.words().filter((s) => h.inView(s))[3].textContent;
  });
  const from = await define(page, start);
  await page.key('ArrowLeft');
  const left = await movedFrom(page, from.index, 'left arrow');
  assert.ok(left.index > from.index, 'left goes forward in right-to-left text');
  await page.key('ArrowRight');
  const right = await movedFrom(page, left.index, 'right arrow');
  assert.ok(right.index < left.index, 'right goes back');
  await page.key('ArrowDown');
  const down = await movedFrom(page, right.index, 'down arrow');
  assert.ok(down.rect.top > right.rect.bottom - 2, 'down goes to the next line');
  await page.key('ArrowUp');
  const up = await movedFrom(page, down.index, 'up arrow');
  assert.ok(up.rect.top < down.rect.top - 2, 'up goes back a line');
}

/**
 * In right-to-left text the panel's row is mirrored (readers finding 3): Next word sits on the left and points left,
 * the way the ← key, the swipes and "← Next chapter" go on, and pressing it moves to a word further along, on the left
 * on the same line. On a laptop and on a phone.
 */
export async function nextWordPointsTheWayRightToLeftTextRuns(ctx) {
  for (const size of [DESKTOP, {}]) {
    const page = await openBook(ctx, ctx.books.arabic, size);
    const start = await page.evaluate(() => {
      const h = window.__e2e;
      return h.words().filter((s) => h.inView(s))[1].textContent;
    });
    const from = await define(page, start);
    const buttons = await page.evaluate(() => {
      const popup = window.__e2e.popup();
      const box = (name) => {
        const b = popup.querySelector(`[aria-label="${name}"]`);
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, icon: b.querySelector('path')?.getAttribute('d') };
      };
      return { next: box('Next word'), previous: box('Previous word') };
    });
    assert.ok(buttons.next.x < buttons.previous.x, `Next word is left of Previous word (${buttons.next.x} < ${buttons.previous.x})`);
    // chevron-left is drawn from 14.5 to 8.5: it points left.
    assert.equal(buttons.next.icon, 'M14.5 6l-6 6 6 6', 'Next word points left');
    await page.click(buttons.next.x, buttons.next.y);
    const moved = await movedFrom(page, from.index, 'Next word');
    assert.ok(moved.index > from.index, 'Next word goes on along the text');
    if (Math.abs(moved.rect.top - from.rect.top) < 2) assert.ok(moved.rect.left < from.rect.left, 'on the same line, the next word is to the left');
    await page.close();
  }
}

/** In vertical text (story V2) ← and ↓ go forward through the words, down the column and on to the next column; → and ↑ go back. A and D go the way of ← and →. */
export async function arrowsInVerticalText(ctx) {
  const page = await openBook(ctx, ctx.books.japanese, DESKTOP, () => {
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' }));
  });
  const vertical = await page.waitFor(() => getComputedStyle(window.__e2e.scroller()).writingMode, { message: 'the writing mode' });
  assert.equal(vertical, 'vertical-rl');
  const start = await page.evaluate(() => {
    const h = window.__e2e;
    return h.words().filter((s) => h.inView(s))[2].textContent;
  });
  const from = await define(page, start);
  await page.key('ArrowDown');
  const down = await movedFrom(page, from.index, 'down arrow');
  assert.ok(down.index > from.index, 'down goes forward');
  await page.key('ArrowLeft');
  const left = await movedFrom(page, down.index, 'left arrow');
  assert.ok(left.index > down.index, 'left goes forward too');
  await page.key('ArrowUp');
  const up = await movedFrom(page, left.index, 'up arrow');
  assert.ok(up.index < left.index, 'up goes back');
  await page.key('ArrowRight');
  const right = await movedFrom(page, up.index, 'right arrow');
  assert.ok(right.index < up.index, 'right goes back too');
  await page.key('a');
  const a = await movedFrom(page, right.index, 'A');
  assert.ok(a.index > right.index, 'A goes forward, as left does');
  await page.key('d');
  const d = await movedFrom(page, a.index, 'D');
  assert.ok(d.index < a.index, 'D goes back, as right does');
}

/** At the end of a chapter the popup says so; one more press goes on into the next chapter. */
export async function nextPastAChaptersLastWordStopsAtItsEnd(ctx) {
  // Past a chapter's last word, Next word closes the panel and the chapter's end comes into view, in the same chapter
  // (PR 697, Ane 10 Dec); going on into the next chapter is the chapter end's own button.
  const page = await openBook(ctx, ctx.books.spanish);
  // The last word of chapter 1 (the first file) that the mode stops at.
  const last = await page.evaluate(() => {
    const words = window.__e2e.words();
    const stops = words.filter((s) => s.dataset.name === undefined && s.dataset.grammar === undefined && s.dataset.level !== '2');
    const span = stops.at(-1);
    return { text: span.textContent, nth: window.__e2e.words(span.textContent).indexOf(span) };
  });
  await define(page, last.text, last.nth);
  await page.key('n');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'N past the last word closed the panel' });
  await page.waitFor(() => window.__e2e.inView(window.__e2e.root().querySelector('.hl-chapter-end'), true), { message: "the chapter's end in view" });
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('#cap2')), null, 'still in chapter 1');
}

/** Shift with an arrow, and S for the sentence, open sprint A's phrase sheet. */
export async function shiftArrowAndSentenceKeyOpenThePhrase(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  // The second "casa": the first is in the chapter's heading.
  await define(page, 'casa', 1);
  await page.key('ArrowRight', { shift: true });
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: casa pequeña', { message: 'Shift+right made a phrase of two words' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'Escape closed the phrase' });
  // Closed without a level, the phrase was not saved (Ane, 4 Dec): nothing to undo.
  await define(page, 'casa', 1);
  await page.key('s');
  const label = await page.waitFor(() => {
    const l = window.__e2e.popupLabel() ?? '';
    return l.startsWith('Phrase: ') ? l : null;
  }, { message: 'S opened the sentence as a phrase' });
  // The whole sentence, with its full stop ("Whole sentence" keeps the punctuation for the translation).
  assert.equal(label, 'Phrase: Marta vivía en una casa pequeña junto al río.');
}

/** On a phone the sheet is the mode: Previous and Next in it, and the word in focus stays visible above it, 70 words in a row (past the sheet's top, so the page must scroll). */
export async function phoneSheetMovesAndKeepsTheWordAboveIt(ctx) {
  const page = await openBook(ctx, ctx.books.spanish, {});
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup()?.classList.contains('hl-popup-sheet'), { message: 'Review opened the sheet' });
  assert.ok(await page.buttonCenter('Previous', { within: '.hl-popup', partial: true }), 'a Previous button in the sheet');
  const hidden = [];
  let current = await focus(page);
  const startTop = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  // Enough steps to pass the sheet's top edge: the text starts higher since the running head replaced the toolbar,
  // and each word opens the low sheet (Ane, 4 Dec), whose top is lower.
  for (let i = 0; i < 120; i++) {
    if (i % 4 === 1) await page.clickButton('Learning', { within: '.level-band', partial: true });
    await page.clickButton('Next', { within: '.hl-popup-moves', partial: true, timeout: 3000 });
    const next = await movedFrom(page, current.index, `Next ${i + 1}`);
    // The sheet scrolls the word up above it; a smooth scroll takes a moment.
    const clear = await page
      .waitFor(() => {
        const h = window.__e2e;
        const span = h.root().querySelector('.hl-pressed');
        const sheet = h.popup()?.getBoundingClientRect();
        const box = h.scroller().getBoundingClientRect();
        const r = span?.getBoundingClientRect();
        return r && sheet && r.top >= box.top && r.bottom <= sheet.top ? true : null;
      }, { timeout: 2000, message: 'the word above the sheet' })
      .catch(() => false);
    if (!clear) hidden.push(`${next.text} (#${next.index})`);
    assert.ok(next.index > current.index, 'Next goes forward');
    current = next;
  }
  assert.deepEqual(hidden, [], 'the word in focus is visible above the sheet after every Next');
  assert.ok((await page.evaluate(() => window.__e2e.scroller().scrollTop)) > startTop, 'the page scrolled along');
  const levels = await page.evaluate(() => window.__e2e.words().filter((s) => s.dataset.level === '1').length);
  assert.ok(levels >= 7, `the Learning button marked words on the way (${levels})`);
  await page.clickButton('Previous', { within: '.hl-popup-moves', partial: true });
  const back = await movedFrom(page, current.index, 'Previous');
  assert.ok(back.index < current.index, 'Previous goes back');
}

/**
 * Story R9: stepping to a word below the screen keeps the definition open the whole time (it never closes and
 * reopens), answers at once, and brings the word's line to the middle of the page, with the text before and after it
 * (Ane, 27 Dec 2026: "so i can see the word in its context"). Until then the page moved by the least.
 */
export async function nextWordOffScreenKeepsTheDefinitionOpenAndShowsTheWordInItsText(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the first word open' });
  // Watch every frame: the definition must never be gone.
  await page.evaluate(() => {
    window.__closedFrames = 0;
    const watch = () => {
      if (window.__e2e.popup() === null) window.__closedFrames++;
      window.__watching = requestAnimationFrame(watch);
    };
    watch();
  });
  const scroller = () => document.querySelector('.epub-scroller');
  let scrolled = null;
  for (let i = 0; i < 400 && scrolled === null; i++) {
    const before = await focus(page);
    const top = await page.evaluate((s) => new Function(`return (${s})()`)().scrollTop, scroller.toString());
    const pressedAt = Date.now();
    await page.key('ArrowRight');
    const after = await movedFrom(page, before.index, `step ${i + 1}`);
    const waited = Date.now() - pressedAt;
    assert.ok(waited < 400, `step ${i + 1} answered in ${waited} ms`);
    const now = await page.evaluate((s) => new Function(`return (${s})()`)().scrollTop, scroller.toString());
    if (Math.abs(now - top) >= 1) scrolled = { after, by: now - top };
  }
  assert.ok(scrolled, 'a step reached a word below the screen');
  const view = await page.evaluate(() => window.__e2e.rect(document.querySelector('.epub-scroller')));
  const fromTheMiddle = Math.abs(scrolled.after.rect.y - (view.top + view.height / 2));
  assert.ok(fromTheMiddle < view.height * 0.1, `the word's line is in the middle of the page (${JSON.stringify(scrolled.after.rect)} in ${JSON.stringify(view)})`);
  const closed = await page.evaluate(() => {
    cancelAnimationFrame(window.__watching);
    return window.__closedFrames;
  });
  assert.equal(closed, 0, 'the definition never closed between words');
}

/**
 * Ane's case (3 Dec): Korean words are split anew when the word splitter finishes downloading, often while a
 * definition is open. The open word keeps its place: it stays marked, and Next steps on from it.
 */
export async function wordSplitAnewKeepsTheOpenWord(ctx) {
  // The words of the shown section are split anew when a correction changes (a name marked, say) or the language pack
  // refines its split. Since the pack covers the book while it loads (nothing is opened before the words are split),
  // the split anew comes from a name here: I marks the open word a name, which splits the page again, and moves on.
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname, { timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 60_000, message: 'the Korean language pack ready' });
  const start = await page.evaluate(() => {
    const h = window.__e2e;
    return h.words().filter((s) => h.inView(s) && s.closest('p'))[0].textContent;
  });
  const before = await define(page, start);
  // A word of the open word's own paragraph: a name marked splits again only the paragraphs that hold it (#846).
  await page.evaluate((text) => (window.__oldSpan = window.__e2e.words().find((s) => s.textContent === text)), start);
  await page.key('i');
  await page.waitFor(() => !window.__oldSpan.isConnected, { timeout: 30_000, message: 'the words split anew' });
  const after = await movedFrom(page, before.index, 'I moved on');
  assert.ok(after.open && after.index > before.index, `the next word is open and marked after the split (was ${before.text}, now ${after.text})`);
  const next = await page.buttonCenter('Next word');
  await page.click(next.x, next.y);
  const moved = await movedFrom(page, after.index, 'Next after the split');
  assert.ok(moved.index > after.index, 'Next steps forward');
}

/**
 * Next and Previous, forward and back, over a saved phrase and a Known word: by default once at the phrase, which opens
 * whole (Ane, 26 Dec 2026: "Stop once on the phrase"), and past the Known word; with M at every word, those inside the
 * phrase too (Ane, 18 Dec: "m means all words including known and unknown and levels and word by word inside phrases").
 */
export async function nextAndPreviousStopOnceOnAPhraseAndMStopsAtEveryWord(ctx) {
  const page = await ctx.newPage({ ...DESKTOP, moveOn: false });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  // "una" Known; "casa pequeña" (two unknown words) saved as a Learning phrase.
  await define(page, 'una');
  await page.key('3');
  await page.waitFor(() => window.__e2e.words('una')[0].dataset.level === '2', { message: 'una marked Known' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
  await define(page, 'casa', 1);
  await page.key('ArrowRight', { shift: true });
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: casa pequeña', { message: 'the phrase casa pequeña' });
  await page.key('2');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]'), { message: 'the phrase saved as Learning' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closed' });

  // The word open: its text, or the phrase's sheet if one opened.
  const at = () => page.evaluate(() => {
    const label = window.__e2e.popupLabel() ?? '';
    if (label.startsWith('Phrase: ')) return label;
    return window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.textContent ?? null;
  });
  const press = async (key, expected, message) => {
    const before = await at();
    await page.key(key);
    const now = await page.waitFor((b) => {
      const label = window.__e2e.popupLabel() ?? '';
      const here = label.startsWith('Phrase: ') ? label : window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.textContent ?? null;
      return here !== null && here !== b && here;
    }, { message }, before);
    assert.equal(now, expected, message);
  };
  const walk = async (key, words, how) => {
    for (const word of words) await press(key, word, `${key.toUpperCase()} to ${word} ${how}`);
  };

  const PHRASE = 'Phrase: casa pequeña';
  // By default: the Known word passed over, the phrase one stop.
  await define(page, 'vivía');
  await walk('n', ['en', PHRASE, 'junto'], 'by default');
  await walk('p', [PHRASE, 'en'], 'back by default');
  // Back from a word reached another way, with no steps to retrace.
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
  await define(page, 'junto');
  await walk('p', [PHRASE, 'en'], 'back from junto by default');

  // M: every word, the Known one too, and word by word inside the phrase.
  await page.key('m');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('[data-stops="every"]'), { message: 'M switched to every word' });
  await walk('n', ['una', 'casa', 'pequeña'], 'with every word');
  await walk('p', ['casa', 'una', 'en'], 'back with every word');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
  await define(page, 'junto');
  await walk('p', ['pequeña', 'casa', 'una', 'en'], 'back from junto with every word');

  // M again: back to the default, one stop on the phrase again.
  await page.key('m');
  await page.waitFor(() => window.__e2e.popup() && !window.__e2e.popup().querySelector('[data-stops]'), { message: 'M switched back' });
  await walk('n', [PHRASE], 'by default again');
  await page.close();
}
