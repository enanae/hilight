/**
 * What the owner found on their own iPhone (docs/real-book-test-report.md,
 * "The owner on their own phone, on a real novel"): a new word starts at the
 * top of its definition; one phrase outline at a time; Previous and Next in
 * the phrase sheet; room for three lines of the scrolling part with five and
 * six levels on a small phone (375 × 667).
 *
 * PHONE_FIXES_SHOTS=<dir> also writes the review screenshots (five levels named
 * as the owner's, light and dark, 375 × 667 and 375 × 812, and six levels).
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const SHOTS = process.env.PHONE_FIXES_SHOTS ?? '';
const SMALL = { width: 375, height: 667 };
const TALL = { width: 375, height: 812 };
const DESKTOP = { width: 1280, height: 800, mobile: false };

/** The owner's five levels, and six. */
const LEVELS = {
  3: [
    { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
    { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
    { id: 2, name: 'Known', color: 'green', style: 'none' },
  ],
  5: [
    { id: 0, name: 'Unknown', color: 'red', style: 'underline' },
    { id: 1, name: 'Learning', color: 'orange', style: 'highlight' },
    { id: 3, name: 'Familiar', color: 'amber', style: 'highlight' },
    { id: 4, name: 'Almost there…', color: 'teal', style: 'highlight' },
    { id: 2, name: 'Known', color: 'green', style: 'none' },
  ],
  6: [
    { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
    { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
    { id: 3, name: 'Learning 2', color: 'blue', style: 'highlight' },
    { id: 4, name: 'Seen often', color: 'teal', style: 'text' },
    { id: 5, name: 'Almost known to me', color: 'orange', style: 'underline' },
    { id: 2, name: 'Known', color: 'green', style: 'none' },
  ],
};

const section = (partOfSpeech, senses) => ({ partOfSpeech, language: 'Spanish', definitions: senses.map((definition) => ({ definition, examples: [] })) });
/** A long entry, more than the sheet's default height holds. */
const LONG_ENTRY = {
  es: [
    section('Noun', [
      'time (the indefinite continued progress of existence and events in the past, present and future regarded as a whole)',
      'weather (the state of the atmosphere at a given place and time, with respect to temperature, wind and cloudiness)',
      'tense (a grammatical category that places the action or state expressed by a verb in the past, present or future)',
    ]),
    section('Noun', [
      'half (one of the two equal periods into which a football, basketball or hockey match is divided)',
      'movement (one of the main sections of a symphony, sonata or other long musical work)',
      "stage (a distinct period in the development or course of a process, a project or a person's life)",
    ]),
  ],
};

async function withLongEntries(ctx, words, run) {
  const saved = words.map((w) => ctx.fixtures.definitions[w]);
  for (const w of words) ctx.fixtures.definitions[w] = LONG_ENTRY;
  try {
    return await run();
  } finally {
    words.forEach((w, i) => {
      if (saved[i] === undefined) delete ctx.fixtures.definitions[w];
      else ctx.fixtures.definitions[w] = saved[i];
    });
  }
}

/** A page with the Spanish book, `count` levels, a theme, and the chapter "La montaña" when `mountain`. */
async function openBook(ctx, { size = TALL, count = 3, theme = '', mountain = false, gestures = 'ring' } = {}) {
  assert.ok(LEVELS[count].every((l) => ['violet', 'blue', 'teal', 'green', 'amber', 'orange', 'red', 'grey'].includes(l.color)), 'curated colours only');
  const page = await ctx.newPage({ ...size, formTables: 'small', gestures });
  await page.goto(ctx.appUrl);
  await page.evaluate(
    (levels, t) => {
      localStorage.setItem('hilight-fetch-ahead', 'off');
      localStorage.setItem('hilight-levels', JSON.stringify(levels));
      // The page closed before may still store its reading place after this page's storage was cleared, which would
      // show What changed (what-changed.ts) over the footline: these tests are not about it.
      localStorage.setItem('hilight-told-quieter-screen', '1');
      if (t) localStorage.setItem('hilight-theme', t);
    },
    LEVELS[count],
    theme,
  );
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  const shown = await page.evaluate(() => window.__e2e.popup() === null && Object.keys(JSON.parse(document.querySelector('#footline .footline-counts').dataset.hlCounts)).length);
  assert.ok(shown >= count, `the ${count} levels are in use (${shown} levels counted under the footline)`);
  if (mountain) {
    await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 15_000, message: 'the Spanish table in use' });
    await page.openPlace('Contents');
    await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
    await page.clickButton('La montaña', { within: '#toc-panel' });
    await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'La montaña shown' });
  }
  return page;
}

/** Long press a word and wait until its entry shows and the sheet has settled. */
async function define(page, text, nth = 0) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `"${text}" is in the book`);
  if (page.mobile) await page.longPress(rect.x, rect.y);
  else await page.rightClick(rect.x, rect.y);
  await page.waitFor(
    (t) => {
      const popup = window.__e2e.popup();
      return window.__e2e.labelOf(popup) === `Definition of ${t}` && !popup.querySelector('.hl-popup-loading') && popup.querySelector('.hl-popup-controls');
    },
    { message: `the definition of ${text}`, timeout: 8000 },
    text,
  );
  await page.settled({ atLeast: 300 });
  // These tests are about the whole panel: a phone's sheet opens low (story LP1).
  await page.wholeSheet();
}

/**
 * On a phone, take a word's page back to its low word panel (WP9), where ‹ Close › is: the page has only Back to the
 * book (WP7). Does nothing elsewhere.
 */
async function backToTheBook(page) {
  if (!page.mobile) return;
  await page.clickButton('Back to the book', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low') && !('settling' in window.__e2e.popup().dataset), { message: 'the low word panel' });
}

/** The centres of `count` words from the nth word `first`, scrolled into the middle. */
function wordsFrom(page, first, count, nth = 0) {
  return page.evaluate(
    (f, n, k) => {
      const h = window.__e2e;
      const words = h.words();
      const at = words.indexOf(words.filter((s) => s.textContent === f)[k]);
      words[at].scrollIntoView({ block: 'center' });
      return words.slice(at, at + n).map((s) => ({ ...h.rect(s), text: s.textContent }));
    },
    first,
    count,
    nth,
  );
}

function path(a, b, step = 8) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
}

/** Drag a finger (or the mouse) over words, and wait for the phrase's sheet. */
async function select(page, words) {
  await page.settled({ atLeast: 150 });
  const points = path(words[0], words.at(-1));
  if (page.mobile) {
    await page.touch('touchStart', [points[0]]);
    for (const p of points.slice(1)) {
      await sleep(16);
      await page.touch('touchMove', [p]);
    }
    await sleep(16);
    await page.touch('touchEnd', []);
  } else {
    await page.mouse('mouseMoved', points[0].x, points[0].y);
    await page.mouse('mousePressed', points[0].x, points[0].y, { button: 'left', buttons: 1, clickCount: 1 });
    for (const p of points.slice(1)) {
      await sleep(16);
      await page.mouse('mouseMoved', p.x, p.y, { button: 'left', buttons: 1 });
    }
    const last = points.at(-1);
    await page.mouse('mouseReleased', last.x, last.y, { button: 'left', buttons: 0, clickCount: 1 });
  }
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
  // A phone's phrase sheet opens low (Ane, 4 Dec); these tests are about the whole panel.
  await page.wholeSheet();
  await page.settled({ atLeast: 400 });
}

/** Choose a level in the open sheet's level row. */
async function choose(page, name) {
  const rect = await page.evaluate((n) => {
    const b = [...window.__e2e.popup().querySelectorAll('.level-band button')].find((x) => (x.getAttribute('aria-label') ?? window.__e2e.text(x).trim()) === n);
    return b ? window.__e2e.rect(b) : null;
  }, name);
  assert.ok(rect, `the level ${name}`);
  await page.click(rect.x, rect.y);
}

const popupLabel = (page) => page.evaluate(() => window.__e2e.popupLabel() ?? null);
const outlines = (page) =>
  page.evaluate(() => [...(window.__e2e.root()?.querySelectorAll('.hl-phrase-outline') ?? [])].map((o) => (o.classList.contains('hl-phrase-outline-quiet') ? 'quiet' : 'dark')));

/** The scrolling part and the parts that do not scroll, measured. */
function sheetRoom(page) {
  return page.evaluate(() => {
    const popup = window.__e2e.popup();
    const body = popup.querySelector('.hl-popup-body');
    const style = getComputedStyle(body);
    const line = parseFloat(style.lineHeight);
    const b = body.getBoundingClientRect();
    const fixed = [...popup.querySelectorAll('.hl-popup-controls > *, .hl-popup-head')].map((el) => ({ cls: el.className, top: el.getBoundingClientRect().top, bottom: el.getBoundingClientRect().bottom }));
    return {
      line,
      room: body.clientHeight - (parseFloat(style.paddingBottom) || 0),
      top: b.top,
      bottom: b.bottom,
      scrolls: body.scrollHeight > body.clientHeight + 1,
      cue: body.classList.contains('hl-popup-body-more'),
      sheet: popup.getBoundingClientRect().height,
      visible: window.visualViewport?.height ?? innerHeight,
      fixed,
    };
  });
}

function assertRoom(r, label) {
  assert.ok(r.room >= 3 * r.line - 0.5, `${label}: three lines of room in the scrolling part (${r.room} px for lines of ${r.line} px)`);
  for (const f of r.fixed) {
    const overlap = Math.min(f.bottom, r.bottom) - Math.max(f.top, r.top);
    assert.ok(overlap <= 0.5, `${label}: "${f.cls}" does not overlap the scrolling part`);
  }
  if (r.scrolls) assert.ok(r.cue, `${label}: a cue at the lower edge while more is below`);
}

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.settled({ atLeast: 300 });
  await page.screenshot(`${SHOTS}/${name}.png`);
}

// ─── 9. A new word starts at the top of its definition ─────────────────

export async function newWordStartsAtTheTopOfItsDefinition(ctx) {
  await withLongEntries(ctx, ['tiempo', 'casa'], async () => {
    // A tap that gives the definition moves the open panel to the word tapped (a tap that marks closes it, QM3).
    const page = await openBook(ctx, { gestures: 'hold-menu' });
    await define(page, 'tiempo');
    // Here does not scroll (story R6): the long list is on Definitions. A new word opens on its first tab (Ane, 6 Dec),
    // so each word scrolled below picks Definitions first.
    const definitions = () => page.clickButton('Define', { within: '.hl-popup' });
    await definitions();
    const scrollToEnd = () =>
      page.evaluate(() => {
        const body = window.__e2e.popup().querySelector('.hl-popup-body');
        body.scrollTop = body.scrollHeight;
        return body.scrollTop;
      });
    const top = () =>
      page.evaluate(() => {
        const body = window.__e2e.popup().querySelector('.hl-popup-body');
        const first = body.firstElementChild.getBoundingClientRect();
        return { scrollTop: body.scrollTop, firstVisible: first.top >= body.getBoundingClientRect().top - 0.5 };
      });
    assert.ok((await scrollToEnd()) > 0, 'the long definition scrolled to its end');
    const before = await popupLabel(page);
    // Next is on the low word panel, a step down from the page (WP9).
    await backToTheBook(page);
    await page.clickButton('Next', { within: '.hl-popup', partial: true });
    await page.waitFor((b) => window.__e2e.popupLabel() !== b && !window.__e2e.popup().querySelector('.hl-popup-loading'), { message: 'the next word', timeout: 8000 }, before);
    // The next word opens low (Ane, 4 Dec); its page starts at the top.
    await page.wholeSheet();
    assert.deepEqual(await top(), { scrollTop: 0, firstVisible: true }, 'Next: the new word starts at the top');

    // A tap on another word, from Context: Define rises over the book to show its long list whole (full word panel
    // focus group, 9 Dec), while Context leaves the book above it to tap. Context is as tall as it holds since the word
    // panel tabs round (9 Dec), so it scrolls only when it reaches its most (CONTEXT_MOST_SHARE); scrolled or not, the
    // next word starts at the top.
    await define(page, 'tiempo');
    await scrollToEnd();
    const casa = await page.wordRect('casa', 0, { scroll: true });
    await page.click(casa.x, casa.y);
    await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa' && !window.__e2e.popup().querySelector('.hl-popup-loading'), { message: 'casa', timeout: 8000 });
    await page.wholeSheet();
    assert.deepEqual(await top(), { scrollTop: 0, firstVisible: true }, 'a tap: the new word starts at the top');

    // Marking the word keeps its place.
    await definitions();
    const middle = await page.evaluate(() => {
      const body = window.__e2e.popup().querySelector('.hl-popup-body');
      body.scrollTop = 40;
      return body.scrollTop;
    });
    assert.ok(middle > 0);
    await choose(page, 'Known');
    await page.waitFor(() => window.__e2e.levelsOf('casa').every((l) => l === '2'), { message: 'casa known' });
    await page.settled({ atLeast: 200 });
    assert.equal(await page.evaluate(() => window.__e2e.popup().querySelector('.hl-popup-body').scrollTop), middle, 'marking keeps the scroll');
  });
}

/**
 * Story RT1 (design rule 1): a word low on the page that the panel would cover is scrolled up only as far as the
 * panel as drawn needs: it ends just above the panel, not at the height the panel could grow to.
 */
export async function aWordLowOnThePageEndsJustAboveThePanel(ctx) {
  const page = await openBook(ctx);
  const low = await page.evaluate(() => {
    const h = window.__e2e;
    const footline = document.querySelector('#footline').getBoundingClientRect().top;
    const words = h.words().filter((s) => s.dataset.word && s.getBoundingClientRect().bottom < footline - 4);
    const word = words.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    word.setAttribute('data-e2e-low', '');
    const r = word.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.longPress(low.x, low.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-controls') && !window.__e2e.popup().querySelector('.hl-popup-loading'), { message: 'the panel', timeout: 8000 });
  await page.settled({ atLeast: 600 });
  const gap = await page.evaluate(() => {
    const word = window.__e2e.root().querySelector('[data-e2e-low]').getBoundingClientRect();
    return window.__e2e.popup().getBoundingClientRect().top - word.bottom;
  });
  assert.ok(gap >= 0 && gap <= 16, `the word ends ${gap.toFixed(0)} px above the panel (wanted 0 to 16)`);
}

/**
 * Bug check (4 Dec): the panel is drawn for a new word at first with the last one's height. A word opened low on the
 * page after a tall panel was scrolled by that height and went up behind the book's name. It never goes above it.
 */
export async function aWordOpenedAfterATallPanelStaysBelowTheBooksName(ctx) {
  const page = await openBook(ctx);
  // A phrase's panel is taller than a word's.
  await select(page, await wordsFrom(page, 'vivía', 3));
  await page.settled({ atLeast: 800 });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  await page.settled({ atLeast: 300 });
  const low = await page.evaluate(() => {
    // Above the footline and anything over the page's foot (the toast that says the phrase was kept).
    const covers = [...document.querySelectorAll('#footline, .toast, .message-line, [role="status"]')].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0 && r.top > innerHeight / 2);
    const foot = Math.min(...covers.map((r) => r.top), innerHeight);
    const words = window.__e2e.words().filter((s) => s.dataset.word && s.getBoundingClientRect().bottom < foot - 4);
    const word = words.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    word.setAttribute('data-e2e-low', '');
    const r = word.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, foot, text: word.textContent };
  });
  await page.longPress(low.x, low.y);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Definition of'), { message: `the panel for the low word (${JSON.stringify(low)})` });
  await page.settled({ atLeast: 800 });
  const at = await page.evaluate(() => ({
    word: window.__e2e.root().querySelector('[data-e2e-low]').getBoundingClientRect().top,
    bar: document.querySelector('.running-head-title').getBoundingClientRect().bottom,
  }));
  assert.ok(at.word >= at.bar, `the word (top ${at.word.toFixed(0)}) is below the book's name (${at.bar.toFixed(0)})`);
}

/** Bug check (4 Dec): a scroll that starts on the page between words leaves the panel open; a tap there closes it. */
export async function aScrollStartingBetweenWordsLeavesThePanelOpen(ctx) {
  const page = await openBook(ctx);
  const casa = await page.wordRect('casa', 0);
  await page.longPress(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'casa' });
  await page.settled({ atLeast: 300 });
  // A point between two words, above the panel.
  const gap = await page.evaluate(() => {
    const h = window.__e2e;
    const top = h.popup().getBoundingClientRect().top;
    const words = h.words().filter((s) => h.inView(s) && s.getBoundingClientRect().bottom < top - 40);
    for (let i = 0; i + 1 < words.length; i++) {
      const a = words[i].getBoundingClientRect();
      const b = words[i + 1].getBoundingClientRect();
      if (Math.abs(a.top - b.top) < 4 && b.left - a.right >= 3) return { x: (a.right + b.left) / 2, y: (a.top + a.bottom) / 2 };
    }
    return null;
  });
  assert.ok(gap, 'a space between words above the panel');
  await page.touch('touchStart', [gap]);
  for (let i = 1; i <= 8; i++) {
    await sleep(16);
    await page.touch('touchMove', [{ x: gap.x, y: gap.y + i * 12 }]);
  }
  await page.touch('touchEnd', []);
  await sleep(400);
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), 'Definition of casa', 'the scroll left the panel open');
  await page.tapOutsidePopup();
}

/** RT5: a translation that cannot start ends with a message, and Show the Spanish stays where it was (rule 2). */
export async function aTranslationThatCannotStartSaysSoWithoutMovingTheButton(ctx) {
  for (const size of [TALL, DESKTOP]) {
    const page = await openBook(ctx, { size });
    await define(page, 'vivía');
    await page.waitFor(() => window.__e2e.popup() && !window.__e2e.popup().querySelector('.hl-popup-loading'), { message: 'the panel' });
    await page.clickButton('Translate the sentence', { within: '.hl-popup', partial: true });
    const button = () => page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.here-translate')));
    await page.waitFor(() => /Show the Spanish/.test(window.__e2e.popup().querySelector('.here-translate')?.textContent ?? ''), { message: 'Show the Spanish' });
    await page.settled({ atLeast: 400 });
    const before = await button();
    await page.waitFor(() => window.__e2e.popup().querySelector('.phrase-translation-compact .phrase-translation-actions'), { message: 'the message', timeout: 12_000 });
    await page.settled({ atLeast: 400 });
    await shot(page, `rt5-no-translation-${size.mobile === false ? 'desktop' : 'phone'}`);
    const after = await button();
    const texts = await page.evaluate(() => window.__e2e.popup().querySelector('.phrase-translation-compact').textContent);
    assert.match(texts, /Could not get a translation here\./);
    assert.match(texts, /Google Translate/);
    assert.ok(Math.abs(after.y - before.y) <= 1 && Math.abs(after.x - before.x) <= 1, `Show the Spanish stays put (${before.x},${before.y} → ${after.x},${after.y})`);
    await page.close();
  }
}

// ─── 7. One outline at a time ─────────────────────────────────────────

export async function oneOutlineAfterSteppingAwayFromAPhrase(ctx) {
  const page = await openBook(ctx);
  await select(page, await wordsFrom(page, 'vivía', 3));
  assert.deepEqual(await outlines(page), ['dark'], 'the phrase is outlined');
  // Next from the phrase: the word after it, and the phrase's outline goes.
  await page.clickButton('Next', { within: '.hl-popup', partial: true });
  await page.waitFor(() => (window.__e2e.popupLabel() ?? '').startsWith('Definition of'), { message: 'a word after the phrase' });
  assert.deepEqual(await outlines(page), [], 'no phrase outline once a word outside it is open');
  // Closing does not bring the phrase back.
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  await page.settled({ atLeast: 200 });
  assert.equal(await popupLabel(page), null, 'the phrase sheet does not come back');

  // A long press on another word while the phrase's sheet is open.
  await select(page, await wordsFrom(page, 'vivía', 3));
  const casa = await page.wordRect('casa', 0);
  await page.longPress(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'casa' });
  assert.deepEqual(await outlines(page), [], 'a long press elsewhere: no phrase outline');
  await page.key('Escape');

  // One of the phrase's own words, opened from its sheet: the outline stays, quiet; stepping out of the phrase removes it.
  await select(page, await wordsFrom(page, 'vivía', 3));
  await page.clickButton('Words', { within: '.hl-popup .word-panel-tabs' });
  const line = await page.waitFor(() => { const w = window.__e2e.popup()?.querySelector('.phrase-word'); return w ? window.__e2e.rect(w) : null; }, { message: 'the word lines' });
  await page.click(line.x, line.y);
  await page.waitFor(() => (window.__e2e.popupLabel() ?? '').startsWith('Definition of'), { message: 'a word of the phrase' });
  assert.deepEqual(await outlines(page), ['quiet'], 'the phrase is outlined quietly while its word is open');
  for (let i = 0; i < 4 && (await outlines(page)).length > 0; i++) {
    const label = await popupLabel(page);
    await page.clickButton('Next', { within: '.hl-popup', partial: true });
    await page.waitFor((l) => window.__e2e.popupLabel() !== l, { message: 'the next word' }, label);
    await page.settled({ atLeast: 100 });
  }
  assert.deepEqual(await outlines(page), [], 'stepping out of the phrase removes its outline');
}

// ─── 5. Previous and Next from a phrase ───────────────────────────────

/** Where Next (1) or Previous (-1) goes from a phrase, and where it goes from the phrase's last (first) word in the word-by-word mode. */
async function stepsFromPhrase(page, dir, byKey) {
  const run = await wordsFrom(page, 'vivía', 3);
  await select(page, run);
  const name = dir === 1 ? 'Next' : 'Previous';
  if (byKey) await page.key(dir === 1 ? 'n' : 'p');
  else await page.clickButton(name, { within: '.hl-popup', partial: true });
  await page.waitFor(() => (window.__e2e.popupLabel() ?? '').startsWith('Definition of'), { message: `${name} from the phrase` });
  const fromPhrase = await popupLabel(page);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  // Closed without a level, the phrase was not saved (Ane, 4 Dec): nothing to undo.
  // The same step from the phrase's end word, in the word-by-word mode.
  const end = dir === 1 ? run.at(-1) : run[0];
  await define(page, end.text);
  // A word's ‹ and › are on its low word panel, not on the page (WP7).
  if (!byKey) await backToTheBook(page);
  if (byKey) await page.key(dir === 1 ? 'n' : 'p');
  else await page.clickButton(name, { within: '.hl-popup', partial: true });
  await page.waitFor((t) => window.__e2e.popupLabel() !== `Definition of ${t}`, { message: `${name} from ${end.text}` }, end.text);
  const fromWord = await popupLabel(page);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  return { fromPhrase, fromWord };
}

export async function previousAndNextFromAPhraseByTouchAndKeys(ctx) {
  for (const [size, byKey] of [[TALL, false], [DESKTOP, true]]) {
    const page = await openBook(ctx, { size });
    for (const dir of [1, -1]) {
      const { fromPhrase, fromWord } = await stepsFromPhrase(page, dir, byKey);
      assert.equal(fromPhrase, fromWord, `${byKey ? 'key' : 'button'} ${dir === 1 ? 'Next' : 'Previous'}: the same stop as from the phrase's end word`);
    }
    await page.close();
  }
}

// ─── 4. Room for three lines on a small phone ─────────────────────────

export async function threeLinesOfRoomOnASmallPhone(ctx) {
  await withLongEntries(ctx, ['cabaña'], async () => {
    for (const count of [3, 5, 6]) {
      for (const size of [SMALL, TALL]) {
        const label = `${count} levels, ${size.width} × ${size.height}`;
        const page = await openBook(ctx, { size, count, mountain: true });
        // A word with a long entry.
        await define(page, 'cabaña');
        assertRoom(await sheetRoom(page), `${label}, word`);
        const word = await sheetRoom(page);
        // Two rows of levels (5 or 6, study 3B) take a row more than the 70 % the sheet otherwise keeps to on the smallest phone.
        assert.ok(word.sheet <= 0.75 * word.visible + 1, `${label}: the word's sheet is at most 75 % of the screen (${word.sheet})`);
        await page.key('Escape');
        // A new phrase, then saved, then a partial match of it ("Like your phrase").
        await select(page, await wordsFrom(page, 'Sin', 3));
        assertRoom(await sheetRoom(page), `${label}, new phrase`);
        await choose(page, 'Learning');
        await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'saved' });
        await page.settled({ atLeast: 200 });
        assertRoom(await sheetRoom(page), `${label}, saved phrase`);
        await page.tapOutsidePopup();
        await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length >= 1, { message: 'partial matches' });
        await select(page, await wordsFrom(page, 'dieron', 2));
        await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-like'), { message: '"Like your phrase"' });
        await page.settled({ atLeast: 200 });
        const like = await sheetRoom(page);
        assertRoom(like, `${label}, like your phrase`);
        const likeLines = await page.evaluate(() => {
          const el = window.__e2e.popup().querySelector('.hl-popup-like');
          return el.getBoundingClientRect().height;
        });
        // The question on one line, its two answers small buttons (kind 5) that take a row each on a small phone.
        assert.ok(likeLines <= 3 * 40 + 1, `${label}: "Like your phrase" takes three rows at most (${likeLines} px)`);
        await page.close();
      }
    }
  });
}

// ─── Screenshots for the owner's review ───────────────────────────────

export async function screenshotsForTheOwner(ctx) {
  if (!SHOTS) return;
  await withLongEntries(ctx, ['cabaña'], async () => {
    for (const theme of ['light', 'dark']) {
      for (const size of [SMALL, TALL]) {
        for (const count of theme === 'light' ? [5, 6] : [5]) {
          const tag = `${size.height}-${count}lv-${theme}`;
          const page = await openBook(ctx, { size, count, theme, mountain: true });
          await define(page, 'cabaña');
          await shot(page, `${tag}-01-word-long`);
          await page.key('Escape');
          await define(page, 'mostraba');
          await shot(page, `${tag}-02-word`);
          await page.key('Escape');
          await select(page, await wordsFrom(page, 'Sin', 3));
          await shot(page, `${tag}-03-phrase-new`);
          await choose(page, 'Learning');
          await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'saved' });
          await shot(page, `${tag}-06-phrase-saved`);
          await page.tapOutsidePopup();
          await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length >= 1, { message: 'partial matches' });
          await select(page, await wordsFrom(page, 'dieron', 2));
          await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-like'), { message: '"Like your phrase"' });
          await shot(page, `${tag}-07-phrase-like`);
          await page.key('Escape');
          if (count === 5) {
            // The note view, with the keyboard area simulated (a visual viewport 300 px shorter, drawn grey).
            await page.evaluate(() => {
              const fake = new EventTarget();
              const state = { height: innerHeight };
              Object.defineProperties(fake, {
                width: { get: () => innerWidth },
                height: { get: () => state.height },
                offsetTop: { get: () => 0 },
                offsetLeft: { get: () => 0 },
                scale: { get: () => 1 },
              });
              Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fake });
              window.__keyboard = () => {
                state.height = innerHeight - 300;
                const board = document.createElement('div');
                board.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:300px;background:#8f949c;z-index:2147483647;display:grid;place-items:center;font:600 16px system-ui;color:#fff';
                board.textContent = 'keyboard (simulated)';
                document.body.append(board);
                fake.dispatchEvent(new Event('resize'));
              };
            });
            await define(page, 'mostraba');
            await page.evaluate(() => window.__e2e.popup().querySelector('.hl-note-add').scrollIntoView({ block: 'nearest' }));
            const add = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.hl-note-add')));
            await page.click(add.x, add.y);
            await page.waitFor(() => document.activeElement?.classList.contains('hl-note-input'), { message: 'the note field' });
            await page.evaluate(() => window.__keyboard());
            for (const c of 'shown, as in the walls showed no sign') await page.key(c);
            await shot(page, `${tag}-08-note-view-keyboard`);
          }
          await page.close();
        }
      }
    }
  });
}
