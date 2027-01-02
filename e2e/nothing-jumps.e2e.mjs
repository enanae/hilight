/**
 * What the films of the most used actions showed to flash, jump or go missing for a moment (Ane, 29 Dec 2026: "still
 * quite glitchy ... make sure everything works smoothly"), each looked at in every frame that is drawn.
 */
import assert from 'node:assert/strict';
import { oneChooseCard } from './lib/choose-card.mjs';
import { frames, openBook, pause, PHONE } from './lib/drawn-frames.mjs';
import * as marked from './lib/marked-phrase.mjs';

const spread = (values) => Math.max(...values) - Math.min(...values);

/** Opens the word panel on a word at least `top` px down the screen. */
async function openWord(page, top) {
  const at = await page.evaluate((y) => window.__e2e.rect(window.__e2e.words().find((word) => word.getBoundingClientRect().top > y)), top);
  await page.click(at.x, at.y);
  await page.settled({ atLeast: 600 });
}

/** The definition and the lines under it come out from behind the buttons; the word over them is never behind anything. */
export async function phoneWordStaysInSightAsItsDefinitionArrives(ctx) {
  const page = await openBook(ctx, PHONE);
  await openWord(page, 250);
  // How far the word's line is under the panel's edge, and how much of its foot is cut off.
  const look = `() => { const panel = document.querySelector('.hl-popup[role=dialog]'); const moved = getComputedStyle(panel, '::before').transform; const line = panel.querySelector('.word-panel-low-line'); const cut = /inset\\((.*)\\)/.exec(getComputedStyle(line).clipPath)?.[1].split(' ') ?? ['0']; return { under: line.getBoundingClientRect().top - panel.getBoundingClientRect().top - (moved === 'none' ? 0 : new DOMMatrix(moved).m42), cut: parseFloat(cut[2] ?? cut[0]) }; }`;
  const { seen } = await frames(page, look, () =>
    page.evaluate(() => requestAnimationFrame(() => document.querySelector('.word-panel-low-line').insertAdjacentHTML('afterend', '<div class="word-panel-low-parts" style="height: 60px"></div>'))));
  assert.ok(spread(seen.map(({ under }) => under)) < 2, "the word's line goes with the edge");
  assert.ok(Math.max(...seen.map(({ cut }) => cut)) <= 0, 'and none of it is cut off');
}

/** The words after the open one are looked up ahead: when the dictionary has nothing for one ("Simbegwires"), its panel says so from the first picture. */
export async function phoneNoDefinitionIsSaidAtOnce(ctx) {
  const page = await openBook(ctx, PHONE);
  await openWord(page, 250);
  const press = (name) => page.clickButton(name, { within: '.hl-popup', partial: true });
  const look = `() => { const line = document.querySelector('.hl-popup[role=dialog] .word-panel-low-line'); return line && { word: line.querySelector('.word-panel-low-word').textContent, said: line.textContent.includes('No definition was found.') }; }`;
  const word = 'Simbegwires';
  const saidAtOnce = async (name) => {
    const { seen } = await frames(page, look, () => press(name));
    const pictures = seen.filter((picture) => picture.word === word);
    assert.ok(pictures.length > 0, `${name} goes to ${word}`);
    assert.ok(pictures.every((picture) => picture.said), `${name}: said from the first picture of ${word}`);
  };
  while (!(await page.evaluate(() => document.querySelector('.hl-popup .word-panel-low-word').textContent === 'traurig'))) {
    await press('Next word');
    await page.settled({ atLeast: 600 });
  }
  await saidAtOnce('Next word');
  await press('Next word');
  await page.settled({ atLeast: 600 });
  await saidAtOnce('Previous word');
}

/** A panel of the reader's own that shows the word's family, which some words have much of and some none. */
const WITH_FAMILY = {
  letters: 2,
  line: ['word', 'definition'].map((id) => ({ id, look: 'line' })),
  shown: ['family'],
  rows: [[{ id: 'levels', look: 'name' }], ['previous', 'next'].map((id) => ({ id, look: 'name' }))],
  more: { line: [], shown: [], rows: [] },
};

const WITH_FAMILY_STORED = `localStorage.setItem('hilight-word-panel', ${JSON.stringify(JSON.stringify({ all: { now: WITH_FAMILY } }))})`;

/** Whichever way the height goes, no picture shows the panel without its word: the Mac's film showed it empty for 0.2 s. */
export async function phoneWordStaysInSightFromWordToWord(ctx) {
  const page = await openBook(ctx, PHONE, WITH_FAMILY_STORED);
  await openWord(page, 250);
  const look = `() => { const panel = document.querySelector('.hl-popup[role=dialog]'); const word = panel.querySelector('.word-panel-low-word'); const { left, top, bottom, width } = word.getBoundingClientRect(); const isSeen = (y) => word.contains(document.elementFromPoint(left + width / 2, y)); return { height: panel.offsetHeight, word: word.textContent, whole: isSeen(top + 4) && isSeen(bottom - 4) }; }`;
  const heights = [];
  const gone = [];
  for (let i = 0; i < 12; i++) {
    const { seen } = await frames(page, look, () => page.clickButton('Next', { within: '.hl-popup', partial: true }));
    heights.push(seen.at(-1).height);
    gone.push(...seen.filter(({ whole }) => !whole).map(({ word }) => word));
  }
  const changes = heights.slice(1).map((height, i) => height - heights[i]);
  assert.ok(Math.max(...changes) > 30 && Math.min(...changes) < -30, `the panel got both higher and lower (${heights})`);
  assert.deepEqual([...new Set(gone)], [], 'the word is whole in every picture');
}

/** All of the first word's panel is there at once: its family came a moment later, and the panel grew twice. */
export async function phoneFirstWordIsShownWithItsFamily(ctx) {
  const page = await openBook(ctx, PHONE, WITH_FAMILY_STORED);
  const height = `() => document.querySelector('.hl-popup[role=dialog]')?.offsetHeight ?? null`;
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((word) => word.textContent === 'Vater' && word.getBoundingClientRect().top > 100)));
  const { seen } = await frames(page, height, () => page.click(at.x, at.y));
  assert.ok(await page.evaluate(() => document.querySelector('.own-panel-family') !== null), 'the word has a family');
  assert.equal(new Set(seen.filter((at) => at !== null)).size, 1, `one height from the first picture on (${[...new Set(seen)]})`);
}

/** English shows no articles, so its tables of forms were fetched only at the first word, and what its form adds came after it. */
export async function phoneFirstWordIsShownWithWhatItsFormAdds(ctx) {
  const page = await openBook(ctx, { ...PHONE, formTables: 'real' }, null, { language: 'en', chapter: 'Decision' });
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((word) => word.textContent === 'made' && word.getBoundingClientRect().top > 100)));
  const parts = `() => { const panel = document.querySelector('.hl-popup[role=dialog]'); return panel && panel.querySelector('.word-panel-low-parts') !== null; }`;
  const { seen } = await frames(page, parts, () => page.click(at.x, at.y));
  assert.deepEqual([...new Set(seen.filter((there) => there !== null))], [true], 'the row is there in every picture of the panel');
}

async function comesInUnderItsOwnTitle(page) {
  // The title that stands still over the page while it slides up: its own, or the list's, drawn as a copy.
  const look = `() => document.querySelector('.card-band')?.textContent.trim() ?? null`;
  const { seen } = await frames(page, look, () => page.clickButton('Open in Vocabulary', { within: '.hl-popup' }));
  assert.equal(await page.evaluate(() => document.querySelector('.vt-word-top') !== null), true, 'the page is open');
  const titles = seen.filter((title) => title !== null);
  assert.deepEqual(titles.filter((title) => title.startsWith('Vocabulary')), [], 'the title of the list is never shown over it');
  assert.equal(titles.at(-1), await page.evaluate(() => document.querySelector('.vt-word-top').textContent.trim()), 'and it says the definition once that is known');
}

export async function phoneWordPageComesInUnderItsOwnTitle(ctx) {
  const page = await openBook(ctx, PHONE);
  await openWord(page, 250);
  await comesInUnderItsOwnTitle(page);
}

export async function phonePhrasePageComesInUnderItsOwnTitle(ctx) {
  const page = await marked.openBook(ctx, marked.TRANSLATOR, PHONE);
  await marked.markPattern(page);
  await marked.openWord(page, 'volvió');
  await page.settled({ atLeast: 600 });
  await comesInUnderItsOwnTitle(page);
}

/** Vocabulary goes down off the word panel: the page stood without it for a moment on the iPhone, and then it popped up. */
export async function phoneWordPageClosesOffTheWordPanel(ctx) {
  const page = await openBook(ctx, PHONE);
  await openWord(page, 250);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.settled({ atLeast: 600 });
  // A press goes through Vocabulary as it goes down, so what lies on top is read from the order they are drawn in.
  const look = `() => { const [place, panel] = ['#vocab-panel', '.hl-popup'].map((part) => document.querySelector(part)); const level = (part) => Number(getComputedStyle(part).zIndex); return { closed: !place.matches('.open'), moving: place.matches('.card-moving'), panel: panel !== null, under: panel !== null && level(panel) < level(place) }; }`;
  const { seen } = await frames(page, look, () => page.key('Escape'));
  const closing = seen.filter(({ closed }) => closed);
  assert.ok(closing.every(({ panel }) => panel), 'the word panel is there from the first picture');
  assert.deepEqual([...new Set(closing.map(({ moving, under }) => `${moving} ${under}`))], ['true true', 'false false'], 'Vocabulary lies over it until it has gone down');
}

/** The buttons under a marked phrase stay under the finger when one of them opens more above them. */
export async function phoneButtonsOfAMarkedPhraseStay(ctx) {
  const page = await marked.openBook(ctx, marked.TRANSLATOR, PHONE);
  await marked.markPattern(page);
  await marked.openWord(page, 'volvió');
  await page.settled({ atLeast: 600 });
  const look = `() => { const row = document.querySelector('.marked-phrase-buttons'); return Math.round(row.getBoundingClientRect().top) + ' ' + getComputedStyle(row).clipPath; }`;
  const height = () => page.evaluate(() => document.querySelector('.hl-popup').offsetHeight);
  const before = await height();
  const { seen } = await frames(page, look, () => page.clickButton('Translate the sentence', { within: '.hl-popup', partial: true }));
  assert.ok((await height()) > before, 'the panel got higher');
  assert.equal(new Set(seen).size, 1, `the row of buttons is never moved or cut (${[...new Set(seen)]})`);
}

/** Marks the first words of the page as being learned, so that there is something to practise. */
async function learnSomeWords(page) {
  await openWord(page, 250);
  for (let i = 0; i < 5; i++) {
    await page.key('2');
    await pause(150);
    await page.clickButton('Next word', { within: '.hl-popup', partial: true });
    await pause(250);
  }
  await page.key('Escape');
  await page.settled({ atLeast: 300 });
}

/** Every card asks the reader to remember: whether one can offer definitions to pick from depends on the words of the round. */
const CARDS_TO_REMEMBER = "localStorage.setItem('hilight-practice-start-steps', JSON.stringify({ 1: 1 }))";

export async function phonePracticeStandsStill(ctx) {
  const page = await openBook(ctx, PHONE, CARDS_TO_REMEMBER);
  await learnSomeWords(page);
  const rows = `() => { const start = document.querySelector('.practice-content'); return start && getComputedStyle(start).opacity !== '0' ? { rows: start.querySelectorAll('.practice-source').length, moving: start.matches('.card-moving') } : null; }`;
  const { seen } = await frames(page, rows, () => page.openPlace('Practice'));
  const start = seen.filter((picture) => picture !== null);
  const counts = new Set(start.map((picture) => picture.rows));
  assert.ok(counts.size === 1 && !counts.has(0), `Practice comes in with all its rows (${[...counts]} rows)`);
  assert.ok(start[0].moving, 'it slides up from the first picture it is seen in');

  const waits = `() => document.querySelector('.practice-choices-waiting') !== null`;
  const { seen: waiting } = await frames(page, waits, () => page.clickButton('Warm up with', { partial: true }));
  assert.ok(!waiting.includes(true), 'the first card is shown once it is known what it asks');
  await page.waitFor(() => document.querySelector('.practice-show'));
  await page.settled({ atLeast: 300 });
  // Where the word of each card stands, by the word.
  const wordAt = `() => { const word = document.querySelector('.practice-word'); return word && [word.textContent, Math.round(word.getBoundingClientRect().top)]; }`;
  const { seen: places } = await frames(page, wordAt, async () => {
    await page.key(' ');
    await pause(300);
    await page.key('2');
  });
  const byWord = Map.groupBy(places.filter(Boolean), ([word]) => word);
  assert.ok(byWord.size > 1, 'the next card has come');
  for (const [word, at] of byWord) assert.ok(spread(at.map(([, top]) => top)) < 2, `"${word}" stays where it is first shown`);
}

export async function phoneTheRightAnswerHasItsColoursAtOnce(ctx) {
  const page = await ctx.newPage({ ...PHONE, formTables: 'real' });
  await oneChooseCard(page, ctx);
  await page.settled({ atLeast: 300 });
  const rightAnswer = `() => { const right = document.querySelector('.practice-choice.right'); return right && getComputedStyle(right).color + getComputedStyle(right).backgroundColor; }`;
  const { seen: looks } = await frames(page, rightAnswer, () => page.key('1'));
  assert.equal(new Set(looks.filter(Boolean)).size, 1, 'the right answer has its colours at once, so that its words are never lost in them');
}

/** With the word looked at last far down the list, and a button over it: both were seen to jump on 30 Dec 2026. */
export async function phoneVocabularyComesAndGoesAsOnePage(ctx) {
  const page = await openBook(ctx, PHONE);
  await openWord(page, 250);
  for (let i = 0; i < 14; i++) {
    await page.key('2');
    await pause(150);
    await page.clickButton('Next word', { within: '.hl-popup', partial: true });
    await pause(250);
  }
  await page.key('Escape');
  await page.settled({ atLeast: 300 });
  const first = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((word) => word.dataset.level === '1')));
  await page.click(first.x, first.y);
  await page.settled({ atLeast: 600 });
  await page.key('Escape');
  await page.settled({ atLeast: 300 });
  // How far down the list is scrolled, and where a row stands on the page, whichever way the page itself moves.
  const look = `() => { const list = document.querySelector('#vocab-panel .vocab-scroll'); const row = list?.querySelector('.vb-row'); const page = row && getComputedStyle(document.querySelector('#vocab-panel')); return page && page.opacity !== '0' && page.visibility === 'visible' ? Math.round(row.getBoundingClientRect().top - list.getBoundingClientRect().top) : null; }`;
  const standsStill = async (what, action) => {
    const { seen } = await frames(page, look, action);
    const places = new Set(seen.filter((place) => place !== null));
    assert.equal(places.size, 1, `the list stands still on its page while Vocabulary ${what} (${[...places]})`);
  };
  await standsStill('comes in', () => page.openPlace('Vocabulary'));
  await standsStill('goes out', () => page.key('Escape'));
  await standsStill('comes in again', () => page.openPlace('Vocabulary'));
  // As soon as the book is opened, so that its words are still being read.
  await page.reload();
  await page.waitFor(() => window.__e2e.words().length > 0, { message: 'the book opened again' });
  await standsStill('comes in while the book is read', () => page.openPlace('Vocabulary'));
}

/** Vocabulary, open on a few words being learned, which it offers to practise. */
async function vocabularyWithARound(page) {
  await openWord(page, 250);
  for (let i = 0; i < 6; i++) {
    await page.key('2');
    await pause(150);
    await page.clickButton('Next word', { within: '.hl-popup', partial: true });
    await pause(250);
  }
  await page.key('Escape');
  await page.openPlace('Vocabulary');
  await page.settled({ atLeast: 600 });
}

/** Practice opened on a round: first seen with its whole first card, also after the empty frame that stands there while its code is fetched (the iPhone's films of 30 Dec showed an empty page, half a card and the whole one). */
export async function phoneARoundOpensOnItsWholeFirstCard(ctx) {
  const page = await openBook(ctx, PHONE);
  await vocabularyWithARound(page);
  const look = `() => { const place = document.querySelector('.practice-content'); const body = place?.querySelector('.frame-body'); if (!body?.querySelector('.practice') || getComputedStyle(place).opacity === '0' || getComputedStyle(body).opacity === '0') return null; return { word: body.querySelector('.practice-word') !== null, waits: body.querySelector('.practice-choices-waiting') !== null, start: place.textContent.includes('Choose words') }; }`;
  for (const when of ['opened', 'opened after a reload']) {
    const { seen } = await frames(page, look, () => page.clickButton('Practise ', { within: '#vocab-panel', partial: true }));
    const pictures = seen.filter(Boolean);
    assert.ok(pictures.length > 0, `${when}: Practice is seen`);
    assert.deepEqual(pictures.find(({ word, waits, start }) => !word || waits || start), undefined, `${when}: no picture without the whole card`);
    await page.reload();
    await page.waitFor(() => window.__e2e.words().length > 0, { message: 'the book opened again' });
    await page.openPlace('Vocabulary');
    await page.waitFor(() => document.querySelector('#vocab-panel .vt-practise'), { message: 'the round in Vocabulary' });
    await page.settled({ atLeast: 600 });
  }
}

/** The definitions this phone keeps are there from the first picture of Vocabulary: they used to come in half a second late, and German nouns were looked up anew each time. */
export async function phoneVocabularyComesInWithItsDefinitions(ctx) {
  const page = await openBook(ctx, PHONE);
  await openWord(page, 300);
  const marked = new Set();
  for (let words = 0; words < 8; words++) {
    await page.waitFor(() => document.querySelector('.hl-popup .word-panel-low-gloss')?.textContent, { message: 'a definition' });
    await page.key('2');
    marked.add(await page.evaluate(() => document.querySelector('.hl-popup .word-panel-low-word').textContent));
    await page.clickButton('Next word', { within: '.hl-popup', partial: true });
    await page.settled({ atLeast: 300 });
  }
  assert.ok([...marked].some((word) => /^\p{Lu}/u.test(word)), `a noun is among them (${[...marked]})`);
  await page.key('Escape');
  await page.settled({ atLeast: 600 });
  await page.openPlace('Vocabulary');
  // The rows in sight once the list is shown, and those of them that say what their word means.
  const look = `() => { const rows = [...document.querySelectorAll('#vocab-panel:not(.not-ready) .vb-row')].filter((row) => row.getBoundingClientRect().top < innerHeight); return { rows: rows.length, defined: rows.filter((row) => row.querySelector('.vb-row-gloss').textContent).length }; }`;
  await page.waitFor(() => { const rows = [...document.querySelectorAll('#vocab-panel .vb-row-gloss')]; return rows.length > 0 && rows.every((gloss) => gloss.textContent); }, { message: 'every definition' });
  await page.reload();
  await page.waitFor(() => window.__e2e.words().length > 0);
  const { seen } = await frames(page, look, () => page.openPlace('Vocabulary'));
  const withRows = seen.filter(({ rows }) => rows > 0);
  assert.ok(withRows.length > 0, 'Vocabulary comes in with words');
  assert.deepEqual(withRows.filter(({ rows, defined }) => defined < rows), [], 'no picture has a word without its definition');
}

/** Back from a word's page, its row has no frame: the keyboard's blue one showed round it for a picture after a tap. */
export async function phoneNoFrameRoundTheRowComeBackTo(ctx) {
  const page = await openBook(ctx, PHONE);
  await openWord(page, 300);
  await page.key('2');
  await page.clickButton('Next word', { within: '.hl-popup', partial: true });
  await page.openPlace('Vocabulary');
  await page.settled({ atLeast: 600 });
  const row = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row-btn')));
  await page.click(row.x, row.y);
  await page.waitFor(() => document.querySelector('#vocab-panel .frame-back'), { message: "the word's page" });
  await page.settled({ atLeast: 600 });
  const back = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .frame-back')));
  const look = `() => [...document.querySelectorAll('#vocab-panel .vb-row-btn, #vocab-panel .frame-back')].map((button) => getComputedStyle(button)).filter(({ outlineStyle, outlineColor }) => outlineStyle !== 'none' && outlineColor !== 'rgba(0, 0, 0, 0)').length`;
  const { seen } = await frames(page, look, () => page.click(back.x, back.y));
  assert.ok(await page.evaluate(() => document.activeElement.matches('.vb-row-btn')), 'the row has the focus');
  assert.deepEqual([...new Set(seen)], [0], 'and no frame, in any picture');
}

/** A book opened from the list of books comes up over the list: both moved the book's page, whose text was in place before its bottom bar, with Home's buttons between them (2 Jan 2027). */
export async function phoneBookComesUpOverTheListOfBooks(ctx) {
  const page = await openBook(ctx, PHONE);
  await page.waitForBookKept();
  await page.openDesk();
  await page.clickButton('Home', { within: '#desk' });
  await page.settled({ atLeast: 800 });
  await page.clickButton('See all books');
  await page.settled({ atLeast: 800 });
  const look = `() => { const box = (part) => document.querySelector(part)?.getBoundingClientRect(); const text = box('.reader-area.open > .reader-content-area'); return { list: box('.home-books')?.top ?? null, gap: text ? Math.round(box('.reader-area > .footline').top - text.bottom) : 0, text: text?.top ?? innerHeight }; }`;
  const { seen } = await frames(page, look, () => page.evaluate(() => document.querySelector('.home-books .start-recent-open').click()));
  const rest = seen.at(-1);
  assert.ok(seen.some(({ text, list }) => list !== null && text > rest.text + 50 && text < 800), 'the book is seen coming while the list is there');
  assert.deepEqual([...new Set(seen.map(({ list }) => list))], [0, null], 'the list stands still, and goes once');
  assert.ok(seen.every(({ text, list }) => list !== null || text === rest.text), 'when the book covers it');
  assert.deepEqual([...new Set(seen.map(({ gap }) => gap))], [rest.gap], 'the text and the bar under it come as one page');
}

/** Practice started in Vocabulary comes up over it and goes back down off it: Vocabulary stands still under it (the iPhone's films of 30 Dec showed it slide, and the page under both). */
export async function phoneVocabularyStandsStillUnderPractice(ctx) {
  const page = await openBook(ctx, PHONE);
  await vocabularyWithARound(page);
  const look = `() => { const list = document.querySelector('#vocab-panel'); const drawn = getComputedStyle(list); const place = document.querySelector('.modal[open]:not(.leaving)'); return { covered: Boolean(place && !place.matches('.card-moving, .not-ready')), going: document.querySelector('.modal.leaving') !== null, list: drawn.opacity !== '0' && drawn.visibility === 'visible' ? Math.round(list.getBoundingClientRect().top) : null }; }`;
  const standsStill = (seen, when) => assert.deepEqual([...new Set(seen.filter(({ covered }) => !covered).map(({ list }) => list))], [0], `Vocabulary stands still as Practice ${when}`);
  const opened = await frames(page, look, () => page.clickButton('Practise ', { within: '#vocab-panel', partial: true }));
  standsStill(opened.seen, 'comes up');
  assert.deepEqual(opened.seen.at(-1), { covered: true, going: false, list: null }, 'Vocabulary is closed under it');
  const closed = await frames(page, look, () => page.clickButton('Close', { within: '.modal[open]' }));
  assert.ok(closed.seen.some(({ going }) => going), 'Practice is seen going');
  standsStill(closed.seen, 'goes down');
}

/** What the menu opens comes up over the menu, never over the bare page (the iPhone's films of 30 Dec showed the page for 4 pictures). */
export async function phoneMenuStandsUntilWhatItOpensCoversIt(ctx) {
  const page = await openBook(ctx, PHONE);
  const look = `() => { const menu = document.querySelector('.tools-menu')?.getBoundingClientRect(); const tops = [...document.querySelectorAll('.modal[open]:not(.leaving) .frame-body, .toc-panel.open, .text-sheet.open')].map((box) => box.getBoundingClientRect().top); return { menu: menu ? Math.round(menu.top) : null, over: Math.round(Math.min(...tops, innerHeight)) }; }`;
  for (const place of ['Sort words', 'Practice', 'Contents', 'Settings', 'Text']) {
    await page.clickButton('Menu');
    await page.settled({ atLeast: 400 });
    const { menu } = await page.evaluate(`(${look})()`);
    const { seen } = await frames(page, look, () => page.clickButton(place, { within: '.tools-menu' }));
    const bare = seen.filter((picture) => picture.menu === null && picture.over > menu);
    assert.equal(bare.length, 0, `${place}: ${bare.length} pictures of the bare page`);
    assert.equal(seen.at(-1).menu, null, `${place}: the menu is gone under it`);
    await page.key('Escape');
    await page.settled({ atLeast: 600 });
  }
}

/** Undo in Sort: the card is there at once, so that the next card's text never shows through the text that comes back. */
export async function phoneUndoInSortCoversTheNextCard(ctx) {
  const page = await openBook(ctx, PHONE);
  await page.openPlace('Sort words');
  await page.settled({ atLeast: 600 });
  await page.clickButton('Sort ', { partial: true, within: '.sort' });
  await page.settled({ atLeast: 600 });
  await page.clickButton('Learning', { within: '.sort-band, .sort-beside' });
  await page.settled({ atLeast: 600 });
  const look = `() => [...document.querySelectorAll('.sort-card:not(.under)')].map((card) => ({ back: card.classList.contains('came-back'), card: +getComputedStyle(card).opacity, text: +getComputedStyle(card.querySelector('.sort-card-text')).opacity }))`;
  const undone = (await frames(page, look, () => page.clickButton('Undo', { partial: true }))).seen.flat().filter((card) => card.back);
  assert.ok(undone.length > 0 && undone.every(({ card }) => card === 1), 'the card that comes back is whole from the first picture');
  assert.ok(undone.some(({ text }) => text < 1), 'and its text fades in');
  const closing = (await frames(page, look, () => page.key('Escape'))).seen.flat();
  assert.ok(closing.every(({ card, text }) => card === 1 && text === 1), 'nothing fades in again as Sort closes');
}
