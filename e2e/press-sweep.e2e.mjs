/**
 * Ane's rule for the whole app, not screen by screen (snag audit, root cause RC1): a button just pressed, if it is
 * still on screen, stays exactly under the finger or the pointer. Each test opens one screen, presses every button on
 * it in turn (leaving out the ones that delete, download or open a file chooser), and checks that the pressed button,
 * when it is still there, has not moved: right after the press and again once passing lines (Undo, a state line) have
 * had time to go. A screen that closes is opened again before the next button.
 */
import assert from 'node:assert/strict';

const PHONE = {};
const DESKTOP = { width: 1280, height: 800, mobile: false };

/**
 * Buttons not pressed: they delete, download, leave the app, or open the system's file chooser. "Split" changes the
 * book's words for good (the word swept is gone after it). "Expand definition" is the sheet's own top edge: it rises
 * with the sheet, as a sheet's grabber does.
 */
const SKIP = /forget|delete|clear|remove|reset|back up|open a backup|backup file|open an epub|choose|download|report|say hello|sign|google|wiktionary|online|start over|undo this sort|^split$|^expand definition$/i;

/** How far a button may move, in CSS px, for rounding. */
const TOLERANCE = 1;
/** A passing line (an Undo, a state line) goes after about 5 s; the second look comes after it. */
const LATE_MS = 6000;

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

/** After a step: at least `ms` (the old fixed sleep), and on until nothing moves (Page.settled). */
const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** Every visible, enabled button in the given container (document or the reader's shadow root), with a name and where it is. */
function buttonsIn(page, within) {
  return page.evaluate(
    (selector, skip) => {
      const scope = selector ? [...document.querySelectorAll(selector)].filter((e) => e.getBoundingClientRect().height > 0).at(-1) : document;
      if (!scope) return [];
      const re = new RegExp(skip, 'i');
      const all = [...scope.querySelectorAll('button, [role="button"], [role="radio"], [role="tab"]')];
      return all
        .filter((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true')
        .map((b) => {
          const r = b.getBoundingClientRect();
          const name = (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ');
          return { name, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
        })
        .filter((b) => b.name && !re.test(b.name) && b.w > 0 && b.h > 0 && b.y >= 0 && b.y + b.h <= innerHeight && b.x >= 0 && b.x + b.w <= innerWidth);
    },
    within,
    SKIP.source,
  );
}

/** Where the pressed button (marked with data-sweep) is now; null when it is gone or off screen. */
function findAgain(page) {
  return page.evaluate(() => {
    const e = document.querySelector('[data-sweep]');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) return null;
    return { x: Math.round(r.left), y: Math.round(r.top) };
  });
}

/** Mark the button about to be pressed: the one with that name nearest to where it was listed. */
function mark(page, within, b) {
  return page.evaluate(
    (selector, b) => {
      document.querySelectorAll('[data-sweep]').forEach((e) => e.removeAttribute('data-sweep'));
      const scope = selector ? [...document.querySelectorAll(selector)].filter((e) => e.getBoundingClientRect().height > 0).at(-1) : document;
      const same = [...(scope?.querySelectorAll('button, [role="button"], [role="radio"], [role="tab"]') ?? [])]
        .filter((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ') === b.name)
        .sort((p, q) => Math.abs(p.getBoundingClientRect().top - b.y) - Math.abs(q.getBoundingClientRect().top - b.y));
      same[0]?.setAttribute('data-sweep', '');
    },
    within,
    b,
  );
}

/**
 * Press each button of the screen `open` brings up, one at a time, and collect every one that moved. `within` narrows
 * the buttons to the screen's own. Returns lines such as "Known: moved 0, -36 after 6 s".
 */
async function sweep(page, { open, within, isOpen, late = false }) {
  await open();
  const moved = [];
  const pressed = new Set();
  for (let round = 0; round < 40; round++) {
    if (!(await isOpen())) await open();
    const next = (await buttonsIn(page, within)).find((b) => !pressed.has(b.name));
    if (!next) break;
    pressed.add(next.name);
    await mark(page, within, next);
    await page.click(next.x + next.w / 2, next.y + next.h / 2);
    await settle(page);
    const soon = await findAgain(page);
    if (soon && (Math.abs(soon.x - next.x) > TOLERANCE || Math.abs(soon.y - next.y) > TOLERANCE)) moved.push(`${next.name}: moved ${soon.x - next.x}, ${soon.y - next.y}`);
    if (late && soon && round < 6) {
      await settle(page, LATE_MS);
      const after = await findAgain(page);
      if (after && (Math.abs(after.x - soon.x) > TOLERANCE || Math.abs(after.y - soon.y) > TOLERANCE)) moved.push(`${next.name}: moved ${after.x - soon.x}, ${after.y - soon.y} a few seconds after the press`);
    }
  }
  return { moved, pressed: [...pressed] };
}

async function openTestBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

function report(name, result) {
  console.log(`       ${name}: pressed ${result.pressed.length}: ${result.pressed.join(' | ')}`);
  assert.deepEqual(result.moved, [], `${name}: buttons moved after their press:\n  ${result.moved.join('\n  ')}`);
}

export async function phoneWordPanelButtonsStay(ctx) {
  const page = await openTestBook(ctx, PHONE);
  const result = await sweep(page, {
    within: '.hl-popup[role="dialog"]',
    isOpen: () => page.evaluate(() => document.querySelector('.hl-popup[role="dialog"]') !== null),
    open: async () => {
      const rect = await page.wordRect('casa', 0, { scroll: true });
      await page.longPress(rect.x, rect.y);
      await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
      await settle(page, 600);
    },
    late: true,
  });
  report('word panel', result);
}

/** After a mark, the level buttons, the arrows and Close stay put: at once, and once the message line has gone (round A). */
export async function phoneWordPanelLevelsStayAfterAMark(ctx) {
  const page = await openTestBook(ctx, PHONE);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  await settle(page, 600);
  const places = () =>
    page.evaluate(() =>
      [...window.__e2e.popup().querySelectorAll('.level-band-row button, .panel-nav button')].map((b) => {
        const r = b.getBoundingClientRect();
        return `${b.getAttribute('aria-label') || b.textContent.trim()} ${Math.round(r.left)},${Math.round(r.top)}`;
      }),
    );
  for (const level of ['Learning', 'Known', 'Unknown']) {
    const before = await places();
    await page.clickButton(level, { within: '.hl-popup' });
    await settle(page, 400);
    assert.deepEqual(await places(), before, `right after ${level}`);
    await settle(page, LATE_MS);
    assert.deepEqual(await places(), before, `a few seconds after ${level}`);
  }
}

export async function phoneSettingsButtonsStay(ctx) {
  const page = await openTestBook(ctx, PHONE);
  const result = await sweep(page, {
    within: 'dialog.settings-book',
    isOpen: () => page.evaluate(() => document.querySelector('dialog.settings-book[open]') !== null),
    open: async () => {
      await page.openPlace('Settings');
      await settle(page, 600);
    },
  });
  report('Settings', result);
}

export async function phoneVocabularyButtonsStay(ctx) {
  const page = await openTestBook(ctx, PHONE);
  const result = await sweep(page, {
    within: '#vocab-panel',
    isOpen: () => page.evaluate(() => document.querySelector('#vocab-panel.open') !== null),
    open: async () => {
      await page.openPlace('Vocabulary');
      await settle(page, 600);
    },
  });
  report('Vocabulary', result);
}

export async function phonePracticeButtonsStay(ctx) {
  const page = await openTestBook(ctx, PHONE);
  for (const word of ['casa', 'ventana', 'jardín', 'carta', 'puerta']) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.longPress(rect.x, rect.y);
    await page.waitFor(() => window.__e2e.popup(), { message: `the panel of "${word}"` });
    await page.clickButton('Learning', { within: '.hl-popup', partial: true });
    await settle(page, 300);
    await page.key('Escape');
    await settle(page, 300);
    // The note for beginners comes after a few lookups and may cover the next word.
    if (await page.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Got it'))) await page.clickButton('Got it');
  }
  const result = await sweep(page, {
    within: 'dialog.modal[open]',
    isOpen: () => page.evaluate(() => document.querySelector('dialog.modal[open]') !== null),
    open: async () => {
      await page.openPlace('Practice');
      await settle(page, 600);
    },
  });
  report('Practice', result);
}

export async function desktopSettingsButtonsStay(ctx) {
  const page = await openTestBook(ctx, DESKTOP);
  const result = await sweep(page, {
    within: 'dialog.settings-book',
    isOpen: () => page.evaluate(() => document.querySelector('dialog.settings-book[open]') !== null),
    open: async () => {
      await page.openPlace('Settings');
      await settle(page, 600);
    },
  });
  report('Settings, laptop', result);
}

/** Where the element matching `selector` is, to the pixel; null when there is none on screen. */
function boxOf(page, selector) {
  return page.evaluate((s) => {
    const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().height > 0);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
  }, selector);
}

function assertSamePlace(before, after, what) {
  assert.ok(after, `${what}: gone after its press`);
  for (const side of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(after[side] - before[side]) <= TOLERANCE, `${what}: moved from ${JSON.stringify(before)} to ${JSON.stringify(after)}`);
}

/**
 * Closing an open level card at the foot of Settings makes the page shorter while it is scrolled to its end: the
 * browser pulls the page down, and the card's button with it (63 px on a laptop, 7 Dec). The page now gets room at its
 * foot, so the button stays where it was pressed; the room goes again as the reader scrolls back up.
 */
async function levelCardClosesInPlace(ctx, size) {
  const page = await openTestBook(ctx, size);
  await page.openPlace('Settings');
  await settle(page, 600);
  await page.clickButton('Levels and how they look', { partial: true });
  await settle(page, 600);
  const selector = 'dialog.settings-book .level-card-open[aria-label="Change Learning"]';
  let pressed = 0;
  for (const scroll of [300, 150, 'end']) {
    // Unknown's and Learning's cards open, Known's closed, the page scrolled down.
    for (const [name, open] of [['Unknown', true], ['Learning', true], ['Known', false]]) {
      await page.evaluate(
        (n, open) => {
          const button = [...document.querySelectorAll(`dialog.settings-book [aria-label="Change ${n}"]`)].find((x) => x.getBoundingClientRect().height > 0);
          if ((button.getAttribute('aria-expanded') === 'true') !== open) button.click();
        },
        name,
        open,
      );
      await settle(page, 300);
    }
    await page.evaluate(
      (s, scroll) => {
        const button = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().height > 0);
        let at = button.parentElement;
        while (at && !(['auto', 'scroll'].includes(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight)) at = at.parentElement;
        window.__levelScroller = at;
        at.scrollTop = scroll === 'end' ? at.scrollHeight : scroll;
      },
      selector,
      scroll,
    );
    await settle(page, 400);
    const before = await boxOf(page, selector);
    const view = await page.evaluate(() => {
      const r = window.__levelScroller.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    });
    if (!before || before.y < view.top || before.y + before.h > view.bottom) continue;
    // Not under the sample page that stays at the top of Settings.
    const onTop = await page.evaluate((s, x, y) => !!document.elementFromPoint(x, y)?.closest(s), selector, before.x + before.w / 2, before.y + before.h / 2);
    if (!onTop) continue;
    pressed++;
    await page.click(before.x + before.w / 2, before.y + before.h / 2);
    await settle(page, 500);
    const expanded = await page.evaluate((s) => [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().height > 0).getAttribute('aria-expanded'), selector);
    assert.equal(expanded, 'false', `Learning's card closed (scrolled to ${scroll})`);
    assertSamePlace(before, await boxOf(page, selector), `Change Learning, scrolled to ${scroll}`);
  }
  assert.ok(pressed > 0, "Learning's card button was on screen");
  // The room given at the foot goes once the reader scrolls back up.
  await page.evaluate(() => (window.__levelScroller.scrollTop = 0));
  await settle(page, 300);
  assert.equal(await page.evaluate(() => window.__levelScroller.style.paddingBottom), '', 'the room at the foot is gone after scrolling up');
}

export async function phoneLevelCardClosesInPlace(ctx) {
  await levelCardClosesInPlace(ctx, PHONE);
}

export async function desktopLevelCardClosesInPlace(ctx) {
  await levelCardClosesInPlace(ctx, DESKTOP);
}

/** Tap unknown words of different lengths on the first screen, so the word list has rows (a tap marks Learning in these tests). */
async function markWords(page, words) {
  for (const word of words) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l !== '0'), { message: `"${word}" marked` }, word);
    if (await page.evaluate(() => document.querySelector('.hl-popup[role="dialog"]') !== null)) await page.key('Escape');
    await settle(page, 150);
  }
}

/**
 * On a word's page the buttons before and after it in the list took the width of the neighbour's name, so stepping
 * through the list (from the first rows down, and back) moved the button just pressed by up to 70 px (R19). Both now
 * keep one width whatever the names.
 */
async function wordStepsStayPut(ctx, size) {
  const page = await openTestBook(ctx, size);
  // Newest first in Recent: the list reads el, ventana, mañana, cada, jardín, agua, la.
  await markWords(page, ['la', 'agua', 'jardín', 'cada', 'mañana', 'ventana', 'el']);
  await page.openPlace('Vocabulary');
  await settle(page, 600);
  const first = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row-btn')));
  await page.click(first.x, first.y);
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-next'), { message: "the first word's page" });
  await settle(page, 500);
  for (const side of ['next', 'previous']) {
    for (let step = 0; step < 5; step++) {
      const selector = `#vocab-panel .vt-word-${side}`;
      if (await page.evaluate((s) => document.querySelector(s).disabled, selector)) break;
      const before = await boxOf(page, selector);
      const other = await boxOf(page, `#vocab-panel .vt-word-${side === 'next' ? 'previous' : 'next'}`);
      await page.click(before.x + before.w / 2, before.y + before.h / 2);
      await settle(page, 400);
      assertSamePlace(before, await boxOf(page, selector), `${side === 'next' ? 'Next' : 'Previous'} word, step ${step + 1}`);
      assertSamePlace(other, await boxOf(page, `#vocab-panel .vt-word-${side === 'next' ? 'previous' : 'next'}`), `the other step button, step ${step + 1}`);
    }
  }
}

export async function phoneWordPageStepsStayPut(ctx) {
  await wordStepsStayPut(ctx, PHONE);
}

export async function desktopWordPageStepsStayPut(ctx) {
  await wordStepsStayPut(ctx, DESKTOP);
}
