/**
 * Rough edges (Ane, 6 Dec 2026: "rough edges make the app look unfinished"). Every page wears layer look A (guidelines
 * GB2, 8 Dec): the title row on the desk tone, and under it one paper sheet with a rounded top for what scrolls and the
 * bands under it (Close), with no line between them. On a phone a page covers the whole screen, the book's name too, with the desk tone up behind the
 * iPhone's blur band and its handle at the top (Contents has none). Nothing in a page, the word panel or the desk is cut short at 375 or 390 px, nor
 * in the column on a computer.
 *
 * With HILIGHT_EDGE_SHOTS=<folder> each test also saves a screenshot of every surface it opens there, in light,
 * sepia and dark, for a before-and-after look.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { cutShort } from './lib/full-reader.mjs';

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
  ['Sort words', '.sort-column[open]'],
];

/** Places opened while reading that sit low over the page on a phone, sized to their content (BEFORE/DURING/AFTER rule). */
const LOW_SHEETS = new Set(['Contents', 'Sort words']);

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

/** On a phone every page covers the whole screen on the desk tone, square, with its handle (Contents and Sort sit low
 * instead, with rounded tops); its body and Close's row are paper. */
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
      if (s.bottom !== s.height) problems.push(`${name}: ends ${s.height - s.bottom} px above the bottom`);
      if (LOW_SHEETS.has(name)) {
        // A low sheet: the page shows above it, its top is rounded and it has a handle to pull it up.
        if (s.top <= s.height / 4) problems.push(`${name}: starts ${s.top} px down, not low over the page`);
        if (s.radius === '0px') problems.push(`${name}: square top corners on a low sheet`);
      } else {
        // A panel in the app starts under the blur band and draws the band itself (::before); a dialog starts at 0.
        if (s.top > 24 || !s.bandIsPage) problems.push(`${name}: starts ${s.top} px down, under the book's name or a strip of the page`);
        if (s.radius !== '0px') problems.push(`${name}: rounded top corners (${s.radius}) on a full page`);
      }
      // Every place on a phone opens with its handle: a swipe down from it closes the place (full pages open pulled up, PR 414).
      // Not Vocabulary: only its Close closes it, as a pull down there was meant as a scroll up (Ane, 10 Dec).
      // Nor Practice, a whole place closed with its own buttons (Ane, 10 Dec).
      const noHandle = name === 'Vocabulary' || name === 'Practice';
      if (noHandle ? s.handleShown : !s.handleShown) problems.push(`${name}: ${s.handleShown ? 'a handle with no swipe' : 'no handle'}`);
      if (s.head && s.head !== s.desk) problems.push(`${name}: title row ${s.head}, not the desk ${s.desk}`);
      // Layer look A: the body is the paper sheet, and Close's row is the same sheet (Vocabulary too, vocab-panel.css).
      if (s.body !== s.paper) problems.push(`${name}: body ${s.body}, not ${s.paper}`);
      // Practice's buttons sit on the desk, apart from its paper page (Ane, 10 Dec).
      if (s.last && s.last !== s.paper && name !== 'Practice') problems.push(`${name}: Close row ${s.last}, not ${s.paper}`);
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
    if (s.head && s.head !== s.desk) problems.push(`${name}: title row ${s.head}, not the desk ${s.desk}`);
    // Layer look A: the body is the paper sheet.
    if (s.body !== s.paper) problems.push(`${name}: body ${s.body}, not ${s.paper}`);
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
      // A phone's full panel has Context, Define and Forms (word panel tabs round, 9 Dec); Fix is the low panel's button.
      for (const tab of size.mobile !== false ? ['Context', 'Define', 'Forms'] : ['Context', 'Define', 'Forms', 'Note', 'Fix']) {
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
