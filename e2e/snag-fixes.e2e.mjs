/**
 * Small snags from the walkthroughs, fixed at the cause (snag audit, root causes RC11, RC12, RC13, RC16).
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';
import { openNote } from './lib/open-note.mjs';

export const knownDefects = {};

const PHONE = {};

/** A screenshot for checking by eye, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openTestBook(ctx, size = PHONE) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

/**
 * R16 S1: a word given a level while trying Taps in Settings is a real change. Its mark shows it; no message follows a
 * level (Ane, 9 Dec), and a second tap changes it again.
 */
export async function phoneALevelSetWhileTryingTapsIsSaid(ctx) {
  // A reader who has set a tap to mark a word, so that a tap on the card gives it a level.
  const page = await openTestBook(ctx, { gestures: 'ring' });
  await openSettingsAt(page, 'try', 'taps');
  // The card's text is set in a shadow root, as the book's is.
  const WORDS = `[...(document.querySelector('.book-card-text > div')?.shadowRoot?.querySelectorAll('.hl-word[data-word]') ?? [])]`;
  await page.waitFor(`${WORDS}.length > 0`, { message: "the card's words" });
  const target = await page.evaluate(() => {
    const word = [...document.querySelector('.book-card-text > div').shadowRoot.querySelectorAll('.hl-word[data-word]')].find((w) => w.dataset.level === '0' && w.getBoundingClientRect().height > 0);
    const box = word.getBoundingClientRect();
    return { word: word.dataset.word, x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  // Taps set to "Marks it": a tap on an unknown word makes it Learning.
  await page.click(target.x, target.y);
  await page.waitFor((word) => document.querySelector('.book-card-text > div').shadowRoot.querySelector(`[data-word="${word}"]`)?.dataset.level === '1', { message: 'the word is Learning' }, target.word);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.toast, .placed-message').length), 0, 'no message after a level');
  await shot(page, 'try-taps-said');
  await page.close();
}

/** R17 S16: the shelf's Start page opens the start page at its top, not half way down. */
export async function phoneMoreBooksOpensTheStartPageAtItsTop(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  // The reader had scrolled down the start page to the books before opening one.
  await page.evaluate(() => {
    const area = document.querySelector('.upload-area');
    area.scrollTop = area.scrollHeight;
    document.scrollingElement.scrollTop = document.scrollingElement.scrollHeight;
  });
  await page.openBook(ctx.books.spanish);
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('.upload-area:not(.hidden)'), { message: 'the start page' });
  await page.settled();
  const where = await page.evaluate(() => {
    const scrollers = [document.scrollingElement, ...document.querySelectorAll('.upload-area, .upload-area *, .main-area')].filter((e) => e && e.scrollHeight > e.clientHeight + 1);
    return scrollers.map((e) => `${e.className || e.tagName}:${Math.round(e.scrollTop)}`);
  });
  assert.ok(where.every((w) => w.endsWith(':0')), `the start page at its top: ${where.join(', ')}`);
  await page.close();
}

/**
 * R20 (Lucía): on a laptop the end of a practice session could not be scrolled. Its list was a scroller of its own
 * inside the panel's scroller, and an inner scroller that keeps its bounce (native-touch.css) stops the wheel from
 * reaching the outer one when the inner one has nothing to scroll. One scroller per panel now: the panel's.
 */
export async function laptopPracticeEndScrolls(ctx) {
  // 440 px tall: Practice lost its sheet handle on 10 Dec, so at 480 the end list just fit and nothing scrolled.
  const page = await ctx.newPage({ width: 1280, height: 440, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['casa', 'hablaba', 'río', 'tardes', 'taller', 'relojes', 'vecinos', 'pueblo']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the start screen' });
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  // How many is a pick-one row since PR 516 (5, 12, 20, All): whatever it starts with.
  await page.clickButton('Start with', { within: '.practice', partial: true });
  for (let i = 0; i < 40; i++) {
    const state = await page.waitFor(
      () => (document.querySelector('.practice-end') ? 'end' : document.querySelector('.practice-next:not(:disabled)') ? '.practice-next' : document.querySelector('.practice-choice:not(:disabled)') ? '.practice-choice' : document.querySelector('.practice-show') ? '.practice-show' : document.querySelector('.practice-knew') ? '.practice-knew' : null),
      { timeout: 10_000, message: 'a card or the end' },
    );
    if (state === 'end') break;
    const rect = await page.evaluate((s) => window.__e2e.rect(document.querySelector(s)), state);
    await page.click(rect.x, rect.y);
    await page.settled();
  }
  await page.waitFor(() => document.querySelector('.practice-end'), { message: "the session's end" });
  const where = () => {
    // The end's last part (its rows, or the ladder when every word went up: GP5) and its first.
    // An empty list of rows has no height: the part above it is the last one drawn.
    const last = [...document.querySelector('.practice-end').children].filter((c) => c.getBoundingClientRect().height > 0).at(-1).getBoundingClientRect();
    const row = document.querySelector('.practice-end').firstElementChild.getBoundingClientRect();
    // The wheel goes over the end page where it shows: since the step ladder (GT2) sits above the list, the list's first
    // row starts below a short laptop window.
    // Seen down to the end page's own bottom edge, above Close, or the window's when that comes first.
    const seen = Math.min(innerHeight, document.querySelector('.practice-end').getBoundingClientRect().bottom);
    return { lastBottom: Math.round(last.bottom), x: Math.round(row.x + row.width / 2), y: Math.round(Math.min(row.y + row.height / 2, innerHeight / 2)), height: Math.round(seen) };
  };
  const before = await page.evaluate(where);
  assert.ok(before.lastBottom > before.height, `the end is longer than the room it has here (${before.lastBottom} > ${before.height})`);
  await shot(page, 'practice-end-before');
  for (let i = 0; i < 5; i++) {
    await page.mouse('mouseWheel', before.x, before.y, { deltaX: 0, deltaY: 300 });
    await page.settled();
  }
  const after = await page.evaluate(where);
  await shot(page, 'practice-end-after');
  // Scrolled, and as far as it goes: with a shorter end page (PR 672's one-line counts) less than 100 px is all there is.
  const scrolledAway = before.lastBottom - after.lastBottom;
  assert.ok(scrolledAway > 50 && (scrolledAway >= 100 || after.lastBottom <= after.height + 1), `the wheel scrolls the end (its last part from ${before.lastBottom} to ${after.lastBottom}, window ${after.height})`);
  // One scroller, and no scroll bar across (a rough edge).
  const boxes = await page.evaluate(() =>
    ['.practice-content > .modal-body', '.practice-end'].map((s) => {
      const el = document.querySelector(s);
      const edge = el.getBoundingClientRect().left + el.clientWidth;
      const wide = [...el.querySelectorAll('*')].filter((c) => c.getBoundingClientRect().right > edge + 1).map((c) => c.className).slice(0, 6);
      return { s, across: el.scrollWidth - el.clientWidth, down: el.scrollHeight - el.clientHeight, wide };
    }),
  );
  for (const box of boxes) assert.ok(box.across <= 0, `${box.s} does not scroll across (${box.across} px wider than it: ${box.wide})`);
  assert.equal(boxes.filter((box) => box.down > 0).length, 1, `one box scrolls down: ${JSON.stringify(boxes)}`);
}

/** The word's note: on its page in Vocabulary, opened from the word panel (Ane, 10 Dec). */
async function openNoteTab(page) {
  await openNote(page);
}

/** R17 S11: the first letters typed into a word's Note tab are kept, typed as soon as the field shows. */
export async function phoneNoteKeepsTheFirstTyping(ctx) {
  const page = await openTestBook(ctx);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-controls'), { message: 'the word panel', timeout: 10_000 });
  await openNoteTab(page);
  await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field'), { message: 'the note field' });
  // Straight away, as a reader does: a tap into the field and the keys.
  await page.evaluate(() => document.querySelector('#vocab-panel .note-tab-field').focus());
  for (const key of 'hogar') await page.session.send('Input.insertText', { text: key });
  await page.settled({ atLeast: 800 });
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .note-tab-field').value), 'hogar', 'every letter typed is in the field');
  await page.key('Escape');
  await page.settled({ atLeast: 400 });
  const again = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(again.x, again.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-controls'), { message: 'the word panel again', timeout: 10_000 });
  await openNoteTab(page);
  await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field')?.value === 'hogar', { message: 'the note kept' });
  await page.close();
}

/** R16 V4: a long note or a long word never runs past the edge of the word's page in Vocabulary. */
export async function phoneLongEntryStaysInsideVocabulary(ctx) {
  const page = await openTestBook(ctx);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band [aria-label="Learning"]'), { message: 'the word panel', timeout: 10_000 });
  await page.evaluate(() => window.__e2e.popup().querySelector('.level-band [aria-label="Learning"]').click());
  await page.settled({ atLeast: 400 });
  await openNoteTab(page);
  await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field'), { message: 'the note field' });
  await page.evaluate(() => {
    const field = document.querySelector('#vocab-panel .note-tab-field');
    field.value = 'https://example.org/a-very-long-address-without-any-spaces-at-all-that-goes-on-and-on-and-on-forever ' + 'Donaudampfschifffahrtsgesellschaftskapitänswitwe'.repeat(2);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.settled({ atLeast: 700 });
  await page.key('Escape');
  await page.settled({ atLeast: 400 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row[data-key="casa"]'), { message: 'casa in the list' });
  const row = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row[data-key="casa"]')));
  await page.click(row.x + 60, row.y);
  await page.settled({ atLeast: 600 });
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: "casa's page" });
  await page.settled({ atLeast: 600 });
  await shot(page, 'vocab-long-note');
  const over = await page.evaluate(() => {
    const panel = document.querySelector('#vocab-panel').getBoundingClientRect();
    return [...document.querySelectorAll('#vocab-panel *')]
      .filter((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().right > panel.right + 1 && !e.closest('[hidden]'))
      .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} ${Math.round(e.getBoundingClientRect().right - panel.right)}px`)
      .slice(0, 8);
  });
  assert.deepEqual(over, [], 'nothing runs past the panel edge');
  await page.close();
}

/** Answer the practice card on screen, one press at a time, until the session has one more answer kept. */
async function answerOneCard(page) {
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-practice-paused') ?? '{}').es?.session.log.length ?? 0);
  for (let i = 0; i < 6; i++) {
    const state = await page.waitFor(
      () => (document.querySelector('.practice-end') ? 'end' : document.querySelector('.practice-next:not(:disabled)') ? 'next' : document.querySelector('.practice-choice:not(:disabled)') ? 'pick' : document.querySelector('.practice-show') ? 'show' : document.querySelector('.practice-knew') ? 'answer' : null),
      { timeout: 10_000, message: 'a card or the end' },
    );
    if (state === 'end') return;
    const selector = { pick: '.practice-choice', next: '.practice-next', show: '.practice-show', answer: '.practice-knew' }[state];
    const rect = await page.evaluate((s) => window.__e2e.rect(document.querySelector(s)), selector);
    await page.click(rect.x, rect.y);
    await page.settled({ atLeast: 200 });
    const now = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-practice-paused') ?? '{}').es?.session.log.length ?? 0);
    if (now > before) return;
  }
}

async function closePractice(page) {
  // Mid-session the row where Close was steps back to Practice's start first (Ane, 10 Dec).
  if (await page.evaluate(() => document.querySelector('.practice-content .frame-last-back-only') !== null)) {
    await page.clickButton('Practice', { within: '.practice-content .frame-last' });
    await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: "Practice's start" });
  }
  await page.clickButton('Close', { within: '.practice-content' });
  await page.waitFor(() => !document.querySelector('.practice-content[open], .practice-column'), { message: 'practice closed' });
}

/** R16 P1: a practice session left halfway can be gone on with, from the next card, and is forgotten at its end. */
export async function phonePracticeLeftHalfwayGoesOn(ctx) {
  const page = await openTestBook(ctx);
  for (const word of ['casa', 'río', 'hablaba']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the start screen' });
  assert.equal(await page.evaluate(() => document.querySelector('.practice-resume')), null, 'nothing to go on with yet');
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  await page.clickButton('Start with 3 words', { within: '.practice' });
  await answerOneCard(page);
  await closePractice(page);

  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-resume'), { message: 'Go on where you stopped' });
  assert.match(await page.evaluate(() => document.querySelector('.practice-resume').textContent), /Go on where you stopped1 of 3 words done/);
  await shot(page, 'practice-resume');
  await page.clickButton('Go on where you stopped', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-card'), { message: 'the next card' });
  for (let i = 0; i < 6 && !(await page.evaluate(() => document.querySelector('.practice-end'))); i++) await answerOneCard(page);
  await page.waitFor(() => document.querySelector('.practice-end'), { message: "the session's end" });
  assert.match(await page.evaluate(() => document.querySelector('.practice-end').textContent), /3 words/, 'the end counts all three words, before and after the break');
  await closePractice(page);
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the start screen again' });
  assert.equal(await page.evaluate(() => document.querySelector('.practice-resume')), null, 'a finished session is not offered again');
  await page.close();
}

/** R16 V3: Vocabulary's ⋯ lists the words with notes, and Show all lists every word again. */
export async function phoneVocabularyListsTheWordsWithNotes(ctx) {
  const page = await openTestBook(ctx);
  for (const word of ['río', 'casa']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
  // A note on casa only.
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-controls'), { message: 'the word panel', timeout: 10_000 });
  await openNoteTab(page);
  await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field'), { message: 'the note field' });
  await page.evaluate(() => {
    const field = document.querySelector('#vocab-panel .note-tab-field');
    field.value = 'home, too';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.settled({ atLeast: 700 });
  await page.key('Escape');
  await page.settled({ atLeast: 400 });

  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row[data-key="río"]'), { message: 'both words listed' });
  await page.clickButton('More', { within: '#vocab-panel .vt-search-row' });
  await page.clickButton('Words with notes', { within: '#vocab-panel' });
  await page.waitFor(() => !document.querySelector('#vocab-panel .vb-row[data-key="río"]'), { message: 'río, with no note, left out' });
  assert.ok(await page.evaluate(() => document.querySelector('#vocab-panel .vb-row[data-key="casa"]')), 'casa, with a note, listed');
  assert.match(await page.evaluate(() => document.querySelector('#vocab-panel .vt-showing')?.textContent ?? ''), /Showing only words with notes · 1 word/);
  await shot(page, 'vocab-words-with-notes');
  await page.clickButton('Show all', { within: '#vocab-panel .vt-showing' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row[data-key="río"]'), { message: 'every word again' });
  await page.close();
}

/** R16 D3: Delete everything, after its question, leaves HiLight as new: no words, no books on the shelf. */
export async function phoneDeleteEverythingStartsAfresh(ctx) {
  const page = await openTestBook(ctx);
  await page.markWord('casa');
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa at Learning' });
  await page.settled({ atLeast: 500 });
  await openSettingsAt(page, 'data');
  // The list of what takes up space comes a moment later and pushes the button down.
  await page.waitFor(() => document.querySelector('.space-parts'), { message: 'what takes up space' });
  await page.clickButton('Delete everything', { within: '.modal', reveal: true });
  await page.waitFor(() => /This can’t be undone/.test(document.querySelector('.delete-everything-card')?.textContent ?? ''), { message: 'the question' });
  await shot(page, 'delete-everything-question');
  await page.clickButton('Yes, delete everything', { within: '.modal', reveal: true });
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)') && !window.__e2e.busy?.(), { message: 'HiLight starts again', timeout: 15_000 });
  await page.settled({ atLeast: 800 });
  const left = await page.evaluate(async () => ({
    shelf: document.querySelectorAll('.start-book, .shelf-book').length,
    learning: (await new Promise((done) => {
      const open = indexedDB.open('hilight-vocab');
      open.onsuccess = () => {
        const db = open.result;
        const names = [...db.objectStoreNames];
        if (names.length === 0) return done(0);
        const count = db.transaction(names[0]).objectStore(names[0]).count();
        count.onsuccess = () => done(count.result);
        count.onerror = () => done(-1);
      };
      open.onerror = () => done(-1);
    })),
  }));
  assert.equal(left.learning, 0, 'no saved word');
  assert.equal(await page.evaluate(() => /La casa|El reloj/.test(document.querySelector('#upload-area').textContent)), false, 'the book is gone from the start page');
  // The same book opened again: casa is unknown again.
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => window.__e2e.levelsOf('casa').length > 0, { message: 'the book again' });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '0', 'casa is unknown again');
  await page.close();
}
