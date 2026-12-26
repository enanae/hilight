/**
 * The menu of levels on a phone (gestures.ts, levels/strip.ts, LevelRing.tsx),
 * with today's gestures ('ring', which the test pages start with): a finger
 * held on a word for 500 ms, then slid more than 12 px without lifting, opens
 * a strip of the reader's levels above it; lifting on a level sets it,
 * lifting back on the word or outside the strip chooses nothing.
 * A hold released without sliding opens the definition when the finger
 * lifts. Phone size with touch. With RING_SHOTS set to a folder, the tests
 * write screenshots there (every colour scheme for the edge test).
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';
import { setTimeout as sleep } from 'node:timers/promises';

const SHOTS = process.env.RING_SHOTS ?? '';

export const knownDefects = {};

const LEVELS = {
  3: [
    { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
    { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
    { id: 2, name: 'Known', color: 'green', style: 'none' },
  ],
  4: [
    { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
    { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
    { id: 3, name: 'Useful nouns', color: 'blue', style: 'text' },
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

/** A phone page with `count` levels and the given stored settings, with a book open. */
async function openWith(ctx, { count = 3, book = ctx.books.spanish, settings = {} } = {}) {
  // The ring of levels comes with "A tap on a word: Marks it" (a long press and a slide), not a new reader's hold menu.
  const page = await ctx.newPage({ gestures: 'ring' });
  await page.goto(ctx.appUrl);
  await page.evaluate(
    (levels, more) => {
      localStorage.setItem('hilight-levels', JSON.stringify(levels));
      for (const [key, value] of Object.entries(more)) localStorage.setItem(key, value);
    },
    LEVELS[count],
    settings,
  );
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  return page;
}

/** Points every `step` px from a to b, a excluded. */
function path(a, b, step = 6) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
  return Array.from({ length: n }, (_, i) => ({ x: a.x + ((b.x - a.x) * (i + 1)) / n, y: a.y + ((b.y - a.y) * (i + 1)) / n }));
}

/** Each point kept a pixel inside the screen: Chrome does not answer a touch outside it. */
async function moveThrough(page, points) {
  for (const point of points) {
    const p = { x: Math.min(374, Math.max(1, point.x)), y: Math.min(811, Math.max(1, point.y)) };
    await page.moveFinger([p]);
  }
}

/** Put a finger down on (x, y) and hold it still for `ms`. */
async function hold(page, at, ms = 700) {
  await page.touch('touchStart', [at]);
  await sleep(ms);
}

async function lift(page) {
  await page.touch('touchEnd', []);
  await page.settled();
}

/** The strip on screen: its box, the level shown as chosen and as current, and its labels; null when closed. */
function ringState(page) {
  return page.evaluate(() => {
    const ring = document.querySelector('.level-ring');
    if (!ring) return null;
    const r = ring.getBoundingClientRect();
    const labels = [...ring.querySelectorAll('.level-ring-label')];
    return {
      box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
      hover: labels.findIndex((l) => l.classList.contains('hover')),
      current: labels.findIndex((l) => l.classList.contains('current')),
      labels: labels.map((l) => l.textContent),
      labelBoxes: labels.map((l) => {
        const b = l.getBoundingClientRect();
        return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
      }),
      hidden: ring.getAttribute('aria-hidden'),
    };
  });
}

/** The middle of the cell of level i in the open strip (its label fills the cell). */
function cellPoint(ring, i) {
  const b = ring.labelBoxes[i];
  return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
}

/** Hold the word at `at`, slide 16 px up to open the ring, and return its state. */
async function openRing(page, at, { dx = 0, dy = -16 } = {}) {
  await hold(page, at);
  await moveThrough(page, path(at, { x: at.x + dx, y: at.y + dy }));
  return page.waitFor(() => document.querySelector('.level-ring') && true, { message: 'the ring' }).then(() => ringState(page));
}

const scrollTop = (page) => page.evaluate(() => window.__e2e.scroller().scrollTop);
const levelOf = (page, word) => page.evaluate((w) => window.__e2e.levelsOf(w)[0], word);

export async function phoneHoldSlideSetsEachOfSixLevels(ctx) {
  const page = await openWith(ctx, { count: 6 });
  const word = await page.wordRect('casa', 0, { scroll: true });
  assert.ok(word, 'casa is on screen');
  const ids = LEVELS[6].map((l) => l.id);
  // Each of the six sectors in turn, from whatever level the word has.
  for (const [i, id] of [[4, 4], [1, 1], [5, 2], [2, 3], [3, 5], [0, 0]].map(([i]) => [i, ids[i]])) {
    const at = await page.wordRect('casa', 0);
    const before = await levelOf(page, 'casa');
    const ring = await openRing(page, at);
    assert.deepEqual(ring.labels, LEVELS[6].map((l) => l.name), 'the six levels in order, unknown first on the left');
    assert.equal(ring.hidden, 'true', 'the ring is hidden from screen readers');
    assert.equal(ring.current, ids.indexOf(Number(before)), 'the current level is marked');
    const target = cellPoint(ring, i);
    await moveThrough(page, path({ x: at.x, y: at.y - 16 }, target));
    assert.equal((await ringState(page)).hover, i, `sector ${i} is shown as chosen under the finger`);
    if (SHOTS && i === 4) await page.screenshot(`${SHOTS}/ring-6-choosing-light.png`);
    await lift(page);
    await page.waitFor((w, l) => window.__e2e.levelsOf(w).every((x) => x === String(l)), { message: `casa set to level ${id} by sector ${i}` }, 'casa', id);
    assert.equal(await page.evaluate(() => document.querySelector('.level-ring')), null, 'the ring closed');
    assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no definition opened');
    // A level change shows no message (Ane, 9 Dec): the word's mark is the sign.
    await page.settled({ atLeast: 300 });
    assert.equal(await page.evaluate(() => document.querySelectorAll('.message-line, .notice-toast').length), 0, 'no message after the ring');
  }
}

export async function phoneRingLiftInTheMiddleOrOutsideCancels(ctx) {
  const page = await openWith(ctx, { count: 4 });
  const at = await page.wordRect('casa', 0, { scroll: true });
  const before = await levelOf(page, 'casa');
  // Up into a level and back onto the word.
  let ring = await openRing(page, at);
  await moveThrough(page, path({ x: at.x, y: at.y - 16 }, cellPoint(ring, 1)));
  assert.equal((await ringState(page)).hover, 1);
  await moveThrough(page, path(cellPoint(ring, 1), { x: at.x, y: at.y }));
  assert.equal((await ringState(page)).hover, -1, 'nothing chosen back on the word');
  await lift(page);
  assert.equal(await page.evaluate(() => document.querySelector('.level-ring')), null, 'the ring closed');
  assert.equal(await levelOf(page, 'casa'), before, 'the level did not change');
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no definition');
  // A user-testing finding: a cancelled slide looked like it might have done something. The word shakes its head.
  await page.waitFor(() => window.__e2e.words().some((s) => s.classList.contains('hl-unchanged')), { message: 'the word shows nothing changed' });
  // Past the outer edge.
  const again = await page.wordRect('casa', 0);
  ring = await openRing(page, again);
  await moveThrough(page, path({ x: again.x, y: again.y - 16 }, { x: again.x, y: ring.box.top - 60 }));
  assert.equal((await ringState(page)).hover, -1, 'nothing chosen outside');
  await lift(page);
  assert.equal(await levelOf(page, 'casa'), before, 'still the same level');
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'still no definition');
}

/** Hold without sliding: the definition, when the finger lifts. The time from the lift to the popup is measured. */
export async function phoneHoldAndLiftOpensTheDefinition(ctx) {
  const page = await openWith(ctx);
  const at = await page.wordRect('casa', 0, { scroll: true });
  await page.evaluate(() => {
    window.__lift = { up: 0, shown: 0, frames: 0 };
    const countFrames = () => {
      if (window.__lift.shown) return;
      window.__lift.frames += 1;
      requestAnimationFrame(countFrames);
    };
    addEventListener('pointerup', () => {
      window.__lift.up = performance.now();
      requestAnimationFrame(countFrames);
    }, { capture: true });
    new MutationObserver(() => {
      if (!window.__lift.shown && window.__lift.up && document.querySelector('.hl-popup')) window.__lift.shown = performance.now();
    }).observe(document.body, { childList: true, subtree: true });
  });
  await hold(page, at, 900);
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'nothing opens while the finger is still down');
  assert.ok(await page.evaluate(() => window.__e2e.words('casa')[0].classList.contains('hl-held')), 'the held word has its outline');
  // A finger never stays perfectly still: a few px are still a hold.
  await moveThrough(page, [{ x: at.x + 4, y: at.y + 3 }]);
  await lift(page);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the definition of casa' });
  const { up, shown, frames } = await page.evaluate(() => window.__lift);
  assert.ok(up > 0 && shown > 0, 'timed');
  ctx.measure('definition after the finger lifts', Math.round(shown - up), 'ms');
  // Judged in frames, not milliseconds: a machine busy for a moment draws each one later.
  assert.ok(frames <= 2, `the definition comes at once when the finger lifts, not after a pause (${frames} frames, ${Math.round(shown - up)} ms)`);
  assert.equal(await page.evaluate(() => document.querySelector('.level-ring')), null, 'no ring');
}

export async function phoneSlideBeforeTheHoldTimeStillSelectsAPhrase(ctx) {
  const page = await openWith(ctx);
  const words = await page.evaluate(() => {
    const h = window.__e2e;
    const all = h.words();
    const first = all.findIndex((s) => h.inView(s) && s.textContent === 'Marta');
    return all.slice(first, first + 3).map((s) => h.rect(s));
  });
  // Held for 350 ms, then slid along the line: a phrase, not the ring.
  await hold(page, words[0], 350);
  await moveThrough(page, path(words[0], words[2], 8));
  await lift(page);
  const label = await page.waitFor(() => window.__e2e.popupLabel(), { message: 'the phrase sheet' });
  assert.equal(label, 'Phrase: Marta vivía en');
  assert.equal(await page.evaluate(() => document.querySelector('.level-ring')), null, 'no ring');
}

export async function phoneSwipeScrollsButNotWhileTheRingIsOpen(ctx) {
  const page = await openWith(ctx);
  // The "casa" of the first paragraph, not the one in the heading, so that there is room to scroll.
  const at = await page.wordRect('casa', 1, { scroll: true });
  // A swipe up from the word scrolls the page.
  let top = await scrollTop(page);
  await page.touch('touchStart', [at]);
  await moveThrough(page, path(at, { x: at.x + 4, y: at.y - 300 }, 15));
  await lift(page);
  await page.waitFor((t) => window.__e2e.scroller().scrollTop > t + 100, { message: 'the page scrolled by the swipe' }, top);
  // The same swipe after a hold: the ring, and the page stays.
  const held = await page.wordRect('casa', 1, { scroll: true });
  await page.settled({ atLeast: 200 });
  top = await scrollTop(page);
  await page.evaluate(() => {
    window.__moves = { all: 0, cancelled: 0 };
    addEventListener('touchmove', (e) => {
      window.__moves.all++;
      if (e.defaultPrevented) window.__moves.cancelled++;
    });
  });
  await hold(page, held);
  await moveThrough(page, path(held, { x: held.x + 4, y: held.y - 300 }, 15));
  assert.ok(await ringState(page), 'the ring is open');
  assert.ok(Math.abs((await scrollTop(page)) - top) < 2, 'the page did not scroll while the ring was open');
  const selected = await page.evaluate(() => String(getSelection()));
  assert.equal(selected, '', 'no text is selected');
  await lift(page);
  const moves = await page.evaluate(() => window.__moves);
  assert.ok(moves.all > 10 && moves.cancelled === moves.all, `every touchmove after the hold was cancelled: ${JSON.stringify(moves)}`);
  assert.ok(Math.abs((await scrollTop(page)) - top) < 2, 'the page did not scroll after either');
}

/** A word on screen near an edge: the last word of a line near the right edge, or the lowest word on screen. */
function wordNear(page, edge) {
  return page.evaluate((e) => {
    const h = window.__e2e;
    const area = h.scroller().getBoundingClientRect();
    const shown = h.words().filter((s) => {
      const r = s.getBoundingClientRect();
      return r.top > area.top + 4 && r.bottom < area.bottom - 4 && r.left >= 0 && r.right <= innerWidth && s.dataset.level !== undefined && !s.dataset.name;
    });
    const pick = e === 'right' ? shown.reduce((a, b) => (b.getBoundingClientRect().right > a.getBoundingClientRect().right ? b : a)) : shown.reduce((a, b) => (b.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom ? b : a));
    return { ...h.rect(pick), text: pick.textContent };
  }, edge);
}

/** The ring stays whole on screen and inside the reading area in the middle and near the right and bottom edges, with 3, 4 and 6 levels. */
async function staysWholeNearTheEdges(ctx, count) {
  const themes = SHOTS ? ['light', 'sepia', 'dark'] : ['light'];
  {
    for (const theme of themes) {
      const page = await openWith(ctx, { count, settings: { 'hilight-theme': theme } });
      const area = await page.evaluate(() => {
        const r = window.__e2e.scroller().getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      });
      for (const where of ['middle', 'right', 'bottom']) {
        const at = where === 'middle' ? await page.wordRect('casa', 0, { scroll: true }) : await wordNear(page, where);
        // Slid toward the middle of the screen, as a thumb near an edge would.
        const ring = await openRing(page, at, where === 'bottom' ? { dx: 0, dy: -16 } : where === 'right' ? { dx: -16, dy: 0 } : {});
        const { box } = ring;
        assert.ok(box.left >= 0 && box.top >= 0 && box.right <= 375 && box.bottom <= 812, `${count} levels, ${where}: the strip is on screen ${JSON.stringify(box)}`);
        assert.ok(box.top >= area.top && box.bottom <= area.bottom, `${count} levels, ${where}: inside the reading area ${JSON.stringify({ box, area })}`);
        assert.ok(box.bottom <= at.y - at.height / 2 || box.top >= at.y + at.height / 2, `${count} levels, ${where}: the word stays in view ${JSON.stringify({ box, at })}`);
        for (const label of ring.labelBoxes) assert.ok(label.left >= box.left - 1 && label.right <= box.right + 1, `${count} levels, ${where}: a label inside the ring`);
        // Each level can be reached from here: move to the last and see it chosen.
        const target = count - 1;
        await moveThrough(page, path({ x: at.x, y: at.y }, cellPoint(ring, target), 20));
        assert.equal((await ringState(page)).hover, target, `${count} levels, ${where}: the last sector is reachable`);
        if (SHOTS) await page.screenshot(`${SHOTS}/ring-${count}-${where}-${theme}.png`);
        // Back onto the word and lift: nothing changes.
        await moveThrough(page, path(cellPoint(ring, target), { x: at.x, y: at.y }, 20));
        await lift(page);
      }
      await page.close();
    }
  }
}

export async function phoneRingWithThreeLevelsStaysWholeNearTheEdges(ctx) {
  await staysWholeNearTheEdges(ctx, 3);
}
export async function phoneRingWithFourLevelsStaysWholeNearTheEdges(ctx) {
  await staysWholeNearTheEdges(ctx, 4);
}
export async function phoneRingWithSixLevelsStaysWholeNearTheEdges(ctx) {
  await staysWholeNearTheEdges(ctx, 6);
}

export async function phoneRingOnRightToLeftAndVerticalPages(ctx) {
  // Arabic, right to left.
  const page = await openWith(ctx, { count: 4, book: ctx.books.arabic });
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.dataset.level !== undefined && !s.dataset.name);
    return h.rect(span);
  });
  const ring = await openRing(page, word);
  await moveThrough(page, path({ x: word.x, y: word.y - 16 }, cellPoint(ring, 2)));
  assert.equal((await ringState(page)).hover, 2);
  if (SHOTS) await page.screenshot(`${SHOTS}/ring-4-arabic-light.png`);
  await lift(page);
  await page.waitFor(() => document.querySelector('.level-ring') === null, { message: 'the ring closed' });
  await page.close();

  // Japanese, vertical.
  const ja = await ctx.newPage({ gestures: 'ring' });
  await ja.goto(ctx.appUrl);
  await ja.evaluate((levels) => {
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' }));
    localStorage.setItem('hilight-levels', JSON.stringify(levels));
  }, LEVELS[6]);
  await ja.reload();
  await ja.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await ja.openBook(ctx.books.japanese);
  await ja.waitFor(() => getComputedStyle(window.__e2e.root().querySelector('.book-content')).writingMode.startsWith('vertical'), { message: 'vertical text' });
  const kana = await ja.evaluate(() => {
    const h = window.__e2e;
    const area = h.scroller().getBoundingClientRect();
    const span = h.words().find((s) => {
      const r = s.getBoundingClientRect();
      return r.left > 60 && r.right < innerWidth - 60 && r.top > area.top + 140 && r.bottom < area.bottom - 140 && !s.dataset.name;
    });
    return span ? { ...h.rect(span), word: span.dataset.word, level: span.dataset.level } : null;
  });
  assert.ok(kana, 'a word in the middle of the screen');
  const vring = await openRing(ja, kana, { dx: 16, dy: 0 });
  await moveThrough(ja, path({ x: kana.x + 16, y: kana.y }, cellPoint(vring, 1)));
  assert.equal((await ringState(ja)).hover, 1);
  if (SHOTS) await ja.screenshot(`${SHOTS}/ring-6-vertical-light.png`);
  await lift(ja);
  await ja.waitFor((w) => window.__e2e.root().querySelector(`.hl-word[data-word="${w}"]`)?.dataset.level === '1', { message: 'the word set to learning' }, kana.word);
}

/**
 * R.4: the mouse row of the gesture map (a click gives the meaning, stored as
 * the old "tap changes level" off) does not steer a finger: with the finger
 * row on "tap for level", a tap still moves the word, and the ring still sets it.
 */
export async function phoneMouseRowLeavesTheFingerTapAlone(ctx) {
  const page = await openWith(ctx, { settings: { 'hilight-tap-changes-level': 'off', 'hilight-touch-gestures': 'ring' } });
  const at = await page.wordRect('casa', 0, { scroll: true });
  const before = await levelOf(page, 'casa');
  await page.click(at.x, at.y);
  await page.waitFor((w, b) => window.__e2e.levelsOf(w)[0] !== b, { message: 'a tap moved casa' }, 'casa', before);
  await page.settled({ atLeast: 200 });
  const ring = await openRing(page, at);
  await moveThrough(page, path({ x: at.x, y: at.y - 16 }, cellPoint(ring, 1)));
  await lift(page);
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: 'casa set to learning by the ring' }, 'casa');
  // Settings › Reading › Opening a word shows Taps on Level (QM2); a phone has no mouse, so no Clicks row (R18, PR 234).
  await openSettingsAt(page, 'opening');
  const rows = await page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.settings-row-choice')].map((row) => [
        row.querySelector('.settings-row-label > span').textContent.trim(),
        [...row.querySelectorAll('.joined-row button')].map((b) => `${b.textContent}: ${b.getAttribute('aria-pressed')}`),
      ]),
    ),
  );
  assert.deepEqual(rows['When you tap a word'], ['Show definition: false', 'Set level: true']);
  assert.equal(rows['When you click a word'], undefined, 'no Clicks row on a phone');
}
