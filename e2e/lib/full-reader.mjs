/**
 * The well-used reader with the full-size book (fixtures/full-book.mjs), and the checks that need them: what a
 * place looks like after real scrolling, what is cut short, where a place's parts are.
 *
 * A test opens HiLight as a reader moving to a new device does: Restore from backup on the start screen, Add from
 * this backup, then Continue reading. The backup holds the book, so the book opens from the shelf at chapter 9.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { FULL_BOOK, FULL_CHAPTERS, READER_PLACE } from '../fixtures/full-book.mjs';

export const PHONE = { width: 375, height: 812 };
/** A 13-inch laptop's browser window (MacBook Air), and a smaller one. */
export const LAPTOP = { width: 1440, height: 900, mobile: false };
export const SMALL_LAPTOP = { width: 1280, height: 800, mobile: false };

/** The places of the menu, and what each one is when open. */
export const PLACES = [
  ['Vocabulary', '#vocab-panel.open'],
  ['Practice', '.practice-content[open]'],
  ['Reading log', '.diary-content[open]'],
  ['Contents', '#toc-panel.open'],
  ['Settings', '.settings-book[open]'],
  ['Help', '.help-content:not(.diary-content)[open]'],
  ['Sort words', '.sort-column[open]'],
  ['Text', '#text-sheet.open'],
];

/** After a step: at least `ms`, and on until nothing moves (Page.settled). */
export const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** The chapter the reader is in, as Contents and the bottom bar name it. */
export const READER_CHAPTER = FULL_CHAPTERS[READER_PLACE.chapter].title;

/**
 * A new tab at `size` with the well-used reader restored and the full book open where they left it. `size.before`,
 * when given, is called with the new page before the app first loads (to put in a script that watches it).
 */
export async function openFullReader(ctx, size) {
  const { before = null, ...options } = size;
  const page = await ctx.newPage(options);
  if (before) await before(page);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore from backup on the start screen' });
  await page.setInputFiles('.start-back .backup-open-input', [ctx.books.fullProfile]);
  await page.clickButton('Add from this backup', { reveal: true, timeout: 15_000 });
  await page.waitFor(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup') || null, {
    timeout: 30_000,
    message: 'the backup added',
  });
  await page.escapeOut({ message: 'Backups closed' });
  await page.clickButton('Continue reading', { timeout: 10_000 });
  await page.waitForBook({ timeout: 30_000 });
  await page.waitFor((title) => document.querySelector('#footline')?.textContent.includes(title), { timeout: 15_000, message: `the book open at ${READER_CHAPTER}` }, READER_CHAPTER);
  await settle(page, 800);
  return page;
}

/** Open a place from the menu and wait until it shows. */
export async function openPlace(page, name, selector) {
  await page.openPlace(name);
  await page.waitFor((s) => document.querySelector(s), { message: `${name} open`, timeout: 15_000 }, selector);
  await settle(page, 600);
}

/** Close whatever is open over the book: Escape, a step at a time, then the bottom bar's Close if a panel is left. */
export async function closeAll(page) {
  for (let i = 0; i < 3; i++) {
    await page.key('Escape');
    await settle(page, 150);
  }
  if (await page.evaluate(() => document.querySelector('#footline .footline-row')?.getAttribute('aria-label') === 'Close')) {
    await page.clickButton('Close', { within: '#footline' });
  }
  await settle(page, 400);
}

/**
 * The part of an open place that scrolls: the tallest element inside it whose content is taller than itself and
 * that the reader can scroll. Null when nothing in it scrolls.
 */
export const mainScroller = (page, selector) =>
  page.evaluate((sel) => {
    // One marked scroller at a time: a place closed before keeps its elements, and their mark.
    for (const old of document.querySelectorAll('[data-e2e-scroller]')) delete old.dataset.e2eScroller;
    const root = document.querySelector(sel);
    if (!root) return null;
    const candidates = [root, ...root.querySelectorAll('*')].filter((el) => {
      const r = el.getBoundingClientRect();
      const y = getComputedStyle(el).overflowY;
      return r.height > 40 && r.width > 40 && (y === 'auto' || y === 'scroll') && el.scrollHeight > el.clientHeight + 4;
    });
    if (candidates.length === 0) return null;
    const tallest = candidates.sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0];
    tallest.dataset.e2eScroller = '1';
    const box = root.getBoundingClientRect();
    const r = tallest.getBoundingClientRect();
    // The part of the place on screen: a place taller than the window counts as the window.
    const shown = Math.min(box.bottom, innerHeight) - Math.max(box.top, 0);
    return {
      name: tallest.id || tallest.className.toString().split(' ')[0] || tallest.tagName,
      x: r.left + r.width / 2,
      // The middle of the part on screen.
      y: (Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2,
      height: Math.round(Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)),
      placeHeight: Math.round(shown),
      scrollTop: Math.round(tallest.scrollTop),
      scrollHeight: tallest.scrollHeight,
      clientHeight: tallest.clientHeight,
    };
  }, selector);

/**
 * The part of a place that scrolls, once it is there: a long list can be drawn a moment after its place opens. For a
 * place that is sure to have one.
 */
export async function scrollerShown(page, selector, { timeout = 10_000 } = {}) {
  for (const deadline = Date.now() + timeout; Date.now() < deadline; await sleep(100)) {
    const scroller = await mainScroller(page, selector);
    if (scroller) return scroller;
  }
  throw new Error(`nothing in ${selector} scrolls after ${timeout} ms`);
}

/** The most one swipe of a finger moves a list, in px. */
const LONGEST_SWIPE_PX = 300;

/** Scroll the marked scroller by `distance` px with a real gesture: a finger on a phone, the wheel on a computer. */
export async function scrollBy(page, at, distance) {
  if (page.mobile) {
    // A finger drawn up (or down) the screen, at most LONGEST_SWIPE_PX at a time, as one swipe after another, all of the
    // same length: a last swipe of the few px left over was a tap where the list no longer glided, and opened the word
    // under it ("Reading log closed while scrolling up", full run of 25 Dec 2026).
    const swipes = Math.ceil(Math.abs(distance) / LONGEST_SWIPE_PX);
    const step = distance / swipes;
    for (let swipe = 0; swipe < swipes; swipe++) {
      const from = at.y + step / 2;
      await page.touch('touchStart', [{ x: at.x, y: from }]);
      for (let i = 1; i <= 8; i++) {
        await page.touch('touchMove', [{ x: at.x, y: from - (step * i) / 8 }]);
        await sleep(16);
      }
      await page.touch('touchEnd', []);
    }
  } else {
    // The wheel in steps, as a mouse's wheel or a trackpad sends it; the last step only what is left, so the page moves
    // by `distance` and not by the next multiple of a step (up to 119 px more, which took a choice under the header).
    for (let left = distance; Math.abs(left) > 0; ) {
      const step = Math.sign(left) * Math.min(120, Math.abs(left));
      await page.mouse('mouseWheel', at.x, at.y, { deltaX: 0, deltaY: step });
      await sleep(16);
      left -= step;
    }
  }
  await scrollerRests(page);
  await settle(page, 250);
}

/**
 * Wait until the marked scroller has stood still for 150 ms, at most 8 s: a swipe that ended fast keeps the list moving
 * for a second or more. A scroller that is gone (its place closed, or was drawn again) counts as still.
 */
const scrollerRests = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const top = () => document.querySelector('[data-e2e-scroller]')?.scrollTop;
        const started = performance.now();
        let last = top();
        let moved = started;
        const check = (now) => {
          if (top() !== last) {
            last = top();
            moved = now;
          }
          if (now - moved >= 150 || now - started > 8000) resolve();
          else requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      }),
  );

/** The marked scroller's place: how far down, and whether it is at its end. */
export const scrollerState = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[data-e2e-scroller]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      scrollTop: Math.round(el.scrollTop),
      atEnd: el.scrollTop + el.clientHeight >= el.scrollHeight - 2,
      height: Math.round(Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)),
    };
  });

/**
 * Whether the last thing in the marked scroller can be seen at its end: not below the window, and not under a bar
 * or a sheet that lies over it. Returns a problem, or null.
 */
export const lastItemHidden = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[data-e2e-scroller]');
    let last = el;
    // The deepest last element that has a size: the last row of a list, the last line of a page.
    for (let next = last.lastElementChild; next; next = next.lastElementChild) {
      while (next && next.getBoundingClientRect().height === 0) next = next.previousElementSibling;
      if (!next) break;
      last = next;
    }
    if (last === el) return null;
    const r = last.getBoundingClientRect();
    const view = el.getBoundingClientRect();
    const bottom = Math.min(view.bottom, innerHeight);
    const name = (last.textContent || last.className || last.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 40);
    if (r.bottom > bottom + 1) return `the last item ("${name}") ends ${Math.round(r.bottom - bottom)} px below what can be seen`;
    const probe = { x: r.left + Math.min(r.width / 2, 40), y: r.top + r.height / 2 };
    const hit = document.elementFromPoint(probe.x, probe.y);
    if (hit && !el.contains(hit)) return `the last item ("${name}") is covered by ${hit.id || hit.className || hit.tagName}`;
    return null;
  });

/**
 * What is cut short in the open surfaces: a button, tab, label or line whose text is wider than its box and hidden,
 * or a control that runs past the edge of the surface it is in. (Shared with rough-edges.e2e.mjs.)
 */
export const cutShort = (page, within) =>
  page.evaluate((sel) => {
    const found = [];
    const roots = [...document.querySelectorAll(sel)].filter((r) => r.getBoundingClientRect().height > 0);
    for (const root of roots) {
      const box = root.getBoundingClientRect();
      for (const el of root.querySelectorAll('button, [role="tab"], label, a, h2, h3, .frame-title, .place-tab')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || el.closest('[hidden], [inert]')) continue;
        // In a list that scrolls sideways (the shelf of books) a box at the edge is only scrolled past.
        if (el.closest('.shelf-books, .vb-tree')) continue;
        const style = getComputedStyle(el);
        const name = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
        // A name with no room from the surface's edge reads as cut off ("Fix" at the word panel's edge).
        // Only the text that shows: a line kept for screen readers (clipped to 1 px) is left out.
        const t = { left: Infinity, right: -Infinity, width: 0 };
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const holder = node.parentElement;
          if (!node.textContent.trim() || holder.getBoundingClientRect().width <= 1 || getComputedStyle(holder).clipPath !== 'none') continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const b = range.getBoundingClientRect();
          if (b.width === 0) continue;
          t.left = Math.min(t.left, b.left);
          t.right = Math.max(t.right, b.right);
          t.width = t.right - t.left;
        }
        if (t.width > 0 && (t.right > box.right - 6 || t.left < box.left + 6) && !el.closest('[style*="overflow"]'))
          found.push(
            `${name}: its text touches the edge (${Math.round(t.left)} to ${Math.round(t.right)} in ${Math.round(box.left)} to ${Math.round(box.right)})`,
          );
        const hides = style.overflowX !== 'visible' || style.textOverflow === 'ellipsis';
        if (hides && el.scrollWidth > el.clientWidth + 1 && !el.classList.contains('frame-back-label'))
          found.push(`${name}: text cut (${el.scrollWidth} > ${el.clientWidth})`);
        else if (r.right > box.right + 0.5 || r.left < box.left - 0.5) {
          // Not inside a part that scrolls sideways itself.
          let scroller = el.parentElement;
          while (scroller && scroller !== root && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowX)) scroller = scroller.parentElement;
          if (!scroller || scroller === root)
            found.push(
              `${name}: past the edge (${Math.round(r.left)} to ${Math.round(r.right)} in ${Math.round(box.left)} to ${Math.round(box.right)})`,
            );
        }
      }
      // A row that scrolls sideways when it was not made to (tabs, a row of buttons): something in it is off the edge.
      for (const el of root.querySelectorAll('*')) {
        if (el.closest('.shelf-books, .vb-tree, .epub-scroller') || el.getBoundingClientRect().height === 0) continue;
        const ox = getComputedStyle(el).overflowX;
        if ((ox === 'auto' || ox === 'scroll' || ox === 'hidden') && el.scrollWidth > el.clientWidth + 1 && el.children.length > 1)
          found.push(`${el.className || el.tagName}: its row is wider than its box (${el.scrollWidth} > ${el.clientWidth})`);
      }
    }
    return [...new Set(found)];
  }, within);

/** The book's title, for messages. */
export const BOOK_TITLE = FULL_BOOK.title;
