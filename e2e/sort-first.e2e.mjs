/**
 * Sort first (stories SF1 to SF6): a reader with few words in a language is asked, above page one, to sort first;
 * that opens a round of "Before you read" straight away, which ends with the reader's next page as it looks now.
 * At a chapter end, "Sort them now" sorts that chapter's words still unknown.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { epub, paragraphs, SPANISH_CHAPTER_ONE, SPANISH_CHAPTER_THREE, SPANISH_CHAPTER_TWO } from './fixtures/books.mjs';
import { answerSetup, setupButton, setupText, startFromTitlePage, titlePage, waitForSetup } from './lib/before-reading.mjs';

export const knownDefects = {};

const RATON = new URL('../tests/fixtures/raton-perez.epub', import.meta.url).pathname;
const PHONE = {};
const DESKTOP = { width: 1280, height: 800, mobile: false };
/** A screenshot for the mockup check, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openRaton(ctx, { size = PHONE, theme = null, book = RATON } = {}) {
  const page = await ctx.newPage({ ...size, sortFirst: true });
  if (theme) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

/** New to Spanish on the setup page, then Start reading on the title page; or I know some, and Sort closed at once. */
async function startReading(page, { knowsSome = false } = {}) {
  if (knowsSome) {
    await answerSetup(page, 'I know some');
    await page.waitFor(() => document.querySelector('.sort') !== null, { message: 'Sort' });
    await page.key('Escape');
    await page.waitFor(() => !document.querySelector('.sort'), { message: 'Sort closed' });
    return;
  }
  await answerSetup(page, 'New to');
  await startFromTitlePage(page);
}
const sortText = (page) => page.evaluate(() => document.querySelector('.sort')?.innerText ?? '');
const onScreen = (page, words, message) => page.waitFor((w) => w.every((x) => document.querySelector('.sort')?.innerText.includes(x)), { message }, words);
const cardWord = (page) => page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word, .sort-list li.now .sort-list-word')?.textContent ?? null);

/** Answer the round's pass: Know it, but Not sure for 4 of the last 6, so that the end says they are getting harder. */
async function answerRound(page, { keys = false } = {}) {
  for (let i = 0; i < 20; i++) {
    const unsure = i >= 14 && i % 3 !== 2;
    const word = await cardWord(page);
    if (word === null) break;
    if (keys) await page.key(unsure ? 'ArrowLeft' : 'ArrowRight');
    else await page.clickButton(unsure ? 'Not sure' : 'Know it');
    await page.waitFor((w) => (document.querySelector('.sort-card:not(.under) .sort-word, .sort-list li.now .sort-list-word')?.textContent ?? null) !== w, { message: `the word after ${word}` }, word);
  }
}

export async function phoneSetupPageOpensARound(ctx) {
  const page = await openRaton(ctx);
  // SP5: the question is a page of its own before the book, never a box inside it.
  await waitForSetup(page);
  const text = await setupText(page);
  // It says it is for the Spanish books (R23 nina-6), and a new reader is asked what a tap does too, for every book.
  assert.match(text, /^Before you startFor your Spanish books.*How much Spanish do you know\?/);
  assert.match(text, /A tap on a word, in every book/);
  // No promise in grey under the choice (GR4): the samples show what each answer does.
  assert.doesNotMatch(text, /Every word is underlined until you mark it\./);
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('.hl-lead-row')), null, 'nothing inside the book');
  assert.equal(await page.evaluate(() => document.querySelector('.slip-tip')), null, 'no tip while the page is there');
  // Nothing is chosen for the reader: Open the book waits for an answer.
  assert.equal((await setupButton(page, 'Open the book')).disabled, true, 'Open the book waits for an answer');
  await shot(page, 'sf4-setup');
  const firstWord = () => page.evaluate(() => window.__e2e.words().indexOf(window.__e2e.firstVisible()));
  const under = await firstWord();

  // With "I know some" chosen, the main button says what comes next (GR4).
  await page.evaluate(() => [...document.querySelectorAll('dialog.before-page button')].find((b) => b.textContent.trim() === 'I know some').click());
  await page.waitFor(() => document.querySelector('dialog.before-page .before-open')?.textContent.trim() === 'Sort 20 common words', { message: 'the button names the round' });
  await shot(page, 'sf4-setup-knows-some');
  // Sort first goes straight to the first word: no start screen.
  await answerSetup(page, 'I know some');
  await onScreen(page, ['Know it', 'Not sure'], 'the first word of the round');
  assert.ok(!(await sortText(page)).includes('Which words'), 'no start screen');
  await shot(page, 'sf4-round');
  await answerRound(page);

  // The short check: the Known words in one row, which opens to them.
  await onScreen(page, ['Review before saving', '16 Known'], 'the short check');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.sort-check-row').length), 4, 'only the other answers are listed');
  await shot(page, 'sf3-short-check');
  await page.clickButton('16 Known');
  await page.waitFor(() => document.querySelectorAll('.sort-check-row').length === 20, { message: 'the Known words, unfolded' });
  await page.clickButton('16 Known');
  await page.waitFor(() => document.querySelectorAll('.sort-check-row').length === 4, { message: 'folded again' });
  await page.clickButton('Save, then sort 4');
  for (let i = 0; i < 4; i++) {
    await onScreen(page, ['Show the definition'], `Not sure card ${i + 1}`);
    const word = await cardWord(page);
    await page.clickButton('Learning');
    if (i < 3) await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent !== w, { message: 'the next card' }, word);
  }

  // The end: the next page as it looks now, and the box saying the words are getting harder.
  await onScreen(page, ['20 words sorted', 'These are getting harder', 'You were not sure of most of the last 6 words.', 'Your next page', 'Sort 20 more', 'Start reading', 'Undo this round'], 'the round end');
  assert.ok(await page.evaluate(() => document.querySelectorAll('.sort-next-page p').length >= 2), 'about two paragraphs of the next page');
  assert.ok(await page.evaluate(() => document.querySelectorAll('.sort-next-page .level-mark').length > 0), 'its unknown words wear their mark');
  // How much of the book's text is Known now, with a notch where it was before the round (Ane, 8 Dec).
  assert.match(await sortText(page), /\d+%\s*before this round/, 'the share of the book Known, before this round and now');
  // It and the page come before the list of words, so that they show without scrolling.
  assert.ok(await page.evaluate(() => document.querySelector('.sort-round-end .vt-share').compareDocumentPosition(document.querySelector('.sort-end-rows')) & Node.DOCUMENT_POSITION_FOLLOWING), 'the share before the words');
  // A word on the next page answers as on the page: held, its level strip opens (design rule 1).
  const held = await page.evaluate(() => {
    const word = document.querySelector('.sort-next-page .panel-word[data-level="0"]');
    word.scrollIntoView({ block: 'center' });
    const box = word.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.longPress(held.x, held.y);
  await page.waitFor(() => document.querySelector('.level-ring'), { message: 'the level strip opens over the next page' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.level-ring'), { message: 'Escape closes the strip and leaves Sort open' });
  assert.ok((await page.evaluate(() => !!document.querySelector('.sort-next-page'))), 'Sort still open');
  // Sort 20 more above Start reading, both in the band at the foot.
  const [more, start] = await page.evaluate(() => ['.sort-more', '.sort-start-reading'].map((s) => document.querySelector(s).getBoundingClientRect().top));
  assert.ok(more < start, 'Sort 20 more above Start reading');
  await shot(page, 'sf2-end');

  // Start reading closes Sort, with no title page after it; the question never comes back in Spanish.
  await page.clickButton('Start reading', { partial: true });
  await page.waitFor(() => !document.querySelector('.sort'), { message: 'Sort closed' });
  assert.equal(await page.evaluate(titlePage), null, 'no title page after Sort');
  // The story's first paragraph is at the top (Sofia landed in the contents).
  assert.ok(Math.abs((await firstWord()) - under) <= 12, `the page starts at the story: word ${await firstWord()}, was ${under}`);
  await page.reload();
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book again' });
  await page.openPlace('Sort words');
  await onScreen(page, ['Which words'], 'the start screen');
  await page.close();
}

/** In a language written without spaces the setup page's sample words stand together, as in the book, each underlined apart. */
export async function phoneSetupSampleKeepsChineseWithoutSpaces(ctx) {
  const page = await ctx.newPage({ sortFirst: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.chinese]);
  await page.waitFor(() => document.querySelector('.word-list-question'), { timeout: 10_000, message: 'the language pack question' });
  await page.clickButton('Start without it', { within: '.word-list-question' });
  await waitForSetup(page);
  const sample = await page.evaluate(() => {
    const line = document.querySelector('dialog.before-page[open] .before-samples > span');
    const word = line?.querySelector('.before-sample-unknown');
    return { text: line?.textContent ?? '', image: word ? getComputedStyle(word).backgroundImage : '' };
  });
  assert.ok(sample.text.length > 1, 'a sample under the answers');
  assert.ok(!/\s/.test(sample.text), `no spaces between the words: "${sample.text}"`);
  assert.match(sample.image, /gradient/, 'each word underlined apart, the line stopping short of its ends');
  // The underline is drawn under the word, inside the box that clips it (red team 21 Dec, S-2: cut off completely).
  const room = await page.evaluate(() => {
    const line = document.querySelector('dialog.before-page[open] .before-samples > span');
    const word = line.querySelector('.before-sample-unknown');
    return { word: word.getBoundingClientRect().bottom, clip: line.getBoundingClientRect().bottom };
  });
  assert.ok(room.word <= room.clip, `the underline is in sight (${JSON.stringify(room)})`);
  await page.close();
}

/** New to Spanish: the book opens on its title page, Start reading at the bottom; the question is put away (SP5). */
export async function phoneNewReaderGetsTheTitlePage(ctx) {
  const page = await openRaton(ctx);
  await answerSetup(page, 'New to');
  await page.waitFor(titlePage, { message: 'the title page' });
  const face = await page.evaluate(() => {
    const t = window.__e2e.root().querySelector('.hl-lead-row').shadowRoot.querySelector('.hl-title-page');
    const start = t.querySelector('.hl-title-page-start').getBoundingClientRect();
    const screen = window.__e2e.scroller().getBoundingClientRect();
    return {
      title: t.querySelector('.hl-title-page-title').textContent,
      ornament: t.querySelector('.hl-end-ornament').textContent.trim(),
      startLow: start.bottom > screen.top + screen.height * 0.75 && start.bottom <= screen.bottom,
      top: Math.round(t.getBoundingClientRect().top - screen.top),
    };
  });
  await shot(page, 'sp5-title-page');
  assert.match(face.title, /Ratón Pérez/);
  assert.equal(face.ornament, '❦');
  assert.ok(face.startLow, 'Start reading at the bottom of the screen, in the thumb zone');
  assert.ok(Math.abs(face.top) <= 2, `the title page fills the screen from its top (${face.top})`);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-sort-first-shown'))), ['es'], 'shown in Spanish');
  // Nothing is read while the title page covers the text (walk of 21 Dec 2026: the first chapter was ticked read).
  await page.settled({ atLeast: 1500 });
  const read = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('hilight-book-reading') ?? '{}')).flatMap((entry) => entry.read ?? []));
  assert.deepEqual(read, [], 'no chapter read on the title page');
  await startFromTitlePage(page);
  await page.close();
}

/**
 * Start reading puts the chapter where it stays: the text does not show at one place and move a frame later (17 Dec: it
 * showed with the chapter's title at the top, then the hold on the place moved it 48 px down to the row above the title,
 * and a first tap in that moment landed on the word above the one the reader saw).
 */
export async function phoneStartReadingDoesNotMoveTheTextAfter(ctx) {
  const page = await openRaton(ctx);
  await answerSetup(page, 'New to');
  await page.waitFor(titlePage, { message: 'the title page' });
  const offsets = await page.evaluate(
    (source) =>
      new Promise((resolve) => {
        const find = new Function(`return (${source})()`);
        const scroller = window.__e2e.scroller();
        const seen = [];
        const started = performance.now();
        const frame = () => {
          if (!find()) seen.push(Math.round(scroller.scrollTop));
          if (performance.now() - started < 1000) requestAnimationFrame(frame);
          else resolve(seen);
        };
        find().querySelector('.hl-title-page-start').click();
        requestAnimationFrame(frame);
      }),
    titlePage.toString(),
  );
  assert.ok(offsets.length > 0, 'frames after Start reading');
  assert.deepEqual([...new Set(offsets)], [offsets.at(-1)], `the text stays where it first shows (scroll offsets frame by frame: ${offsets.join(', ')})`);
  await page.close();
}

/** Closed without an answer, the setup page opens the book as for a new reader and is not asked again (SP5). */
export async function phoneClosingTheSetupPageOpensTheBook(ctx) {
  const page = await openRaton(ctx);
  await waitForSetup(page);
  await page.clickButton('Close', { within: 'dialog.before-page' });
  await page.waitFor(() => !document.querySelector('dialog.before-page[open]'), { message: 'the setup page closed' });
  await startFromTitlePage(page);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-sort-first-shown'))), ['es'], 'not asked again in Spanish');
  await page.close();
}

/** A reader who said "New to Spanish" is not offered to mark a chapter's words Known, nor to sort them (R18, Q4). */
export async function phoneNewReaderIsNotOfferedToMarkTheChapterKnown(ctx) {
  const page = await openRaton(ctx, { book: ctx.books.spanish });
  await startReading(page);
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }));
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end') && window.__e2e.root().querySelector('.hl-end-banner:not([hidden])'), { message: 'the chapter end' });
  await page.settled({ atLeast: 600 });
  const offered = await page.evaluate(() => [...window.__e2e.root().querySelectorAll('.hl-chapter-end button')].map((b) => b.textContent.trim()));
  assert.ok(!offered.some((b) => /Mark (them|it)|Sort the most used/.test(b)), `no Mark them Known or Sort: ${offered}`);
  await page.close();
}

/** A round from Sort's start screen: "Before you read" first at the book's start, 20 words, no How many row. */
export async function phoneBeforeYouReadIsFirstAtTheStart(ctx) {
  const page = await openRaton(ctx);
  await startReading(page);
  await page.openPlace('Sort words');
  await onScreen(page, ['Most common in this book', 'The words this book uses most, most used first'], 'the source');
  const first = await page.evaluate(() => document.querySelector('.sort-sources button')?.innerText ?? '');
  assert.match(first, /Most common in this book/, 'listed first');
  await page.clickButton('Most common in this book', { partial: true });
  assert.ok(!(await sortText(page)).includes('How many'), 'a round is always 20');
  await onScreen(page, ['Sort 20 words'], 'Sort 20 words');
  // Another source brings How many back in the room kept for it: Sort stays where it was (R19).
  const sortAt = () => page.evaluate(() => Math.round(document.querySelector('.sort-begin').getBoundingClientRect().top));
  const before = await sortAt();
  const other = await page.evaluate(() => [...document.querySelectorAll('.sort-sources button')].map((b) => b.querySelector('.cell-label').textContent).find((t) => !/Most common/.test(t)) ?? null);
  if (other) {
    await page.clickButton(other, { partial: true });
    await onScreen(page, ['How many'], 'How many');
    assert.equal(await sortAt(), before, 'Sort does not move when How many shows');
  }
  await page.close();
}

/** At a chapter end: Sort them now beside Mark them Known (Ane, 10 Dec, in place of SF5's numbered Sort the most used first). */
export async function phoneChapterEndSortsThemNow(ctx) {
  const page = await openRaton(ctx);
  await startReading(page, { knowsSome: true });
  // A reader's own scroll (a wheel here) ends the hold on the place that opening the book keeps.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }));
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-sort:not(:disabled)'), { message: 'Sort them now' });
  // One under the other, 8 px or more apart, Mark them Known first.
  const pair = await page.evaluate(() => [...window.__e2e.root().querySelectorAll('.hl-mark-rest .hl-end-stack button')].map((b) => ({ text: b.textContent.trim(), ...b.getBoundingClientRect().toJSON() })));
  assert.deepEqual(pair.map((b) => b.text), ['Mark them Known', 'Sort them now']);
  assert.ok(pair[1].top - pair[0].bottom >= 8, 'one under the other, 8 px apart');
  const before = await page.evaluate(() => Number(window.__e2e.root().querySelector('.hl-mark-rest p').textContent.match(/\d+/)[0]));
  // One main button at the chapter end (round B, S1): Go on to … under it (R18, Q4); Sort and Warm up are ordinary buttons.
  // At the book's end, Choose your next book in the band takes Go on's place (SP5).
  const mains = () => [...window.__e2e.root().querySelectorAll('.hl-chapter-end:not(.hl-part-end) .hl-end-primary:not(.hl-end-next-book)')].filter((b) => b.getClientRects().length > 0).map((b) => b.textContent.trim());
  assert.deepEqual(await page.evaluate(mains), [], 'no main button in the chapter end\'s cards');
  const goOnLooksMain = () => {
    // At the book's end the band's Choose your next book stands in Go on's place (SP5).
    const go = window.__e2e.root().querySelector('.hl-banner-row-end:not([hidden]) .hl-end-banner:not([hidden]), .hl-end-next-book');
    return getComputedStyle(go).backgroundColor !== getComputedStyle(window.__e2e.root().querySelector('.hl-mark-rest-sort')).backgroundColor;
  };
  assert.ok(await page.evaluate(goOnLooksMain), 'Go on looks like the main button');
  // While Mark them Known asks, its answer is the one main button.
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-btn').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-yes'), { message: 'Mark them Known asks' });
  assert.equal((await page.evaluate(mains)).length, 1, 'one main button while Mark them Known asks');
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-keep').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-sort:not(:disabled)'), { message: 'Sort offered again' });
  await shot(page, 'sf5-chapter-end');
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-sort').click());
  await onScreen(page, ['Know it'], 'the round, straight away');
  for (let i = 0; i < 3; i++) {
    const word = await cardWord(page);
    await page.clickButton('Know it');
    await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent !== w, { message: 'the next word' }, word);
  }
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.sort'), { message: 'Sort closed' });
  await page.close();
  void before;
}

/**
 * A round from a chapter end ends with that chapter's Mark the rest card (study R3), which asks in place (C1), and the
 * ink button goes on to the next chapter. A line under the next page says how many of its words are still unknown (E1).
 */
export async function phoneChapterEndRoundMarksTheRest(ctx) {
  // A book of several chapters: the round's end has a next chapter to go on to.
  const page = await openRaton(ctx, { book: ctx.books.spanish });
  await startReading(page, { knowsSome: true });
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }));
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-sort:not(:disabled)'), { message: 'Sort them now' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-sort').click());
  await onScreen(page, ['Know it'], 'the round');
  for (let i = 0; i < 20; i++) {
    const word = await cardWord(page);
    if (word === null || !(await sortText(page)).includes('Know it')) break;
    await page.clickButton('Know it');
    await page.waitFor((w) => (document.querySelector('.sort-card:not(.under) .sort-word')?.textContent ?? null) !== w, { message: 'the next word' }, word);
  }
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Save'), { message: 'the check' });
  await page.clickButton('Save', { partial: true });
  await page.waitFor(() => /still unknown\./.test(document.querySelector('.sort-round-rest')?.textContent ?? ''), { message: "the chapter's card" });
  assert.match(await page.waitFor(() => document.querySelector('.sort-next-left')?.textContent, { message: 'the line under the next page' }), /(words? in these lines (is|are) still unknown|Every word in these lines has a level now)/);
  const ink = await page.evaluate(() => document.querySelector('.sort-start-reading')?.textContent ?? '');
  assert.match(ink, /^Go on to /, 'the ink button goes on to the next chapter');
  await shot(page, 'r3-round-end');
  const rect = (sel) => page.evaluate((s) => window.__e2e.rect(document.querySelector(s)), sel);
  // Under the share of the book and the next page: brought into view, as the reader scrolls to it.
  await page.evaluate(() => document.querySelector('.sort-round-rest').scrollIntoView({ block: 'center' }));
  await page.settled();
  const button = await rect('.sort-round-rest-btn');
  await page.click(button.x, button.y);
  await page.waitFor(() => document.querySelector('.sort-round-rest-yes[data-ready]'), { message: 'the question' });
  const yes = await rect('.sort-round-rest-yes');
  assert.ok(await page.evaluate(() => document.querySelector('.sort-start-reading').classList.contains('btn-secondary')), 'one ink button while it asks');
  assert.ok(Math.abs(yes.top - button.top) <= 1, `the answer is where the button was (${yes.top}, ${button.top})`);
  await page.click(yes.x, yes.y);
  // The card says what it marked, with Undo (round A, MA4); the next step brings the note of where to look them over.
  await page.waitFor(() => /^Marked \d+ words? Known.*Undo$/.test(document.querySelector('.sort-round-rest')?.textContent ?? ''), { message: 'the card says what it marked' });
  const box = await rect('.sort-round-rest');
  // Read first: a press within half a second of a message leaves it up (state.ts, READ_BEFORE_STEP_MS).
  await page.settled({ atLeast: 600 });
  await page.click(box.left + 3, box.top + 3);
  await page.waitFor(() => /kept a note of/.test(document.querySelector('.sort-round-rest')?.textContent ?? ''), { message: 'the note after marking' });
  // The chapter's words are all marked: Sort N more has nothing left to offer (Priya, round SF8b).
  assert.equal(await page.evaluate(() => document.querySelector('.sort-more')), null, 'no Sort more after the rest was marked');
  const section = await page.evaluate(() => window.__e2e.section?.() ?? null);
  await page.evaluate(() => document.querySelector('.sort-start-reading').click());
  await page.waitFor(() => !document.querySelector('.sort'), { message: 'Sort closed' });
  void section;
  await page.close();
}

/** On a computer: the next page above the list (Ane, 8 Dec: it was under twenty rows); Enter presses the ink Start reading, Space sorts 20 more (SF6, study F1). */
export async function desktopRoundEndWithKeys(ctx) {
  const page = await openRaton(ctx, { size: DESKTOP });
  await waitForSetup(page);
  await shot(page, 'sf6-desktop-setup');
  await answerSetup(page, 'I know some');
  await onScreen(page, ['Know it'], 'the first word');
  await answerRound(page, { keys: true });
  await onScreen(page, ['Review before saving'], 'the check');
  await page.key('Enter');
  for (let i = 0; i < 4; i++) {
    await onScreen(page, ['Show the definition'], `Not sure card ${i + 1}`);
    const word = await page.evaluate(() => document.querySelector('.sort-word')?.textContent ?? null);
    await page.key('2');
    await page.waitFor((w) => (document.querySelector('.sort-word')?.textContent ?? null) !== w, { message: 'the next card' }, word);
  }
  await onScreen(page, ['Your next page', 'Sort 20 more'], 'the round end');
  const [list, preview] = await page.evaluate(() => ['.sort-end-rows', '.sort-next-page'].map((s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1));
  assert.ok(preview < list, 'the next page above the list');
  await shot(page, 'sf6-desktop-end');
  await page.key('Enter');
  await page.waitFor(() => !document.querySelector('.sort'), { message: 'Enter starts reading' });
  await page.close();
}

/** The book's own direction (SF7): the block and the next page run as the book does, in vertical Japanese and in Arabic. */
async function roundEndIn(ctx, book, name) {
  const page = await ctx.newPage({ sortFirst: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  // The browser's own word splitting, as marks.e2e does: the analyser's data is not fetched here.
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await page.openBook(book);
  await waitForSetup(page);
  await shot(page, `sf7-${name}-setup`);
  await answerSetup(page, 'I know some');
  await onScreen(page, ['Know it'], 'the first word');
  for (let i = 0; i < 20; i++) {
    const word = await cardWord(page);
    if (word === null || !(await sortText(page)).includes('Know it')) break;
    await page.clickButton('Know it');
    await page.waitFor((w) => (document.querySelector('.sort-card:not(.under) .sort-word')?.textContent ?? null) !== w, { message: 'the next word' }, word);
  }
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Save'), { message: 'the check' });
  await page.clickButton('Save', { partial: true });
  await onScreen(page, ['Your next page'], 'the round end');
  const look = await page.evaluate(() => {
    const p = document.querySelector('.sort-next-page');
    return { dir: getComputedStyle(p).direction, writing: getComputedStyle(p).writingMode };
  });
  await shot(page, `sf7-${name}-end`);
  await page.close();
  return look;
}

export async function phoneNextPageFollowsTheBooksDirection(ctx) {
  assert.deepEqual(await roundEndIn(ctx, ctx.books.japanese, 'japanese'), { dir: 'ltr', writing: 'vertical-rl' }, 'vertical Japanese runs in columns');
  assert.deepEqual(await roundEndIn(ctx, ctx.books.arabic, 'arabic'), { dir: 'rtl', writing: 'horizontal-tb' }, 'Arabic runs right to left');
}

/**
 * "Most common in this book" goes on by use (Ane, 7 Dec): a second round is not the next page's words in reading order.
 * The laptop list keeps a long word whole, its "Not seen yet" moving under it instead ("apareciese / n").
 */
export async function desktopMostCommonGoesOnByUseAndKeepsWordsWhole(ctx) {
  for (const theme of ['light', 'sepia', 'dark']) {
    const page = await openRaton(ctx, { size: DESKTOP, theme });
    await answerSetup(page, 'I know some');
    await onScreen(page, ['Know it'], 'the first word');
    const listWords = () => page.evaluate(() => [...document.querySelectorAll('.sort-list .sort-list-word')].map((w) => w.textContent));
    const first = await listWords();
    for (let i = 0; i < first.length; i++) {
      const word = await cardWord(page);
      await page.key('ArrowRight');
      await page.waitFor((w) => (document.querySelector('.sort-list li.now .sort-list-word')?.textContent ?? null) !== w, { message: `the word after ${word}` }, word);
    }
    await onScreen(page, ['Review before saving'], 'the check');
    await page.key('Enter');
    await onScreen(page, ['Sort 20 more'], 'the round end');
    await page.clickButton('Sort 20 more', { partial: true });
    await onScreen(page, ['Know it'], 'the second round');
    const second = await listWords();
    assert.equal(second.length, 20, 'a second round of 20');
    assert.ok(second.every((w) => !first.includes(w)), 'none of the first round again');
    // A long word in a row of the list: whole on its line, what was said under it.
    const whole = await page.evaluate(() => {
      const word = document.querySelector('.sort-list li:not(.now) .sort-list-word');
      word.textContent = 'apareciesen';
      const range = document.createRange();
      range.selectNodeContents(word);
      return range.getClientRects().length;
    });
    assert.equal(whole, 1, 'apareciesen kept on one line');
    await shot(page, `most-common-desktop-${theme}-second-round`);
    await page.close();
  }
}

/**
 * After Start reading, the bottom bar's pages left agree with Contents' (walk of 21 Dec 2026: the bar kept "2 pages left"
 * worked out under the title page, while Contents said "1 page left", until the reader scrolled). First chapters of a
 * few lengths, as the gap shows only where a chapter's last page is nearly full.
 */
export async function phoneStartReadingPagesLeftAgreeWithContents(ctx) {
  const all = [...SPANISH_CHAPTER_ONE, ...SPANISH_CHAPTER_TWO, ...SPANISH_CHAPTER_THREE];
  const differ = [];
  for (const count of [5, 6, 7, 8, 9, 10, 11, 12]) {
    const file = join(ctx.tempDir(), `pages-${count}.epub`);
    writeFileSync(file, epub({ id: `e2e-pages-${count}`, title: `Páginas ${count}`, author: 'Prueba E2E', lang: 'es',
      sections: [{ file: 'c1.xhtml', title: 'Uno', body: `<h1>Uno</h1>\n${paragraphs(all.slice(0, count))}` }, { file: 'c2.xhtml', title: 'Dos', body: `<h1>Dos</h1>\n${paragraphs(all.slice(count, count + 4))}` }],
      toc: [{ label: 'Uno', href: 'c1.xhtml' }, { label: 'Dos', href: 'c2.xhtml' }] }));
    const page = await openRaton(ctx, { book: file });
    await startReading(page);
    await page.settled({ atLeast: 800 });
    const bar = await page.evaluate(() => document.querySelector('#footline .footline-how')?.textContent ?? '');
    await page.openPlace('Contents');
    await page.waitFor(() => /You are here/.test(document.querySelector('#toc-panel.open')?.innerText ?? ''), { message: 'Contents with the place' });
    await page.settled({ atLeast: 400 });
    const here = await page.evaluate(() => document.querySelector('#toc-panel.open')?.innerText.split('\n').find((line) => /pages? left|last page/i.test(line)) ?? '');
    const left = (text) => (/last page/i.test(text) ? 0 : Number(text.match(/([\d,]+) pages? left/)?.[1] ?? NaN));
    if (left(bar) !== left(here)) differ.push(`${count} paragraphs: the bar "${bar}", Contents "${here}"`);
    await page.close();
  }
  assert.deepEqual(differ, [], 'the bar and Contents agree on the pages left');
}

/**
 * A vertical book's title page on a phone stays inside the screen's columns, with "Start reading" whole (red team
 * 21 Dec, S-5: as wide as the screen, it began 16 px left of the columns, so the button's left end was cut off).
 */
export async function phoneVerticalTitlePageFitsTheColumns(ctx) {
  const page = await ctx.newPage({ width: 393, height: 659, sortFirst: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.japanese]);
  await waitForSetup(page);
  await answerSetup(page, 'New to');
  await page.waitFor(titlePage, { timeout: 20_000, message: 'the title page' });
  await page.settled({ quietMs: 300 });
  const box = await page.evaluate(`(() => {
    const tp = (${titlePage})();
    const scroller = window.__e2e.scroller().getBoundingClientRect();
    const button = tp.querySelector('.hl-title-page-start').getBoundingClientRect();
    return { left: scroller.left, right: scroller.right, buttonLeft: button.left, buttonRight: button.right };
  })()`);
  assert.ok(box.buttonLeft >= box.left && box.buttonRight <= box.right, `Start reading is inside the columns (${JSON.stringify(box)})`);
}

