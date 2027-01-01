/**
 * Sort (stories SP2 to SP8): the desk's Sort opens the start screen; a sort goes through its cards to its
 * end, each word saved as it is given a level; Undo goes back one word; Close keeps a sort half done for Carry on; "Undo this sort"
 * puts every word back.
 */
import assert from 'node:assert/strict';
import { escapedCards } from './lib/escaped-cards.mjs';
import { LAPTOP, openFullReader, openPlace } from './lib/full-reader.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

/** Where the levels are on a card of Sort. */
const LEVELS = { within: '.sort-band, .sort-beside' };

const PHONE = {};
/** A screenshot for the mockup check, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openSpanish(ctx, size = PHONE) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

const cardWord = (page) => page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent ?? null);
const text = (page) => page.evaluate(() => document.querySelector('.sort')?.innerText ?? '');
const onScreen = (page, words, message) => page.waitFor((w) => w.every((x) => document.querySelector('.sort')?.innerText.includes(x)), { message }, words);

async function openSort(page) {
  await page.openPlace('Sort words');
  // "Before you read" is chosen first at a book's start (SF1): it has no How many row, rounds being 20.
  await onScreen(page, ['Which words', 'Most common in this book'], 'the start screen');
}

/** The pressed button's centre, to check that the next word leaves it where it was. */
const centre = (page, name) => page.buttonCenter(name);

export async function phoneSortGoesFromPassToEnd(ctx) {
  const page = await openSpanish(ctx);
  await openSort(page);
  await shot(page, 'sort-start');
  // At the book's start: Before you read, and Coming up; at most 5 words.
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('5');
  await page.clickButton('Sort 5 words');
  await onScreen(page, ['Show the definition'], 'the first card');
  await shot(page, 'sort-pass');
  const first = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);

  // No word was answered yet, so no line stands over the card (Ane, 28 Dec 2026: "weird blank space here").
  assert.equal(await page.evaluate(() => document.querySelector('.sort-last')), null, 'no line for a word before the first answer');
  const before = await centre(page, 'Known');
  await page.clickButton('Known', LEVELS);
  await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent !== w, { message: 'the next word at once' }, first);
  assert.deepEqual(await centre(page, 'Known'), before, 'the pressed button stays where it was');
  // The word just answered stands above the next card, wearing its level.
  assert.equal(await page.evaluate(() => document.querySelector('.sort-last .panel-word[data-level="2"]')?.textContent), first, 'the last word above the card, Known');
  // Undo, at the end of the title row, names the word it takes back (GR3).
  assert.equal(await page.evaluate(() => document.querySelector('.frame-head .sort-undo')?.textContent.replace(/Z$/, '').trim()), `Undo ${first}`, 'Undo names the last word');

  // Undo goes back to the first word.
  await page.clickButton('Undo', { partial: true });
  await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent === w, { message: 'the first word again' }, first);
  await page.waitFor(() => !document.querySelector('.sort-card:not(.under) .sort-sentence [data-level="2"]'), { message: 'the word without the level that was taken back' });

  // "Show the definition" stands above the levels: pressed, it stays under the finger and hides the definition again.
  const show = await centre(page, 'Show the definition');
  await page.clickButton('Show the definition');
  await page.waitFor(() => document.querySelector('.sort-word + .sort-definition'), { message: 'the definition beside the word' });
  assert.deepEqual(await centre(page, 'Hide the definition'), show, 'the button stays where it was pressed');
  await page.clickButton('Hide the definition');
  await page.waitFor(() => !document.querySelector('.sort-definition'), { message: 'the definition hidden' });
  await page.clickButton('Show the definition');
  await page.waitFor(() => document.querySelector('.sort-definition'), { message: 'the definition again' });
  assert.deepEqual(await centre(page, 'Known'), before, 'the levels stay where they were');
  await shot(page, 'sort-definition');
  await page.clickButton('Learning', LEVELS);
  await page.waitFor(() => !document.querySelector('.sort-definition'), { message: 'the next card, without its definition' });
  assert.deepEqual(await centre(page, 'Known'), before, 'and on the next card');
  // The word above the card answers as on the page (rule 1): held, its strip opens, and the level chosen is its level.
  const last = await page.evaluate(() => window.__e2e.rect(document.querySelector('.sort-last .panel-word')));
  await page.longPress(last.x, last.y);
  await page.waitFor(() => document.querySelector('.level-ring'), { message: 'the level strip over the last word' });
  await page.clickButton('Known', { within: '.level-ring' });
  await page.waitFor(() => document.querySelector('.sort-last .panel-word[data-level="2"]'), { message: 'the last word is Known now' });
  assert.equal(await page.evaluate(() => document.querySelector('.sort-last-level').textContent), 'Known', 'and the name beside it says so');
  const learning = await cardWord(page);
  await page.clickButton('Learning', LEVELS);
  for (const name of ['Unknown', 'Known']) await page.clickButton(name, LEVELS);
  await page.clickButton('Ignore');

  await onScreen(page, ['5 words sorted', 'Tap a word to change it.', 'Back to the book', 'Undo this round'], 'the end');
  await shot(page, 'sort-end');
  const end = await text(page);
  const row = await page.evaluate((w) => [...document.querySelectorAll('.sort-end-row')].find((r) => r.innerText.includes(w))?.innerText ?? '', learning);
  assert.match(row, /Learning/, `${learning} wears the level chosen on its card`);
  assert.match(end, /Ignored/);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.sort-end-definition').length), 5, 'a definition beside each word');

  // Undo this sort asks once more, then puts every word back and returns to the start. It is the end page's last
  // button: since the phone's full pages (PR 1000) it opens under the Close bar, and a reader scrolls it up first.
  await page.clickButton('Undo this round', { reveal: true });
  await page.clickButton('Press again to undo these 5', { reveal: true });
  await onScreen(page, ['Which words'], 'the start screen after undoing the sort');
  await page.close();
}

export async function phoneSortClosedHalfDoneCarriesOn(ctx) {
  const page = await openSpanish(ctx);
  await openSort(page);
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('5');
  await page.clickButton('Sort 5 words');
  await onScreen(page, ['Show the definition'], 'the first card');
  const known = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent ?? null);
  await page.clickButton('Known', LEVELS);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.sort'), { message: 'Sort closed' });
  // The word answered before closing is saved, not lost (R18, Q2).
  await page.waitFor((w) => window.__e2e.words().some((s) => s.textContent.toLowerCase() === w.toLowerCase() && s.dataset.level === '2'), { message: `${known} saved as Known` }, known);
  await openSort(page);
  await onScreen(page, ['You stopped with 4 words left.', 'Carry on'], 'the sort left half done');
  await page.clickButton('Carry on');
  await onScreen(page, ['Show the definition'], 'back in the pass');
  assert.equal(await page.evaluate(() => document.querySelector('.sort-last .panel-word')?.textContent), known, 'the word answered before is there, to go back to');
  // The end lists the word answered before Sort was closed too.
  for (let i = 0; i < 4; i++) await page.clickButton('Known', LEVELS);
  await onScreen(page, ['5 words sorted'], 'the end');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.sort-end-row').length), 5, 'all the words of the sort');
  await page.close();
}

const DESKTOP = { width: 1280, height: 800, mobile: false };

/** On a computer Sort opens in the column beside the book, as Practice does; its screens in light, sepia and dark. */
export async function desktopSortOpensBesideTheBook(ctx) {
  for (const theme of ['light', 'sepia', 'dark']) {
    const page = await ctx.newPage(DESKTOP);
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}); } catch {}` });
    await page.goto(ctx.appUrl);
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
    await page.openBook(ctx.books.spanish);
    await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
    await openSort(page);
    assert.ok(await page.evaluate(() => document.querySelector('#practice-column .sort')), 'Sort is in the column');
    await shot(page, `sort-desktop-${theme}-start`);
    await page.clickButton('In the next pages', { partial: true });
    await page.clickButton('Sort 5 words');
    await onScreen(page, ['Show the definition'], 'the first card');
    // The band beside the list draws no card over what is beside it (design check, 17 Dec: the band's card escaped it
    // and hid the word, the sentence and the list).
    assert.deepEqual(await page.evaluate(escapedCards, '.sort-column'), [], 'no card drawn outside its own element');
    await shot(page, `sort-desktop-${theme}-pass`);
    for (let i = 0; i < 5; i++) await page.clickButton(i % 2 ? 'Unknown' : 'Known', LEVELS);
    await onScreen(page, ['5 words sorted'], 'the end');
    await shot(page, `sort-desktop-${theme}-end`);
    await page.close();
  }
}

/** The book's names, which it uses more than most words, are not among the first words to sort (walkthrough, 29 Dec 2026: 3 of 12 cards were names). */
export async function desktopSortOffersWordsBeforeNames(ctx) {
  const page = await ctx.newPage(DESKTOP);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await openSort(page);
  await page.clickButton('Most common in this book', { partial: true });
  await page.clickButton('Sort 20 words', { partial: true });
  await page.waitFor(() => document.querySelector('.sort-list'), { message: 'the words of the round' });
  const words = await page.evaluate(() => [...document.querySelectorAll('.sort-list-word')].map((word) => word.textContent));
  assert.equal(words.length, 20);
  assert.deepEqual(words.filter((word) => /^(marta|tomás)$/i.test(word)), [], words.join(', '));
  await page.close();
}

/** The px between the card's lower edge and the levels. */
const roomUnderCard = (page) => page.evaluate(() => document.querySelector('.level-band-row').getBoundingClientRect().top - document.querySelector('.sort-card:not(.under)').getBoundingClientRect().bottom);

/**
 * Beside the list on a computer the levels stand right under the card, with no empty room between them (Ane, 28 Dec), and
 * stay there for every word of the sort, also when a later word's sentence takes more lines than the first's (R21,
 * daniel-6: the answers moved from 317 to 342 px), and when the definition is shown, which comes beside the word.
 */
export async function desktopSortAnswersStayPutFromTheFirstWord(ctx) {
  // The well-used reader in the full-size book, whose next pages' sentences differ in length (the R21 rig's).
  const page = await openFullReader(ctx, LAPTOP);
  await openPlace(page, 'Sort words', '.sort-column[open]');
  // The pages of a full-size book are read first.
  await page.clickButton('In the next pages', { partial: true, timeout: 20_000 });
  await page.clickButton('20');
  await page.clickButton('Sort 20 words');
  await onScreen(page, ['Show the definition'], 'the first card');
  assert.ok(await page.evaluate(() => document.querySelector('.sort-list')), 'the list beside the card');
  const where = await centre(page, 'Known');
  assert.ok((await roomUnderCard(page)) <= 24, 'no empty room between the card and the levels');
  await page.clickButton('Show the definition', { partial: true });
  await page.waitFor(() => document.querySelector('.sort-word + .sort-definition'), { message: 'the definition beside the word' });
  assert.equal(await page.evaluate(() => document.querySelector('.sort-show')), null, 'in the place of its button');
  const lines = new Set();
  for (let i = 0; i < 19; i++) {
    const word = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
    lines.add(await page.evaluate(() => {
      const s = document.querySelector('.sort-card:not(.under) .sort-sentence');
      return s ? Math.round(s.getBoundingClientRect().height / parseFloat(getComputedStyle(s).lineHeight)) : 0;
    }));
    assert.deepEqual(await centre(page, 'Known'), where, `Known in the same place for "${word}"`);
    await page.clickButton('Known', LEVELS);
    await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent !== w, { message: 'the next word' }, word);
  }
  assert.ok(lines.size > 1, `sentences of different lengths were shown (${[...lines]} lines)`);
  await page.close();
}

/**
 * On an iPad held upright (820 px) Sort's column has no room for the list beside the card: the card is alone, as wide
 * as the column, and its answers stay right under the card from word to word (R21, stefan-1 and stefan-2: the card was
 * a strip 70 px wide, one letter a line, and the answers moved with each word).
 */
export async function tabletUprightSortCardHasTheColumnsWidth(ctx) {
  const page = await openSpanish(ctx, { width: 820, height: 1180, mobile: true });
  await openSort(page);
  assert.ok(await page.evaluate(() => document.querySelector('#practice-column .sort')), 'Sort is in the column beside the book');
  // At the book's start a sort is 20 words, with no How many row.
  await page.clickButton('Most common in this book', { partial: true });
  await page.clickButton('Sort 20 words');
  await onScreen(page, ['Show the definition'], 'the first card');
  assert.equal(await page.evaluate(() => document.querySelector('.sort-list')), null, 'no list beside the card');
  const sizes = await page.evaluate(() => ({
    card: document.querySelector('.sort-card:not(.under)').getBoundingClientRect().width,
    column: document.querySelector('#practice-column').getBoundingClientRect().width,
  }));
  assert.ok(sizes.card > sizes.column - 80, `the card takes the column's width (${Math.round(sizes.card)} of ${Math.round(sizes.column)} px)`);
  // Ignore was cut in half at the column's foot: the buttons reached 16 px below the page (first-impression interviews, 24 Dec).
  const foot = await page.evaluate(() => ({
    ignore: [...document.querySelectorAll('.sort-beside button')].find((b) => b.textContent.startsWith('Ignore')).getBoundingClientRect().bottom,
    page: document.querySelector('#practice-column .modal-body').getBoundingClientRect().bottom,
  }));
  assert.ok(foot.ignore < foot.page, `Ignore is whole, above the column's foot (${Math.round(foot.ignore)} of ${Math.round(foot.page)} px)`);
  const where = await centre(page, 'Known');
  assert.ok((await roomUnderCard(page)) <= 24, 'no empty room between the card and the levels');
  for (let i = 0; i < 8; i++) {
    const word = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
    assert.deepEqual(await centre(page, 'Known'), where, `Known in the same place for "${word}"`);
    await page.clickButton(i % 2 ? 'Unknown' : 'Known', LEVELS);
    await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent !== w, { message: 'the next word' }, word);
  }
  await page.close();
}

/** On a computer Sort opens 640 px wide, and its edge drags it narrower (to 480 px) or wider (to 960 px, the book keeping 360). */
export async function desktopSortHasAModestWidthAndItsEdgeDrags(ctx) {
  const page = await ctx.newPage({ width: 1440, height: 900, mobile: false });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await openSort(page);
  await page.settled({ atLeast: 300 });
  const width = () => page.evaluate(() => Math.round(document.querySelector('#practice-column').getBoundingClientRect().width));
  assert.equal(await width(), 640, 'Sort opens 40rem wide');
  const drag = async (dx) => {
    const { x, y } = await page.evaluate(() => window.__e2e.rect(document.querySelector('#practice-column .panel-resizer')));
    await page.mouse('mouseMoved', x, y);
    await page.mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 8; i++) await page.mouse('mouseMoved', x + (dx * i) / 8, y, { button: 'left', buttons: 1 });
    await page.mouse('mouseReleased', x + dx, y, { button: 'left', buttons: 0, clickCount: 1 });
    await page.settled({ atLeast: 300 });
  };
  await drag(100);
  assert.equal(await width(), 540, 'dragged narrower than its own width');
  await drag(1000);
  assert.equal(await width(), 480, 'no narrower than 30rem');
  await drag(-1000);
  assert.equal(await width(), 960, 'no wider than 60rem');
  await page.close();
}

/** Mark the rest known offers Check them one by one beside it, then says that the words can still be checked, with a button for it; Sort then offers "Marked known in one go" (SP9). */
export async function phoneMarkTheRestLeavesANoteForSort(ctx) {
  const page = await openSpanish(ctx);
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn'), { message: 'Mark them Known' });
  assert.ok(await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-sort')?.textContent.trim() === 'Check them one by one'), 'Check them one by one beside Mark them Known');
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-btn').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-yes'), { message: 'Mark Known' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-yes').click());
  // What was done, with Undo, until the next step (round A, MA4); after it, the note of where to look.
  await page.waitFor(() => /^Marked [\d,]+ words? Known/.test(window.__e2e.root().querySelector('.hl-mark-rest-done')?.textContent ?? ''), { message: 'what was marked, in the card', timeout: 10_000 });
  // Read first: a press within half a second of a message leaves it up (message-steps.ts, READ_BEFORE_STEP_MS).
  await page.settled({ atLeast: 600 });
  await openSort(page);
  await page.waitFor(() => /You can still check these [\d,]+ words one by one\./.test(window.__e2e.root().textContent), { message: 'the words can still be checked', timeout: 10_000 });
  await shot(page, 'sort-chapter-marked');
  await onScreen(page, ['Marked Known all at once'], 'the source of the marked words');
  // "Check them" under that line opens Sort on those words only.
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.sort'), { message: 'Sort closed' });
  await page.evaluate(() => [...window.__e2e.root().querySelectorAll('button')].find((b) => b.textContent.trim() === 'Check them').click());
  // Two steps, so that a failure says whether Sort never opened or opened on other words (it failed once on GitHub,
  // 25 Dec 2026, and "false" told neither). Sort is drawn once its words are read, so what it first shows stays.
  await page.waitFor(() => document.querySelector('.sort'), { message: 'Sort opened by "Check them"' });
  const sources = await page.evaluate(() => [...document.querySelectorAll('.sort-sources button')].map((b) => b.querySelector('.cell-label')?.textContent ?? b.textContent.trim()));
  assert.deepEqual(sources, ['Marked Known all at once'], 'Sort on the marked words only');
  await page.close();
}

/**
 * The same on a device whose next frame is late: the marks were then saved before the diary had noted them, which filed
 * them as marked one by one, and "Check them" opened Sort with no words (once on GitHub, 25 Dec 2026).
 */
export async function phoneCheckThemHasTheWordsWhenFramesAreLate(ctx) {
  const page = await openSpanish(ctx);
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn'), { message: 'Mark them Known' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-btn').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-yes'), { message: 'Mark Known' });
  await page.evaluate(() => {
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (draw) => setTimeout(() => frame(draw), 700);
    window.__e2e.root().querySelector('.hl-mark-rest-yes').click();
  });
  await page.waitFor(() => /^Marked [\d,]+ words? Known/.test(window.__e2e.root().querySelector('.hl-mark-rest-done')?.textContent ?? ''), { message: 'what was marked', timeout: 10_000 });
  await page.settled({ atLeast: 1500 });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest .hl-message-close').click());
  await page.waitFor(() => [...window.__e2e.root().querySelectorAll('button')].some((b) => b.textContent.trim() === 'Check them'), { message: '"Check them"' });
  await page.evaluate(() => [...window.__e2e.root().querySelectorAll('button')].find((b) => b.textContent.trim() === 'Check them').click());
  await page.waitFor(() => document.querySelector('.sort'), { message: 'Sort open' });
  const sources = await page.evaluate(() => [...document.querySelectorAll('.sort-sources button')].map((b) => b.querySelector('.cell-label')?.textContent ?? b.textContent.trim()));
  assert.deepEqual(sources, ['Marked Known all at once'], 'Sort on the marked words only');
  await page.close();
}

/** A diary entry's Sort opens the start screen with that sitting's words only (SP10). */
export async function phoneDiaryEntrySortsItsSitting(ctx) {
  const page = await openSpanish(ctx);
  await page.waitFor(async () => ((await window.__e2e.diary()).at(-1)?.passed?.length ?? 0) > 0, { message: 'the words passed', timeout: 10_000 });
  const passed = await page.evaluate(async () => (await window.__e2e.diary()).at(-1).passed.map((p) => p.word));
  await page.openPlace('Reading log');
  await page.waitFor(() => document.querySelector('.diary-entry .diary-sort'), { message: 'Sort on the entry' });
  await page.clickButton('Sort these words', { within: '.diary-entry' });
  await onScreen(page, ['Which words', 'This sort has only the words from your reading session on'], 'the start screen, naming the sitting');
  await page.clickButton(await page.evaluate(() => document.querySelector('.sort-begin').innerText.trim()));
  await onScreen(page, ['Show the definition'], 'the first card');
  const word = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  assert.ok(passed.includes(word), `${word} was passed in the sitting`);
  await page.close();
}

/** An ignored word loses its mark on the page and leaves the counts; the word list gives it back (SP11). */
export async function phoneNotForMeLeavesThePageAndComesBack(ctx) {
  const page = await openSpanish(ctx);
  await openSort(page);
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('Sort 5 words');
  await onScreen(page, ['Show the definition'], 'the first card');
  const word = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  const unknownBefore = await page.evaluate(() => window.__e2e.counts().unknown);
  await page.clickButton('Ignore');
  for (let i = 1; i < 5; i++) await page.clickButton('Known', LEVELS);
  await onScreen(page, ['words sorted'], 'the end');
  await page.clickButton('Back to the book');
  const skipped = (w) => page.evaluate((x) => {
    const spans = [...window.__e2e.root().querySelectorAll(`.hl-word[data-word="${x}"]`)];
    return spans.length > 0 && spans.every((s) => s.hasAttribute('data-skip'));
  }, w);
  for (let i = 0; i < 50 && !(await skipped(word)); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(await skipped(word), `${word} wears no mark on the page`);
  assert.ok((await page.evaluate(() => window.__e2e.counts().unknown)) < unknownBefore, 'the unknown count goes down');

  await page.openPlace('Vocabulary');
  // The line sits under the word list, at its end, as the names set aside do.
  await page.waitFor(() => document.querySelector('.vocab-aside'), { message: 'the words set aside' });
  await page.evaluate(() => document.querySelector('.vocab-aside').scrollIntoView({ block: 'center' }));
  await page.clickButton('1 word ignored');
  await page.clickButton('Stop ignoring', { within: '.vocab-aside-list' });
  for (let i = 0; i < 50 && (await skipped(word)); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(!(await skipped(word)), `${word} is back on the page`);
  await page.close();
}

/** On a computer the batch is listed beside the card, and the keys sort it while the sort has the focus (SP12). */
export async function desktopSortWithKeys(ctx) {
  const page = await ctx.newPage(DESKTOP);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await openSort(page);
  await page.clickButton('In the next pages', { partial: true });
  await page.key('Enter');
  await onScreen(page, ['Show the definition'], 'the first card, from Enter');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.sort-list li').length), 5, 'the batch beside the card');
  await shot(page, 'sort-desktop-keys-pass');
  const now = () => page.evaluate(() => document.querySelector('.sort-list li.now .sort-list-word')?.textContent ?? null);
  const first = await now();
  await page.key('ArrowRight');
  await page.waitFor((w) => document.querySelector('.sort-list li.now .sort-list-word')?.textContent !== w, { message: 'the next word' }, first);
  await page.key('z');
  await page.waitFor((w) => document.querySelector('.sort-list li.now .sort-list-word')?.textContent === w, { message: 'Z undoes' }, first);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.sort-card-head button[data-key="Space"]').length), 1, 'one button shows the definition');
  await page.key(' ');
  await page.waitFor(() => document.querySelector('.sort-word + .sort-definition'), { message: 'Space shows the definition, beside the word' });
  await page.waitFor(() => document.querySelector('.sort-sentence + .sort-translation'), { message: 'and the translation, under the sentence' });
  const fontSize = (selector) => page.evaluate((s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize), selector);
  if (await page.evaluate(() => document.querySelector('.sort-definition .practice-def-main'))) {
    assert.ok((await fontSize('.sort-definition .practice-def-main')) > (await fontSize('.sort-translation .sentence-translation-text, .sort-translation .hint')), 'the definition is larger than the translation');
  }
  assert.ok(!(await page.evaluate(() => document.querySelector('.sort').innerText)).includes('Translate the sentence'), 'no button of its own');
  await shot(page, 'sort-desktop-keys-definition');
  for (const key of ['ArrowRight', 'ArrowLeft', 'i', '2', 'd']) await page.key(key);
  await onScreen(page, ['5 words sorted'], 'the end');
  const given = await page.evaluate(() => [...document.querySelectorAll('.sort-end-level')].map((level) => level.textContent));
  assert.deepEqual(given, ['Known', 'Unknown', 'Ignored', 'Learning', 'Known'], '→ and D are Known, ← Unknown, I Ignore, 2 the second level');
  await page.close();
}

/** A finger drags across a card: from its word, `dx` sideways in a few steps, then lets go. */
async function swipe(page, selector, dx) {
  const r = await page.evaluate((s) => {
    const card = window.__e2e.rect(document.querySelector(s));
    const word = document.querySelector(`${s} .sort-word`);
    return word ? { x: card.x, y: window.__e2e.rect(word).y } : card;
  }, selector);
  await page.touch('touchStart', [{ x: r.x, y: r.y }]);
  for (let i = 1; i <= 6; i++) await page.touch('touchMove', [{ x: r.x + (dx * i) / 6, y: r.y }]);
  await page.touch('touchEnd', []);
}

/** In Sort's pass a swipe right is Known and left Unknown; an up-and-down drag is not a swipe (SP4). */
export async function phoneSortCardSwipes(ctx) {
  const page = await openSpanish(ctx);
  await openSort(page);
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('Sort 5 words');
  await onScreen(page, ['Show the definition'], 'the first card');
  const first = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  await swipe(page, '.sort-card:not(.under)', 200);
  // The last answer is Undo's tooltip ("de: Known"); the button itself reads "Undo de" (GR3).
  await page.waitFor((w) => document.querySelector('.sort-undo')?.title === `${w}: Known`, { message: 'a swipe right is Known' }, first);
  // The next card on top (the answered one may still be leaving).
  await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent !== w, { message: 'the next card' }, first);
  const second = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  await swipe(page, '.sort-card:not(.under)', -200);
  await page.waitFor((w) => document.querySelector('.sort-undo')?.title === `${w}: Unknown`, { message: 'a swipe left is Unknown' }, second);
  // The last word is also above the card, wearing its level.
  assert.equal(await page.evaluate(() => document.querySelector('.sort-last .panel-word[data-level="0"]')?.textContent), second, 'the last word above the card');
  await page.close();
}

/**
 * The whole room above the answers takes a swipe, not the card alone (R23 jiwoo-3: under a one-line card four swipes
 * did nothing). A swipe that starts below the card, just above the answers, moves the card and answers.
 */
export async function phoneSortSwipeBelowTheCardAnswers(ctx) {
  const page = await openSpanish(ctx);
  await openSort(page);
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('Sort 5 words');
  await onScreen(page, ['Show the definition'], 'the first card');
  const first = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  const r = await page.evaluate(() => {
    const card = document.querySelector('.sort-card:not(.under)').getBoundingClientRect();
    const band = document.querySelector('.sort-band').getBoundingClientRect();
    return { x: card.left + card.width / 2 - 100, y: band.top - 12, cardBottom: card.bottom };
  });
  assert.ok(r.y > r.cardBottom + 4, `the swipe starts below the card (${r.y} under ${r.cardBottom})`);
  await page.touch('touchStart', [{ x: r.x, y: r.y }]);
  for (let i = 1; i <= 6; i++) await page.touch('touchMove', [{ x: r.x + (200 * i) / 6, y: r.y }]);
  await page.touch('touchEnd', []);
  await page.waitFor((w) => document.querySelector('.sort-undo')?.title === `${w}: Known`, { message: 'a swipe below the card is Know it' }, first);
  await page.close();
}

/**
 * A swipe right that drifts down moves the card, not the sheet (Ane, 8 Dec: swiping right for Know it scrolled instead).
 * The finger goes 200 px right and 110 px down; the card follows it, and the sheet's own scroll stays where it was.
 */
export async function phoneSortCardSwipeThatDriftsStillAnswers(ctx) {
  const page = await openSpanish(ctx);
  await openSort(page);
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('Sort 5 words');
  await onScreen(page, ['Show the definition'], 'the first card');
  const first = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  const scrolled = () => page.evaluate(() => [...document.querySelectorAll('dialog.practice-content, dialog.practice-content *')].reduce((sum, e) => sum + e.scrollTop, 0));
  const before = await scrolled();
  const r = await page.evaluate(() => ({ x: window.__e2e.rect(document.querySelector('.sort-card:not(.under)')).x, y: window.__e2e.rect(document.querySelector('.sort-card:not(.under) .sort-word')).y + 20 }));
  await page.touch('touchStart', [{ x: r.x - 60, y: r.y - 20 }]);
  for (let i = 1; i <= 8; i++) {
    await page.touch('touchMove', [{ x: r.x - 60 + (200 * i) / 8, y: r.y - 20 + (110 * i) / 8 }]);
    if (i === 4) assert.ok(await page.evaluate(() => document.querySelector('.sort-card:not(.under)').classList.contains('dragging')), 'the card follows the finger');
  }
  await page.touch('touchEnd', []);
  await page.waitFor((w) => document.querySelector('.sort-undo')?.title === `${w}: Known`, { message: 'the drifting swipe is Know it' }, first);
  assert.equal(await scrolled(), before, 'the sheet did not scroll');
  await page.close();
}

/** Practice's cards swipe as Sort's do on a touch screen (SP13): right Knew it, and the card is not turned over by it. */
export async function phonePracticeCardSwipes(ctx) {
  const page = await openSpanish(ctx);
  for (const word of ['casa', 'hablaba', 'río']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
  await page.key('Escape').catch(() => {});
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with 3 words', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session' });
  let swiped = 0;
  for (let i = 0; i < 6 && swiped === 0; i++) {
    // A card that may be Recognise waits with grey bars while its definitions are looked for, then becomes either
    // Recognise or, with fewer than three, a recalled card: read its kind only once it has settled.
    await page.waitFor(() => document.querySelector('.practice-choice-waiting') === null && document.querySelector('.practice-choice, .practice-show') !== null, { message: 'the card ready' });
    const recognise = await page.evaluate(() => document.querySelectorAll('.practice-choice').length === 3);
    const done = () => page.evaluate(() => document.querySelectorAll('.practice-dots .practice-dot:not(.ahead):not(.now)').length);
    const before = await done();
    if (recognise) {
      await page.key('1');
      await page.key('Enter');
    } else {
      // A card answers a swipe once its answer shows (GP4).
      await page.evaluate(() => document.querySelector('.practice-show')?.click());
      await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
      await swipe(page, '.practice-card', 200);
      swiped++;
    }
    await page.waitFor((n) => document.querySelectorAll('.practice-dots .practice-dot:not(.ahead):not(.now)').length !== n || document.querySelector('.practice-end-title'), { message: 'the next card' }, before);
  }
  assert.equal(swiped, 1, 'a card was answered by a swipe');
  await page.close();
}

/** In Japanese the pass offers Not a word; its sheet offers the longer word when the dictionary knows one, else to take the piece out (SP11). */
export async function phoneNotAWordInJapanese(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  // The browser's own word splitting, as marks.e2e does: the analyser's data is not fetched here.
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await page.openBook(ctx.books.japanese);
  await openSort(page);
  await page.clickButton(await page.evaluate(() => document.querySelector('.sort-begin').innerText.trim()));
  // Beside Ignore and Close in the bottom band (GR3).
  await page.waitFor(() => document.querySelector('.frame-last')?.innerText.includes('Not a word'), { message: 'Not a word beside Close' });
  const word = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  await page.clickButton('Not a word');
  await onScreen(page, [`${word} looks like part of a longer word`, `Ignore ${word} in every book`], 'the sheet');
  await page.waitFor(() => !document.querySelector('.sort')?.innerText.includes('Looking for the longer word'), { message: 'the longer word looked for', timeout: 10_000 });
  await shot(page, 'sort-not-a-word');
  await page.clickButton(`Ignore ${word} in every book`);
  await page.waitFor((w) => document.querySelector('.sort-undo')?.title === `${w}: Not a word`, { message: 'the piece taken out, under its own name' }, word);
  await page.close();
}

/**
 * A card says how many times its word comes again in the book, and "Another sentence" shows the word's next sentence:
 * the button stays under the finger, the levels where they were, and the word is not answered. After the last sentence
 * the first comes again.
 */
export async function phoneSortShowsAnotherSentence(ctx) {
  const page = await openSpanish(ctx);
  await openSort(page);
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('5');
  await page.clickButton('Sort 5 words');
  await onScreen(page, ['Another sentence'], 'a word with more than one sentence');
  const card = () => page.evaluate(() => ['.sort-word', '.sort-times-ahead', '.sort-sentence'].map((part) => document.querySelector(`.sort-card:not(.under) ${part}`).textContent));
  const [word, times, first] = await card();
  assert.match(times, /^\d+ more times? in this book$/);
  const places = async () => [await centre(page, 'Another sentence'), await centre(page, 'Known')];
  const before = await places();
  const seen = [first];
  for (let presses = 0; presses < 5; presses++) {
    await page.clickButton('Another sentence');
    await page.waitFor((s) => document.querySelector('.sort-card:not(.under) .sort-sentence').textContent !== s, { message: 'another sentence' }, seen.at(-1));
    assert.deepEqual(await places(), before, 'the pressed button and the levels stay where they were');
    const [sameWord, , sentence] = await card();
    assert.equal(sameWord, word, 'the word is not answered');
    if (sentence === first) break;
    seen.push(sentence);
  }
  assert.equal((await card())[2], first, `the first sentence again after ${seen.length}`);
  assert.equal(new Set(seen).size, seen.length, 'no sentence twice');
  await page.close();
}

/**
 * Sort's start reads the round it offers while the reader looks at the start screen (surprise probe, 10 Dec): on a
 * slowed phone with the full-size book, "Sort 6 words" showed nothing for 2 to 4 s while every word's sentences were
 * read from the whole book. Pressed after a moment on the start screen, the first card is there within a second.
 */
export async function phoneSortStartShowsTheFirstCardSoonInALongBook(ctx) {
  const page = await openFullReader(ctx, { width: 375, height: 812 });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await openPlace(page, 'Sort words', '.sort-column[open]');
  // A reader reads the screen before pressing.
  await page.evaluate(() => new Promise((r) => setTimeout(r, 6000)));
  const begin = await page.evaluate(() => {
    const b = document.querySelector('.sort-begin').getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
  const started = Date.now();
  await page.click(begin.x, begin.y);
  await page.waitFor(() => document.querySelector('.sort-card .sort-word'), { message: 'the first card', timeout: 10_000, interval: 20 });
  const ms = Date.now() - started;
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  assert.ok(ms < 1000, `the first card within a second of the press (${ms} ms)`);
}

export const timeouts = { phoneSortStartShowsTheFirstCardSoonInALongBook: 180_000 };

const markedKnown = (page, word) =>
  page.waitFor((w) => window.__e2e.words().some((s) => s.textContent.toLowerCase() === w.toLowerCase() && s.dataset.level === '2'), { message: `${word} saved as Known` }, word);

/** Sort opened in the Spanish book on a laptop, and its first word marked Known. Gives the page and the word. */
async function oneWordSortedOnALaptop(ctx) {
  const page = await ctx.newPage({ width: 1440, height: 900, mobile: false });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await openSort(page);
  await page.clickButton('Most common in this book', { partial: true });
  await page.clickButton('Sort 20 words');
  await onScreen(page, ['Show the definition'], 'the first card');
  const word = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  await page.clickButton('Known', LEVELS);
  await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent !== w, { message: 'the next word' }, word);
  return { page, word };
}

/**
 * Vocabulary opened from the word panel takes Sort's place in the column. The words answered so far are saved, as Sort's
 * own Close saves them (first-impression interviews, 24 Dec: three words sorted, and a backup that held none).
 */
export async function desktopSortLeftForVocabularyKeepsItsAnswers(ctx) {
  const { page, word } = await oneWordSortedOnALaptop(ctx);
  const inText = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((s) => s.dataset.level === '0' || !s.dataset.level)));
  await page.rightClick(inText.x, inText.y);
  await page.waitFor(() => document.querySelector('[aria-label="Open in Vocabulary"]'), { message: "the word's panel beside Sort" });
  await page.clickButton('Open in Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open') && !document.querySelector('.sort'), { message: 'Vocabulary in the place of Sort' });
  await markedKnown(page, word);
  await page.close();
}

/** HiLight reloaded in the middle of a sort: the words answered so far are saved at the next start, with Sort not opened again. */
export async function desktopSortCutOffByAReloadKeepsItsAnswers(ctx) {
  const { page, word } = await oneWordSortedOnALaptop(ctx);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book again' });
  await markedKnown(page, word);
  await page.close();
}

/** With very large text the card's sentence is in sight above the answers: Sort is a page then, not a low sheet (interviews, 24 Dec 2026). */
export async function phoneVeryLargeTextShowsTheSentence(ctx) {
  const page = await ctx.newPage({ width: 390, height: 844 });
  await page.session.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 32 } });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openSort(page);
  await page.clickButton('In the next pages', { partial: true });
  await page.evaluate(() => document.querySelector('.sort-begin').click());
  await onScreen(page, ['Show the definition'], 'the first card');
  await page.settled({ atLeast: 500 });
  const at = await page.evaluate(() => ({
    sentence: document.querySelector('.sort-card:not(.under) .sort-sentence').getBoundingClientRect().toJSON(),
    answers: document.querySelector('.sort-band').getBoundingClientRect().top,
    scrolls: getComputedStyle(document.querySelector('.sort-card:not(.under) .sort-card-text')).touchAction,
  }));
  assert.ok(at.sentence.top + 48 < at.answers, `the sentence starts above the answers (${at.sentence.top}, answers from ${at.answers})`);
  assert.ok(at.sentence.bottom <= at.answers || at.scrolls === 'pan-y', `a longer one can be scrolled to (${JSON.stringify(at)})`);
  await page.evaluate(() => [...document.querySelectorAll('.sort-band .level-band button')].at(-1).click());
  await page.waitFor(() => document.querySelector('.sort-last'), { message: 'the line for the word answered' });
  const line = await page.evaluate(() => ({ foot: document.querySelector('.sort-last-word').getBoundingClientRect().bottom, card: document.querySelector('.sort-stack').getBoundingClientRect().top }));
  assert.ok(line.foot <= line.card, `the word answered stands clear of the card (${JSON.stringify(line)})`);
}
