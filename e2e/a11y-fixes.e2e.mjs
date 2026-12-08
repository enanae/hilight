/**
 * The accessibility fixes measured in the audit (U3.1, e2e/a11y-audit.mjs): the focus ring on a chosen option,
 * what the page's live region says, the popup's name and reading order, the contents slider's name, the interface
 * at large text and in a short window, the Text sheet in a zoomed window, the ring of levels' labels over the
 * text and in forced colours, the phrase sheet before it is saved, and a saved note at the sheet's default height.
 */
import assert from 'node:assert/strict';
import { openSettingsAt, turnSettingsTo } from './lib/settings.mjs';
import { setTimeout as sleep } from 'node:timers/promises';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

/** Contrast and colour helpers in the page (WCAG relative luminance), as window.__c. */
const COLOUR_LIB = `(() => {
  const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true });
  const rgba = (css) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = css; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (t, b) => { const a = t[3] + b[3] * (1 - t[3]); return a === 0 ? [0, 0, 0, 0] : [0, 1, 2].map((i) => (t[i] * t[3] + b[i] * b[3] * (1 - t[3])) / a).concat(a); };
  const lum = ([r, gr, b]) => { const f = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(gr) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100; };
  /** The opaque colour behind an element: its own and its ancestors' backgrounds, laid over each other. */
  const behind = (el) => { const layers = []; for (let e = el; e; e = e.parentElement ?? e.getRootNode().host) { const b = rgba(getComputedStyle(e).backgroundColor); if (b[3] > 0) layers.push(b); if (b[3] >= 1) break; } let col = [255, 255, 255, 1]; for (const l of layers.reverse()) col = over(l, col); return col; };
  window.__c = { rgba, over, ratio, behind };
})()`;

async function phone(ctx, { width = 375, height = 667, theme = 'light', rootFont = null, mobile = true } = {}) {
  const page = await ctx.newPage({ width, height, mobile });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}); } catch {}` });
  if (rootFont) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html { font-size: ${rootFont}% !important; }'; document.head.appendChild(s); });` });
  await page.goto(ctx.appUrl);
  await page.evaluate(COLOUR_LIB);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen' });
  return page;
}

async function withBook(ctx, options) {
  const page = await phone(ctx, options);
  await page.openBook(ctx.books.spanish);
  await page.evaluate(COLOUR_LIB);
  return page;
}

async function define(page, text) {
  const rect = await page.wordRect(text, 0, { scroll: true });
  assert.ok(rect, `"${text}" is in the book`);
  await page.settled({ atLeast: 150 });
  const again = await page.wordRect(text, 0);
  await page.longPress(again.x, again.y);
  await page.waitFor(() => window.__e2e.popup() && !window.__e2e.popup().querySelector('.hl-popup-loading') && window.__e2e.popup().querySelector('.hl-popup-controls'), { message: `the definition of ${text}`, timeout: 10_000 });
  await page.settled({ atLeast: 300 });
  // These tests are about the whole panel: a phone's sheet opens low (story LP1).
  await page.wholeSheet();
}

async function openSettings(page, at = 'contents', tab = null) {
  await openSettingsAt(page, at, tab);
  await page.settled({ atLeast: 300 });
}

/** The ring of focus drawn on the chosen option (a radio's label, or the button itself) against the option's own fill. */
function ringOnChosen(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    // A keyboard user's focus: the ring shows only after a key press (round B, S3).
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));
    el.focus({ focusVisible: true });
    const drawn = el.matches('input') ? el.closest('label') : el;
    const s = getComputedStyle(drawn);
    const fill = window.__c.behind(drawn);
    const ring = window.__c.over(window.__c.rgba(s.outlineColor), fill);
    return { focused: document.activeElement === el, style: s.outlineStyle, width: parseFloat(s.outlineWidth), offset: parseFloat(s.outlineOffset), ratio: window.__c.ratio(ring, fill) };
  }, selector);
}

export async function phoneFocusRingOnAChosenOptionStandsOutInEveryScheme(ctx) {
  for (const theme of ['light', 'sepia', 'dark']) {
    const page = await withBook(ctx, { theme });
    await openSettings(page, 'try', 'page');
    const segment = await ringOnChosen(page, '.modal .spacing-option input:checked');
    assert.ok(segment?.focused && segment.style === 'solid' && segment.width >= 2, `${theme}: a ring on the chosen line spacing (${JSON.stringify(segment)})`);
    assert.ok(segment.ratio >= 3, `${theme}: the ring on the chosen segment is ${segment.ratio}:1`);
    ctx.measure(`focus ring on a chosen segment, ${theme}`, segment.ratio, ':1');
    // Escape goes one step (story CF8): from the page to Settings' contents, then out.
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
    // The vocabulary panel's level row in use: a level's cell, pressed (story VT2).
    await page.openPlace('Vocabulary');
    await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-level-row button:not(.vt-level-all)'), { message: 'the vocabulary panel' });
    await page.evaluate(() => document.querySelector('#vocab-panel .vt-level-row button:not(.vt-level-all)').click());
    await page.waitFor(() => document.querySelector('#vocab-panel .vt-level-row button:not(.vt-level-all)[aria-pressed="true"]'), { message: 'a level filter on' });
    for (const sel of ['#vocab-panel .vt-level-row button[aria-pressed="true"]']) {
      const ring = await ringOnChosen(page, sel);
      assert.ok(ring?.focused && ring.ratio >= 3, `${theme}: ${sel} ring ${JSON.stringify(ring)}`);
      ctx.measure(`focus ring on ${sel.split(' ').at(-2)}, ${theme}`, ring.ratio, ':1');
    }
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
    // The popup's level in use.
    await define(page, 'casa');
    const level = await ringOnChosen(page, '.hl-popup .level-band [aria-pressed="true"]');
    assert.ok(level?.focused && level.ratio >= 3, `${theme}: the chosen level's ring ${JSON.stringify(level)}`);
    ctx.measure(`focus ring on the chosen level, ${theme}`, level.ratio, ':1');
    await page.close();
  }
}

export async function phoneLevelSetIsSaidThroughThePageLiveRegion(ctx) {
  const page = await withBook(ctx);
  // The region is in the page from the start, empty.
  const before = await page.evaluate(() => {
    window.__region = document.getElementById('live-region');
    return window.__region ? { live: window.__region.getAttribute('aria-live'), text: window.__region.textContent } : null;
  });
  assert.deepEqual(before, { live: 'polite', text: '' });
  // A popup button.
  await define(page, 'casa');
  const headingLevel = () => page.evaluate(() => window.__e2e.popup().querySelector('.hl-popup-word .level-mark')?.dataset.level);
  const headingBefore = await headingLevel();
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__region.textContent.trim() === 'casa: Learning', { message: 'said casa: Learning' });
  // The heading wears the new level at once, as the page does.
  const bandLevel = await page.evaluate(() => document.querySelector('.hl-popup .level-band [aria-pressed="true"] .level-mark')?.dataset.level);
  assert.notEqual(await headingLevel(), headingBefore, 'the heading changed level');
  assert.equal(await headingLevel(), bandLevel, 'the heading wears the level just set');
  // A key, a moment later (two things said within 100 ms are said together).
  await page.settled({ atLeast: 200 });
  await page.key('3');
  await page.waitFor(() => window.__region.textContent.trim() === 'casa: Known', { message: 'said casa: Known' }).catch(async (error) => {
    throw new Error(`${error.message}; the region says "${await page.evaluate(() => window.__region.textContent)}", focus on ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80))}, popup ${await page.evaluate(() => window.__e2e.popupLabel())}`);
  });
  await page.key('Escape');
  await page.settled({ atLeast: 300 });
  // A tap with no popup open moves the word one level along.
  const word = await page.wordRect('río', 0, { scroll: true });
  await page.settled({ atLeast: 150 });
  const fresh = await page.wordRect('río', 0);
  await page.click(fresh.x, fresh.y);
  await page.waitFor(() => /^río: Learning ?$/.test(window.__region.textContent), { message: 'said río: Learning' });
  assert.equal(await page.evaluate(() => document.getElementById('live-region') === window.__region), true, 'the same region, its text swapped');
  void word;
  // The popup's own region (its state line, the lookup's end) is inside the sheet and does not say the level again.
  await define(page, 'agua');
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__region.textContent.trim() === 'agua: Learning', { message: 'said agua: Learning' });
  const sheet = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('[aria-live]')].map((r) => r.textContent));
  assert.equal(sheet.length, 1, 'one region in the sheet');
  assert.ok(!/Learning/.test(sheet[0]), `the sheet's region does not repeat the level (${sheet[0]})`);
  await page.close();
}

export async function phonePopupIsNamedByItsWordWhichIsReadBeforeTheClose(ctx) {
  const page = await withBook(ctx);
  await define(page, 'casa');
  const order = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    const name = document.getElementById(popup.getAttribute('aria-labelledby').split(' ').at(-1));
    const close = popup.querySelector('.panel-nav-close');
    return { label: window.__e2e.popupLabel(), lang: name.closest('[lang]')?.getAttribute('lang'), nameFirst: Boolean(name.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING), closeBelow: popup.getBoundingClientRect().bottom - close.getBoundingClientRect().bottom };
  });
  assert.equal(order.label, 'Definition of casa');
  assert.equal(order.lang, 'es', 'the word is marked with the book language');
  assert.ok(order.nameFirst, 'the word comes before the close button');
  // The locked panel puts Close in the bottom row, in reach of the thumb.
  assert.ok(order.closeBelow < 40, `the close button sits in the bottom row (${order.closeBelow})`);
  await page.close();
}

export async function phoneContentsEntriesSayWhereTheReaderIs(ctx) {
  const page = await withBook(ctx);
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open [aria-current="true"]'), { message: 'Contents' });
  // The note under the current entry describes it, so a screen reader hears where the reader is after its name.
  const note = await page.evaluate(() => {
    const link = document.querySelector('#toc-panel [aria-current="true"]');
    // aria-describedby lists ids: the note first, then the pages left (P3).
    return (link.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
  });
  assert.match(note ?? '', /^You are here/, `the current entry says so (${note})`);
  assert.equal(await page.evaluate(() => document.querySelector('#toc-panel input[type=range]')), null, 'no slider (D2)');
  await page.close();
}

export async function phoneUnsavedPhraseShowsNoLevelPressed(ctx) {
  const page = await withBook(ctx);
  const run = await page.evaluate(() => {
    const h = window.__e2e; const words = h.words();
    for (let i = 0; i + 2 < words.length; i++) {
      const three = words.slice(i, i + 3); const rects = three.map((s) => s.getBoundingClientRect());
      if (!three.every((s) => h.inView(s)) || three[0].closest('h1, h2, h3') || rects.some((r) => Math.abs(r.top - rects[0].top) > 2) || rects[0].top < 120) continue;
      return three.map((s) => h.rect(s));
    }
    return null;
  });
  const [a, , c] = run;
  await page.touch('touchStart', [a]);
  for (let i = 1; i <= 12; i++) {
    await sleep(16);
    await page.touch('touchMove', [{ x: a.x + ((c.x - a.x) * i) / 12, y: a.y }]);
  }
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: ') && window.__e2e.popup().querySelector('.level-band'), { message: 'the phrase sheet' });
  // Story R12: a phrase not saved yet has no level pressed; picking one saves it.
  const pressed = await page.evaluate(() => window.__e2e.popup().querySelectorAll('.level-band button[aria-pressed="true"]').length);
  assert.equal(pressed, 0);
  await page.close();
}

export async function phoneSavedNoteShowsAtTheDefaultHeight(ctx) {
  const page = await withBook(ctx);
  await define(page, 'casa');
  await page.clickButton('Note', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('.hl-popup .note-tab-field'), { message: 'the note field' });
  await page.evaluate(() => {
    const field = document.querySelector('.hl-popup .note-tab-field');
    field.value = 'Feminine. Also "home", where one lives; compare hogar for the warmer word, and casero.';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.settled({ atLeast: 600 });
  await page.key('Escape');
  await page.settled({ atLeast: 400 });
  await define(page, 'casa');
  await page.clickButton('Note', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('.hl-popup .note-tab-field')?.value.startsWith('Feminine'), { message: 'the note kept' });
  await page.settled({ atLeast: 300 });
  const seen = await page.evaluate(() => {
    const body = window.__e2e.popup().querySelector('.hl-popup-body');
    const field = body.querySelector('.note-tab-field');
    const b = body.getBoundingClientRect(); const f = field.getBoundingClientRect();
    return { scrollTop: body.scrollTop, fieldInView: f.top >= b.top - 0.5 && f.bottom <= b.bottom + 0.5, fieldScrolls: field.scrollHeight > field.clientHeight + 1, top: window.__e2e.popup().getBoundingClientRect().top, word: window.__e2e.words('casa')[0].getBoundingClientRect().bottom };
  });
  assert.equal(seen.scrollTop, 0);
  assert.ok(seen.fieldInView && !seen.fieldScrolls, `the note's text is in view without scrolling (${JSON.stringify(seen)})`);
  // The Vocabulary word page stops under the word's line (WP8), however tall that makes it.
  assert.ok(seen.top >= seen.word, `the page stops under casa (${seen.top} under ${seen.word})`);
  await page.close();
}

/** Controls whose parts in view lie over each other, and text cut short (not by an ellipsis meant for it). */
function layoutProblems(page) {
  return page.evaluate(() => {
    const visible = (el, r) => {
      let { left, top, right, bottom } = r;
      for (let e = el.parentElement; e; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const b = e.getBoundingClientRect();
        left = Math.max(left, b.left); top = Math.max(top, b.top); right = Math.min(right, b.right); bottom = Math.min(bottom, b.bottom);
        // A part pinned to the top of this scroller (Settings' book card and its tabs) covers what scrolls beneath it.
        for (const pinned of e.querySelectorAll('.try-pinned')) {
          if (!pinned.contains(el) && getComputedStyle(pinned).position === 'sticky') top = Math.max(top, pinned.getBoundingClientRect().bottom);
        }
      }
      return { left, top, right, bottom };
    };
    const shown = (el) => { const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[inert], .visually-hidden, [aria-hidden="true"]'); };
    const controls = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, label')]
      .filter((el) => shown(el) && !(el.matches('input') && getComputedStyle(el).opacity === '0'))
      .map((el) => ({ el, r: visible(el, el.getBoundingClientRect()) }))
      .filter(({ r }) => r.right - r.left > 1 && r.bottom - r.top > 1 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight)
      // Not one wholly under a panel or dialog drawn over it: at none of its corners and its middle is it what a finger hits.
      .filter(({ el, r }) => [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].some(([fx, fy]) => {
        const hit = document.elementFromPoint(r.left + (r.right - r.left) * fx, r.top + (r.bottom - r.top) * fy);
        return hit && (el.contains(hit) || hit.contains(el) || (el.control && el.control === hit));
      }));
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.className).trim().slice(0, 30);
    const overlaps = [];
    for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i], b = controls[j];
      if (a.el.contains(b.el) || b.el.contains(a.el) || a.el.control === b.el || b.el.control === a.el) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left); const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w <= 3 || h <= 3) continue;
      // Only where one of the two is what a finger would hit there (not both under a panel drawn over them).
      const x = (Math.max(a.r.left, b.r.left) + Math.min(a.r.right, b.r.right)) / 2;
      const y = (Math.max(a.r.top, b.r.top) + Math.min(a.r.bottom, b.r.bottom)) / 2;
      const hit = document.elementFromPoint(x, y);
      if (hit && (a.el.contains(hit) || b.el.contains(hit) || hit.contains(a.el) || hit.contains(b.el))) overlaps.push(`${name(a.el)} / ${name(b.el)}`);
    }
    const cut = [];
    const offscreen = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!shown(el) || el.closest('svg')) continue;
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const s = getComputedStyle(el);
      if ((s.overflowX === 'hidden' || s.overflowX === 'clip') && el.scrollWidth > el.clientWidth + 1 && s.textOverflow !== 'ellipsis') cut.push(name(el));
      // Text in a row a finger slides sideways (the word list's level chips on a touch screen) is reached by sliding it.
      const slides = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (['auto', 'scroll'].includes(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true; return false; };
      if (r.right > innerWidth + 1 && r.left < innerWidth && !el.closest('.toc-panel:not(.open), .vocab-panel:not(.open)') && !slides(el)) offscreen.push(name(el));
    }
    return { overlaps, cut, offscreen, sideways: document.documentElement.scrollWidth > innerWidth + 1 };
  });
}

export async function phoneLargeTextNothingOverlapsOrIsCut(ctx) {
  for (const rootFont of [150, 200]) {
    const page = await withBook(ctx, { rootFont, height: 667 });
    const check = async (where) => {
      const p = await layoutProblems(page);
      assert.deepEqual(p, { overlaps: [], cut: [], offscreen: [], sideways: false }, `${rootFont} %: ${where}`);
    };
    await check('the reading page');
    await define(page, 'casa');
    await check('the popup');
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
    await page.openPlace('Vocabulary');
    await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
    await page.settled({ atLeast: 400 });
    await check('the vocabulary panel');
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
    await openSettings(page);
    await check('Settings, the contents');
    for (const [at, tab] of [['try', 'page'], ['try', 'marks'], ['try', 'taps'], ['try', 'sound'], ['study'], ['fix'], ['data']]) {
      await turnSettingsTo(page, at, tab ?? null);
      // One screenful at a time. Under Try on, the book card and its tabs stay pinned at the top, and the rest scrolls beneath them.
      await page.evaluate(() => document.querySelector('.modal .modal-body').scrollTo(0, 0));
      for (let part = 1; part <= 12; part++) {
        await page.settled({ atLeast: 120 });
        await check(`Settings, ${tab ?? at}, part ${part}`);
        const moved = await page.evaluate(() => {
          const body = document.querySelector('.modal .modal-body');
          const pinned = body.querySelector('.try-pinned')?.getBoundingClientRect().height ?? 0;
          const before = body.scrollTop;
          body.scrollTop = before + body.clientHeight - pinned - 48;
          return body.scrollTop > before + 1;
        });
        if (!moved) break;
      }
    }
    await page.close();
  }
}

export async function shortWindowMenusAndSheetsScrollInsideTheScreen(ctx) {
  // 320 × 200: a phone's width at 400 % zoom.
  const page = await withBook(ctx, { width: 320, height: 200, mobile: false });
  await page.openDesk();
  // The tools menu scrolls inside the room above the footline (SP4).
  const menu = await page.evaluate(() => { const m = document.querySelector('#desk'); const r = m.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, scrolls: m.scrollHeight > m.clientHeight && getComputedStyle(m).overflowY === 'auto' }; });
  assert.ok(menu.top >= -1 && menu.bottom <= 200 + 1 && menu.scrolls, `the desk stays on screen and its places scroll (${JSON.stringify(menu)})`);
  await page.key('Escape');
  await page.settled({ atLeast: 200 });
  await page.openPlace('Text');
  await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'the Text sheet' });
  await page.settled({ atLeast: 200 });
  // Its body scrolls between its handle and its Close row.
  const sheet = await page.evaluate(() => { const m = document.querySelector('#text-sheet'); const b = m.querySelector('.frame-body'); const r = m.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, scrolls: b.scrollHeight > b.clientHeight }; });
  assert.ok(sheet.top >= -1 && sheet.bottom <= 200 + 1 && sheet.left >= 0 && sheet.scrolls, `the Text sheet stays on screen and scrolls (${JSON.stringify(sheet)})`);
  await page.close();
}

export async function zoomedWindowTextSheetLabelsStayOnScreen(ctx) {
  // 640 × 400: a 1280 × 800 window at 200 % zoom.
  const page = await withBook(ctx, { width: 640, height: 400, mobile: false });
  await page.openPlace('Text');
  await page.waitFor(() => document.querySelector('#text-sheet.open .try-label'), { message: 'the Text sheet' });
  await page.settled({ atLeast: 200 });
  const lefts = await page.evaluate(() => [...document.querySelectorAll('#text-sheet .try-label, #text-sheet .theme-thumb, #text-sheet .spacing-option')].map((e) => Math.round(e.getBoundingClientRect().left)));
  assert.ok(lefts.length > 0 && lefts.every((x) => x >= 0), `every label starts on screen (${lefts})`);
  await page.close();
}

const SIX = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Familiar', color: 'teal', style: 'highlight' },
  { id: 4, name: 'Almost there…', color: 'blue', style: 'text' },
  { id: 5, name: 'Seen often', color: 'orange', style: 'underline' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/** Hold a word, slide 60 px up, and stay: the ring is open, with a level under the finger. */
async function openRing(page, word = 'casa') {
  await page.wordRect(word, 1, { scroll: true });
  await page.settled({ atLeast: 200 });
  const at = await page.wordRect(word, 1);
  await page.touch('touchStart', [{ x: at.x, y: at.y }]);
  await sleep(650);
  for (let i = 1; i <= 12; i++) {
    await sleep(16);
    await page.touch('touchMove', [{ x: at.x, y: at.y - 5 * i }]);
  }
  await page.waitFor(() => document.querySelector('.level-ring'), { message: 'the ring' });
  await page.settled({ atLeast: 200 });
  return at;
}

export async function phoneRingLabelsStayReadableOverTheTextOnSolidSectors(ctx) {
  for (const theme of ['light', 'sepia', 'dark']) {
    const page = await phone(ctx, { theme });
    await page.evaluate((levels) => localStorage.setItem('hilight-levels', JSON.stringify(levels)), SIX);
    await page.reload();
    await page.evaluate(COLOUR_LIB);
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen' });
    await page.openBook(ctx.books.spanish);
    await page.evaluate(COLOUR_LIB);
    const word = await openRing(page);
    const labels = await page.evaluate(() => {
      const { rgba, over, ratio } = window.__c;
      const root = getComputedStyle(document.documentElement);
      // The worst case: the label's patch with the darkest text of the page wholly under it.
      const page = rgba(root.getPropertyValue('--bg'));
      const ink = over(rgba(root.getPropertyValue('--text')), page);
      // The bar is solid, of the panel's colour: the text below does not show through. The current level has the
      // pressed shade, the one under the finger the main button's ink.
      const shade = (label) => (label.classList.contains('hover') ? '--primary-fill' : label.classList.contains('current') ? '--selected' : '--surface');
      return [...document.querySelectorAll('.level-ring-label')].map((label) => {
        const patch = over(rgba(root.getPropertyValue(shade(label))), ink);
        const mark = label.querySelector('.level-mark') ?? label;
        const s = getComputedStyle(mark);
        // The tint is the last background layer (the first is the edge strong marks draw).
        const tint = [...s.backgroundImage.matchAll(/(rgba?\([^)]*\)|color\([^)]*\))/g)].at(-1);
        const under = tint ? over(rgba(tint[1]), patch) : patch;
        return { text: label.textContent, ratio: ratio(over(rgba(s.color), under), under) };
      });
    });
    for (const label of labels) {
      assert.ok(label.ratio >= 4.5, `${theme}: "${label.text}" at ${label.ratio}:1 over the darkest text`);
      ctx.measure(`ring label "${label.text}", ${theme}, worst case`, label.ratio, ':1');
    }
    const bar = await page.evaluate((word) => {
      const ring = document.querySelector('.level-ring');
      const s = getComputedStyle(ring);
      return { background: s.backgroundColor, border: s.borderTopStyle, shadow: s.boxShadow, opacity: s.opacity, above: ring.getBoundingClientRect().bottom <= word.y - word.height / 2 };
    }, word);
    assert.ok(!/rgba\([^)]*,\s*0(\.\d+)?\)$/.test(bar.background) && bar.opacity === '1', `a solid bar (${JSON.stringify(bar)})`);
    assert.equal(bar.border, 'solid', 'a hairline round it');
    assert.notEqual(bar.shadow, 'none', 'the shadow of things that float');
    assert.ok(bar.above, 'above the held word');
    await page.touch('touchEnd', []);
    await page.close();
  }
}

/** Hold the word `pick` chooses from the words in view, slide 30 px toward the middle of the screen, and return the word's box and the strip's. */
async function ringOnWordAt(page, pick) {
  const at = await page.evaluate(pick);
  await page.touch('touchStart', [{ x: at.x, y: at.y }]);
  await sleep(650);
  for (let i = 1; i <= 6; i++) {
    await sleep(16);
    await page.touch('touchMove', [{ x: at.x - 5 * i, y: at.y }]);
  }
  await page.waitFor(() => document.querySelector('.level-ring'), { message: 'the strip' });
  const ring = await page.evaluate(() => {
    const r = document.querySelector('.level-ring').getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  });
  return { at, ring };
}

export async function phoneRingAtAnEdgeLeavesTheHeldWordInView(ctx) {
  const page = await withBook(ctx);
  // The word furthest right on screen: the strip moves left, and still stands above the word.
  const right = await ringOnWordAt(page, () => {
    const h = window.__e2e;
    const words = h.words().filter((s) => h.inView(s) && !s.closest('h1, h2, h3') && s.getBoundingClientRect().top > 200);
    return h.rect(words.reduce((b, s) => (s.getBoundingClientRect().right > b.getBoundingClientRect().right ? s : b)));
  });
  assert.ok(right.ring.right <= 375, `the strip is on screen (${JSON.stringify(right.ring)})`);
  assert.ok(right.ring.bottom <= right.at.y - right.at.height / 2, `the strip stands above the word (${JSON.stringify(right)})`);
  await page.touch('touchEnd', []);
  await sleep(300);
  // A word on the first line under the toolbar: no room above, so the strip goes below the word.
  const top = await ringOnWordAt(page, () => {
    const h = window.__e2e;
    const area = h.scroller().getBoundingClientRect();
    const words = h.words().filter((s) => h.inView(s) && !s.closest('h1, h2, h3'));
    const first = words.reduce((b, s) => (s.getBoundingClientRect().top < b.getBoundingClientRect().top ? s : b));
    h.scroller().style.scrollBehavior = 'auto';
    h.scroller().scrollBy(0, first.getBoundingClientRect().top - area.top - 8);
    return h.rect(first);
  });
  assert.ok(top.ring.top >= top.at.y + top.at.height / 2, `the strip is below the word (${JSON.stringify(top)})`);
  await page.touch('touchEnd', []);
  await page.close();
}

export async function phoneRingInForcedColoursKeepsTheChosenNameAndAnEdge(ctx) {
  const page = await withBook(ctx);
  await page.session.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  await openRing(page);
  const forced = await page.evaluate(() => {
    const hover = document.querySelector('.level-ring-label.hover');
    const s = hover && getComputedStyle(hover);
    return {
      forced: matchMedia('(forced-colors: active)').matches,
      text: hover?.textContent,
      ratio: hover ? window.__c.ratio(window.__c.rgba(s.color), window.__c.rgba(s.backgroundColor)) : null,
      edge: getComputedStyle(document.querySelector('.level-ring')).borderTopStyle,
    };
  });
  assert.ok(forced.forced && forced.text, `a level under the finger (${JSON.stringify(forced)})`);
  assert.ok(forced.ratio >= 4.5, `its name reads at ${forced.ratio}:1`);
  assert.equal(forced.edge, 'solid', 'an edge round the strip');
  ctx.measure('ring name under the finger, forced colours', forced.ratio, ':1');
  await page.touch('touchEnd', []);
  await page.close();
}
