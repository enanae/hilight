/**
 * Rough edges (Ane, 6 Dec 2026: "rough edges make the app look unfinished"). Every page wears the Vocabulary page's
 * surfaces (VT16, VT17): the bars that stay put on the desk tone, the part that scrolls on paper, one hard line
 * between them. On a phone a page covers the whole screen, the book's name too, with the desk tone up behind the
 * iPhone's blur band and no handle. Nothing in a page, the word panel or the desk is cut short at 375 or 390 px, nor
 * in the column on a computer.
 *
 * With HILIGHT_EDGE_SHOTS=<folder> each test also saves a screenshot of every surface it opens there, in light,
 * sepia and dark, for a before-and-after look.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};
export const timeouts = {
  columnPagesWearTheSurfaces: 120_000,
  everySurfaceWhole: 240_000,
  phonePagesAreFullPages: 180_000,
};

/** After a step: at least `ms` (the old fixed sleep), and on until nothing moves (Page.settled). */
const settle = (page, ms = 400) => page.settled({ atLeast: ms });
const SHOTS = process.env.HILIGHT_EDGE_SHOTS ?? null;
const THEMES = SHOTS ? ['light', 'sepia', 'dark'] : ['light'];

/** The pages from the desk, and what each one is when open. */
const PAGES = [
  ['Vocabulary', '#vocab-panel.open'],
  ['Practice', '.practice-content[open]'],
  ['History', '.diary-content[open]'],
  ['Contents', '#toc-panel.open'],
  ['Settings', '.settings-book[open]'],
  ['Help', '.help-content:not(.diary-content)[open]'],
  ['Sort', '.sort-column[open]'],
];

/** As the Home Screen app on an iPhone: the top 24 px kept clear of content (style.css --top-blur). */
const topBlur = (page) =>
  page.evaluate(() => {
    if (document.getElementById('e2e-top-blur')) return;
    const style = document.createElement('style');
    style.id = 'e2e-top-blur';
    style.textContent = ':root { --top-blur: 24px !important; }';
    document.head.append(style);
  });

async function openBook(ctx, size, theme) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  if (theme !== 'light') {
    await page.evaluate((t) => localStorage.setItem('hilight-theme', t), theme);
    await page.reload();
  }
  if (size.mobile !== false) await topBlur(page);
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  return page;
}

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot(join(SHOTS, `${name}.png`));
}

const closeAll = async (page) => {
  for (let i = 0; i < 3; i++) {
    await page.key('Escape');
    await settle(page, 150);
  }
  await settle(page, 300);
};

/**
 * What is cut short in the open surfaces: a button, tab, label or line whose text is wider than its box and hidden,
 * or a control that runs past the edge of the surface it is in.
 */
const cutShort = (page, within) =>
  page.evaluate((sel) => {
    const found = [];
    const roots = [...document.querySelectorAll(sel)].filter((r) => r.getBoundingClientRect().height > 0);
    for (const root of roots) {
      const box = root.getBoundingClientRect();
      for (const el of root.querySelectorAll('button, [role="tab"], label, a, h2, h3, .frame-title, .place-tab, .vt-word-step-name')) {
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

/** The colours of a page's parts and where it starts, for the surface rule. */
const surfaces = (page, sel) =>
  page.evaluate((s) => {
    const frame = document.querySelector(s);
    const css = (el) => (el ? getComputedStyle(el).backgroundColor : null);
    const probe = document.createElement('div');
    document.body.append(probe);
    probe.style.background = 'var(--desk)';
    const desk = getComputedStyle(probe).backgroundColor;
    probe.style.background = 'var(--paper)';
    const paper = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const handle = frame.querySelector(':scope > .frame-handle');
    const head = frame.querySelector(':scope > .frame-head');
    const body = frame.querySelector(':scope > .frame-body, :scope > .toc-list, :scope > .vocab-scroll');
    const last = frame.querySelector(':scope > .frame-last');
    const r = frame.getBoundingClientRect();
    return {
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      height: innerHeight,
      radius: getComputedStyle(frame).borderTopLeftRadius,
      handleShown: handle !== null && handle.getBoundingClientRect().height > 0,
      frame: css(frame),
      head: css(head),
      body: css(body),
      last: css(last),
      desk,
      paper,
      // What is at the very top of the screen, in the blur band: the page itself (its band), nothing of the book behind.
      // A dialog covers it itself; a panel in the app draws it with its ::before.
      bandIsPage:
        r.top === 0 ? frame.contains(document.elementFromPoint(innerWidth / 2, 2)) : getComputedStyle(document.body).backgroundColor === desk,
    };
  }, sel);

/** On a phone every page covers the whole screen on the desk tone, square, with no handle; its body is paper. */
export async function phonePagesAreFullPages(ctx) {
  const problems = [];
  for (const theme of THEMES) {
    const page = await openBook(ctx, { width: 375, height: 812 }, theme);
    for (const [name, sel] of PAGES) {
      await page.openPlace(name);
      await page.waitFor((s) => document.querySelector(s), { message: `${name} open`, timeout: 10_000 }, sel);
      await settle(page, 600);
      await shot(page, `phone375-${theme}-${name.toLowerCase()}`);
      if (theme !== 'light') {
        await closeAll(page);
        continue;
      }
      const s = await surfaces(page, sel);
      // A panel in the app starts under the blur band and draws the band itself (::before); a dialog starts at 0.
      if (s.top > 24 || !s.bandIsPage) problems.push(`${name}: starts ${s.top} px down, under the book's name or a strip of the page`);
      if (s.bottom !== s.height) problems.push(`${name}: ends ${s.height - s.bottom} px above the bottom`);
      if (s.radius !== '0px') problems.push(`${name}: rounded top corners (${s.radius}) on a full page`);
      if (s.handleShown) problems.push(`${name}: a handle on a full page`);
      if (s.head && s.head !== s.desk) problems.push(`${name}: title row ${s.head}, not the desk ${s.desk}`);
      // Vocabulary's list, Settings and Help's tab pages and Contents sit in rounded paper cards on the desk (inset groups,
      // iPhone-native round); the desk runs down the whole body (R19).
      const body = ['Vocabulary', 'Settings', 'Help', 'Contents'].includes(name) ? s.desk : s.paper;
      if (s.body !== body) problems.push(`${name}: body ${s.body}, not ${body}`);
      if (s.last && s.last !== s.desk) problems.push(`${name}: Close row ${s.last}, not the desk`);
      if (s.frame !== s.desk) problems.push(`${name}: the frame (and the blur band) ${s.frame}, not the desk`);
      await closeAll(page);
    }
    await page.close();
  }
  assert.deepEqual(problems, [], 'every page on a phone is a full page with the Vocabulary surfaces');
}

/** In the column on a computer the same surfaces: the title row on the desk tone, the body on paper. */
export async function columnPagesWearTheSurfaces(ctx) {
  const problems = [];
  const page = await openBook(ctx, { width: 1280, height: 800, mobile: false }, 'light');
  for (const [name, sel] of PAGES) {
    await page.openPlace(name);
    await page.waitFor((s) => document.querySelector(s), { message: `${name} open`, timeout: 10_000 }, sel);
    await settle(page, 500);
    const s = await surfaces(page, sel);
    if (name !== 'Vocabulary' && s.head !== s.desk) problems.push(`${name}: title row ${s.head}, not the desk ${s.desk}`);
    // Vocabulary's list, Settings and Help's tab pages and Contents sit in rounded paper cards on the desk (R19).
    const body = ['Vocabulary', 'Settings', 'Help', 'Contents'].includes(name) ? s.desk : s.paper;
    if (s.body !== body) problems.push(`${name}: body ${s.body}, not ${body}`);
    await closeAll(page);
  }
  await page.close();
  assert.deepEqual(problems, [], 'every page in the column wears the Vocabulary surfaces');
}

/** Nothing cut short in any page, the desk, Text or the word panel's tabs, at 375 and 390 px and on a computer. */
export async function everySurfaceWhole(ctx) {
  const sizes = [
    ['phone375', { width: 375, height: 812 }],
    ['phone390', { width: 390, height: 844 }],
    ['laptop', { width: 1280, height: 800, mobile: false }],
  ];
  const problems = [];
  for (const [label, size] of sizes) {
    for (const theme of label === 'phone375' ? ['light'] : THEMES) {
      const page = await openBook(ctx, size, theme);
      for (const [name, sel] of [...PAGES, ['Text', '#text-sheet.open']]) {
        await page.openPlace(name);
        await page.waitFor((s) => document.querySelector(s), { message: `${name} open`, timeout: 10_000 }, sel);
        await settle(page, 500);
        if (label !== 'phone375') await shot(page, `${label}-${theme}-${name.toLowerCase()}`);
        for (const p of await cutShort(page, sel)) problems.push(`${label} ${name}: ${p}`);
        await closeAll(page);
      }
      await page.openDesk();
      await settle(page, 400);
      await shot(page, `${label}-${theme}-desk`);
      for (const p of await cutShort(page, '#desk')) problems.push(`${label} desk: ${p}`);
      await closeAll(page);
      // The word panel, each of its tabs.
      const word = await page.wordRect('casa', 0, { scroll: true });
      await page.longPress(word.x, word.y);
      await page.waitFor(() => document.querySelector('.hl-popup .hl-popup-controls'), { message: 'the word panel', timeout: 8000 });
      await settle(page, 500);
      if (size.mobile !== false) await page.wholeSheet();
      await settle(page, 400);
      for (const tab of ['Context', 'Define', 'Forms', 'Note', 'Fix']) {
        await page.clickButton(tab, { within: '.hl-popup' });
        await settle(page, 300);
        await shot(page, `${label}-${theme}-word-${tab.replace(' ', '').toLowerCase()}`);
        for (const p of await cutShort(page, '.hl-popup')) problems.push(`${label} word panel, ${tab}: ${p}`);
      }
      await closeAll(page);
      await page.close();
    }
  }
  assert.deepEqual(problems, [], 'nothing is cut short');
}
