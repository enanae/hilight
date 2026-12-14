/**
 * The reading diary (stories RD1 to RD7): a sitting is kept as the book is read, the desk's Diary opens the diary
 * book with it, its page lists the words and undoes their marks, search finds it by a word, the chapter end shows
 * "This session", a word's entry says where it was first met, and a book opened after a long gap shows Last time.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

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

/** Open the definition of the first word on screen with a tap, as a reader does, give it a level, and close. Returns the word. */
async function lookUpAndMark(page, level = 'Learning', nth = 0) {
  const { word, rect } = await page.evaluate((n) => {
    const h = window.__e2e;
    const span = h.words().filter((s) => h.inView(s) && s.dataset.level === '0' && s.closest('p'))[n];
    return { word: span.dataset.word, rect: h.rect(span) };
  }, nth);
  // h.rect gives the middle of the word in x and y.
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: `the definition of ${word}` });
  await page.clickButton(level, { within: '.hl-popup' });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] !== '0', { message: `${word} marked` }, word);
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  return word;
}

/** The diary kept on the device. */
const stored = (page) => page.evaluate(async () => (await window.__e2e.diary()));

export async function phoneReadingKeepsASittingAndTheDeskOpensIt(ctx) {
  const page = await openSpanish(ctx);
  // A lookup and a level set while reading go on the sitting under way.
  await lookUpAndMark(page, 'Learning', 0);
  await lookUpAndMark(page, 'Known', 0);
  await page.waitFor(async () => (await window.__e2e.diary()).some((s) => s.words.length >= 2), { message: 'the sitting kept with its words' });
  const [sitting] = await stored(page);
  assert.equal(sitting.title.length > 0, true, 'the sitting names its book');
  assert.ok(sitting.words.some((w) => w.looked), 'the lookup is on the sitting');

  // The desk has seven places, the Diary third, and opens the diary book on its list.
  await page.openDesk();
  const places = await page.evaluate(() => [...document.querySelectorAll('#desk .desk-place')].map((b) => b.textContent));
  assert.deepEqual(places, ['Vocabulary', 'Practice', 'Sort words', 'Text', 'Contents', 'Reading log', 'Backups', 'Settings', 'Help', 'Home']);
  await shot(page, 'diary-desk');
  await page.clickButton('Reading log', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.diary-entry'), { message: 'the diary list' });
  const list = await page.evaluate(() => ({
    title: document.querySelector('.diary-content .frame-title')?.textContent,
    days: document.querySelectorAll('.diary-day-head').length,
    entry: document.querySelector('.diary-entry-head b')?.textContent,
    words: document.querySelectorAll('.diary-entry .panel-word').length,
  }));
  assert.equal(list.title, 'Reading log');
  assert.equal(list.days, 1);
  assert.match(list.entry, /^(Morning|Afternoon|Evening|Night)$/);
  assert.ok(list.words >= 1, 'the entry shows its words');
  await shot(page, 'diary-list');

  // Its page: the words and what the sitting did to each, ‹ › and "‹ Diary" | Close below.
  await page.evaluate(() => document.querySelector('.diary-entry-head').click());
  await page.waitFor(() => document.querySelector('.diary-sitting'), { message: 'the sitting page' });
  const did = await page.evaluate(() => [...document.querySelectorAll('.diary-did')].map((d) => d.textContent));
  assert.ok(did.some((d) => d.includes('looked up')), `what the sitting did: ${did}`);
  await shot(page, 'diary-sitting');

  // "‹ Diary" in the last row goes back one step, to the list (round E, CF3); search finds the sitting by its word.
  await page.clickButton('Reading log', { within: '.diary-content .frame-last' });
  await page.waitFor(() => document.querySelector('.diary-search input'), { message: 'the list again' });
  const looked = sitting.words.find((w) => w.looked).word;
  await page.evaluate((q) => {
    const input = document.querySelector('.diary-search input');
    input.value = q;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, looked.slice(0, 3));
  await page.waitFor(() => document.querySelector('.diary-hits li'), { message: 'a search hit' });
  await shot(page, 'diary-search');
  await page.close();
}

export async function phoneUndoSetsTheSittingsMarksBackAfterAsking(ctx) {
  const page = await openSpanish(ctx);
  const word = await lookUpAndMark(page, 'Known', 0);
  await page.waitFor(async () => (await window.__e2e.diary()).some((s) => s.words.some((x) => x.from !== undefined)), { message: 'the mark on the sitting' });
  await page.openPlace('Reading log');
  await page.waitFor(() => document.querySelector('.diary-entry-head'), { message: 'the diary' });
  await page.evaluate(() => document.querySelector('.diary-entry-head').click());
  await page.waitFor(() => document.querySelector('.diary-undo'), { message: 'Undo the marks' });
  await page.evaluate(() => document.querySelector('.diary-undo').click());
  const asked = await page.evaluate(() => document.querySelector('.diary-undo-ask p')?.textContent ?? '');
  assert.match(asked, /back to the level it had before\?$/);
  await shot(page, 'diary-undo-ask');
  await page.clickButton('Undo them');
  await page.waitFor(() => document.querySelector('.diary-undo-said'), { message: 'the undo said' });
  await page.clickButton('Close');
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '0', { message: `${word} back to unmarked` }, word);
  await page.close();
}

export async function phoneLastTimeAfterALongGap(ctx) {
  const page = await openSpanish(ctx);
  await page.waitFor(async () => (await window.__e2e.diary()).length > 0, { message: 'a sitting under way' });
  // A sitting with this book that ended three weeks ago.
  await page.evaluate(async () => {
    const kept = await window.__e2e.diary();
    const book = kept[0]?.book;
    const end = Date.now() - 21 * 86_400_000;
    const old = { id: 'old', language: 'es', book, title: kept[0]?.title ?? '', start: end - 900_000, end, startSection: 1, endSection: 1, endChapter: 'chapter I', lastLine: 'Consta, sin embargo, que floreció en aquella época un rey Buby I.', words: [{ word: 'rey', looked: true }] };
    // The diary is in IndexedDB (R22): it is emptied there, and the old sitting put where an older version kept it,
    // which the next start moves in.
    await new Promise((resolve) => {
      const open = indexedDB.open('hilight-diary');
      open.onsuccess = () => {
        const tx = open.result.transaction('sittings', 'readwrite');
        tx.objectStore('sittings').clear();
        tx.oncomplete = () => {
          open.result.close();
          resolve();
        };
      };
    });
    localStorage.setItem('hilight-diary', JSON.stringify([old]));
  });
  await page.settled({ atLeast: 200 });
  await page.reload();
  await page.waitFor(() => !window.__e2e.busy() && document.querySelector('.last-time'), { message: 'Last time', timeout: 15_000 });
  const text = await page.evaluate(() => document.querySelector('.last-time').textContent);
  assert.match(text, /You last read this book on/);
  await shot(page, 'diary-last-time');
  await page.clickButton('Read on');
  await page.waitFor(() => !document.querySelector('.last-time'), { message: 'Last time put away' });
  await page.close();
}

export async function phoneChapterEndShowsThisSitting(ctx) {
  const page = await openSpanish(ctx);
  await lookUpAndMark(page, 'Learning', 0);
  await lookUpAndMark(page, 'Learning', 0);
  // In the dark scheme, for the mockup check.
  await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.reload();
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book again' });
  // The same sitting goes on after the reload: a break of half an hour ends it, not a reload.
  await lookUpAndMark(page, 'Known', 0);
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-this-sitting'), { message: 'This session at the chapter end' });
  const card = await page.evaluate(() => {
    const el = window.__e2e.root().querySelector('.hl-this-sitting');
    el.scrollIntoView({ block: 'center' });
    return { words: el.querySelectorAll('.panel-word').length, buttons: [...el.querySelectorAll('button:not(.panel-tap-hint-close)')].map((b) => b.textContent) };
  });
  assert.equal(card.words, 3, 'the three words of the sitting');
  // Open in Reading log beside the heading, Undo alone under the list (story GC1).
  assert.deepEqual(card.buttons, ['Open in Reading log', 'Undo all of these']);
  await page.settled({ atLeast: 300 });
  await shot(page, 'diary-chapter-end-dark');
  await page.close();
}

/**
 * "Undo all of these" from the keyboard (edge paths, readers): focus went to <body> as the pressed button gave way to
 * its question, and again when the card went. It goes to Keep them, back to Undo with Keep them, and after Undo them to
 * the line that says what was done, where Undo was; the card stays to say it.
 */
export async function phoneChapterEndUndoAllKeepsFocus(ctx) {
  const page = await openSpanish(ctx);
  await lookUpAndMark(page, 'Learning', 0);
  await lookUpAndMark(page, 'Known', 0);
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-this-sitting .diary-undo'), { message: 'Undo all of these' });
  /** The focused element inside the book's shadow root, by its class and text; null when focus is on <body>. */
  const focused = () =>
    page.evaluate(() => {
      let el = document.activeElement;
      while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
      return el && el !== document.body ? { cls: el.className, text: el.textContent.trim() } : null;
    });
  // Pressed with focus on it, as Enter does: the button gives way to the question under focus.
  const pressUndo = async () => {
    await page.evaluate(() => {
      const undo = window.__e2e.root().querySelector('.hl-this-sitting .diary-undo');
      undo.focus();
      undo.click();
    });
    await page.waitFor(() => window.__e2e.root().querySelector('.hl-diary-ask'), { message: 'the question' });
    await page.settled({ atLeast: 100 });
  };
  await pressUndo();
  assert.equal((await focused())?.text, 'Keep them', 'the question takes focus on its safe answer');
  await page.evaluate(() => [...window.__e2e.root().querySelectorAll('.hl-diary-ask button')].find((b) => b.textContent.trim() === 'Keep them').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-this-sitting .diary-undo'), { message: 'Undo all of these again' });
  await page.settled({ atLeast: 100 });
  assert.equal((await focused())?.text, 'Undo all of these', 'Keep them gives focus back to Undo');
  await pressUndo();
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-diary-ask .hl-end-primary').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-this-sitting [role="status"]'), { message: 'what was done, in the card' });
  await page.settled({ atLeast: 100 });
  const after = await focused();
  assert.ok(after, 'focus is not left on <body>');
  assert.match(after.text, /set back to their earlier levels/);
  await page.close();
}

/** A word only looked up (its definition opened and closed, no level given) is not one the chapter end says was marked (R21 lucia-5, kasia-14). */
export async function phoneChapterEndLeavesOutWordsOnlyLookedUp(ctx) {
  const page = await openSpanish(ctx);
  const { word: looked, rect } = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().filter((s) => h.inView(s) && s.dataset.level === '0' && s.closest('p'))[0];
    return { word: span.dataset.word, rect: h.rect(span) };
  });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: `the definition of ${looked}` });
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await page.waitFor(async (w) => (await window.__e2e.diary()).at(-1)?.words.some((x) => x.word === w && x.looked), { message: 'the lookup noted in History' }, looked);
  // The next word: the one looked up is still the first without a level.
  const marked = await lookUpAndMark(page, 'Learning', 1);
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-this-sitting'), { message: 'What you marked at the chapter end' });
  const words = await page.evaluate(() => [...window.__e2e.root().querySelectorAll('.hl-this-sitting .panel-word')].map((w) => w.textContent));
  assert.equal(words.length, 1, `only the word marked is listed (${words.join(', ')})`);
  assert.equal(words[0]?.toLowerCase(), marked.toLowerCase());
  // The count, under the title once the words are put away.
  await page.evaluate(() => [...window.__e2e.root().querySelectorAll('button')].find((b) => b.textContent.trim() === 'Hide your words and what’s next').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-end-sub'), { message: 'the count of words marked' });
  const count = await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-sub').textContent);
  const when = await page.evaluate(() => {
    const hour = new Date().getHours();
    return hour >= 5 && hour < 12 ? 'this morning' : hour >= 12 && hour < 17 ? 'this afternoon' : hour >= 17 && hour < 23 ? 'this evening' : 'tonight';
  });
  assert.equal(count, `1 word marked ${when}`, 'named as History names it (R21 B)');
  await page.close();
}

/**
 * The record the sorting pile reads (story SP1): the words passed on screen with no level go on the sitting with how
 * many times each was met, and "Mark the rest known" leaves a note of its words that Undo takes back.
 */
export async function phoneSittingNotesWordsPassedAndMarkTheRest(ctx) {
  const page = await openSpanish(ctx);
  const sittingOf = () => page.evaluate(async () => (await window.__e2e.diary()).at(-1) ?? null);
  await page.waitFor(async () => ((await window.__e2e.diary()).at(-1)?.passed?.length ?? 0) > 0, { message: 'the words on screen noted as passed' });
  const first = await sittingOf();
  const onScreen = await page.evaluate(() => {
    const h = window.__e2e;
    return h.words().filter((s) => h.inView(s) && s.dataset.level === '0' && s.dataset.name === undefined).map((s) => s.dataset.word);
  });
  assert.ok(onScreen.some((w) => first.passed.some((p) => p.word === w)), 'a word on screen with no level is on the sitting');
  assert.ok(first.passed.every((p) => p.n >= 1), 'each passed word says how many times it was met');
  // Scrolled on and back, the same place in the text is not met twice.
  const total = (s) => s.passed.reduce((n, p) => n + p.n, 0);
  await page.evaluate(() => window.__e2e.scroller().scrollBy(0, 1));
  await page.settled({ atLeast: 5500 });
  await page.evaluate(() => window.__e2e.scroller().scrollBy(0, -1));
  await page.settled({ atLeast: 5500 });
  assert.equal(total(await sittingOf()), total(first), 'the same screen does not count again');

  // Mark the rest known at the chapter's end leaves a note with its words; Undo takes it back.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn'), { message: 'Mark them Known' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-btn').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-yes[data-ready]'), { message: 'Mark Known' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-yes[data-ready]').click());
  await page.waitFor(async () => ((await window.__e2e.diary()).at(-1)?.bulk?.length ?? 0) === 1, { message: 'the note of the marks' });
  const note = (await sittingOf()).bulk[0];
  assert.equal(note.level, 2);
  assert.ok(note.words.length > 0 && typeof note.at === 'number', 'the note keeps its words and time');
  // Undo sits in the chapter end's card, where Mark Known was pressed (round A, MA4).
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-undo'), { message: 'Undo in the card' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-undo').click());
  await page.waitFor(async () => ((await window.__e2e.diary()).at(-1)?.bulk?.length ?? 0) === 0, { message: 'the note taken back with Undo' });
  await page.close();
}
