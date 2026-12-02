/**
 * Touch targets, toasts and the focus-mode exit after the design review (docs/real-book-test-report.md, "Menus, panels
 * and dialogs"), at 375 px: controls are at least 44 px, a toast's text is never cut and its action is quiet, a toast
 * stays above Practice's Start button, the focus-mode exit has at least 3:1 at rest.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';
import { writeFileSync } from 'node:fs';

export const knownDefects = {};

const MIN_TARGET = 44;
const THEMES = ['light', 'sepia', 'dark'];

async function pageWith(ctx, storage) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate((entries) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, storage);
  await page.reload();
  return page;
}

/** Settings at Try on your book → Marks, with the Learning card open (its name field showing). */
async function openWordLevels(page) {
  await openSettingsAt(page, 'try', 'marks');
  await page.clickButton('Change Learning');
  await page.waitFor(() => document.querySelector('.level-editor input.level-name'), { message: 'a level open' });
}

const heights = (page, selector) =>
  page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().height > 0).map((e) => Math.round(e.getBoundingClientRect().height * 10) / 10), selector);

export async function touchTargetsAreAtLeast44At375(ctx) {
  const page = await pageWith(ctx, {});
  await page.openBook(ctx.books.spanish);

  // The bottom bar's counts and position: the hit area is an invisible ::after, the visible size stays small.
  const areas = await page.evaluate(() =>
    [...document.querySelectorAll('#bottom-bar .stat-btn, #bottom-bar .bottom-bar-position')].map((e) => {
      const after = getComputedStyle(e, '::after');
      return { name: (e.textContent || '').trim().slice(0, 20), w: parseFloat(after.width), h: parseFloat(after.height), visible: Math.round(e.getBoundingClientRect().height) };
    }),
  );
  assert.ok(areas.length >= 4, 'the counts and the position are there');
  for (const area of areas) {
    // 44 px tall. Not 44 px wide: the counts stand close together, and wider areas would lie over each other.
    assert.ok(area.h >= MIN_TARGET, `"${area.name}" hit area ${area.w} x ${area.h}`);
    assert.ok(area.visible < MIN_TARGET, `"${area.name}" keeps its visual size (${area.visible})`);
  }

  // The Text sheet's segments and stepper.
  await page.clickButton('Text', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'the Text sheet' });
  for (const h of await heights(page, '#text-sheet .settings-segment, #text-sheet .settings-stepper > button')) assert.ok(h >= MIN_TARGET, `Text sheet control ${h}`);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#text-sheet.open'), { message: 'the sheet closed' });

  // Contents' links.
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('.toc-panel.open .toc-link'), { message: 'Contents open' });
  const links = await heights(page, '.toc-panel.open .toc-link');
  assert.ok(links.length > 0, 'Contents has links');
  for (const h of links) assert.ok(h >= MIN_TARGET, `Contents link ${h}`);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.toc-panel.open'), { message: 'Contents closed' });

  // The vocabulary panel's search field and sort control (shown while the book's words are listed, as they are with a book open).
  await page.clickButton('Vocab', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('.vocab-panel.open .vocab-search'), { message: 'the vocabulary panel' });
  await page.waitFor(() => document.querySelector('.vocab-panel .vocab-order'), { message: 'the sort control' });
  for (const h of await heights(page, '.vocab-panel .vocab-search, .vocab-panel .vocab-order')) assert.ok(h >= MIN_TARGET, `vocabulary panel field ${h}`);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.vocab-panel.open'), { message: 'the panel closed' });

  // The level-name field, and every control on the Marks tab, in Settings.
  await openWordLevels(page);
  const fields = await heights(page, '.level-editor input.level-name');
  assert.equal(fields.length, 1, 'the open level has a name field');
  for (const h of fields) assert.ok(h >= MIN_TARGET, `level name field ${h}`);
  for (const h of await heights(page, '.level-card-open, .level-handle:not(.level-handle-fixed), .level-bin, .level-style, .level-swatch, .level-add, .settings-action')) assert.ok(h >= MIN_TARGET, `Marks control ${h}`);
}

export async function toastTextIsNeverCutAndItsActionIsQuiet(ctx) {
  const page = await pageWith(ctx, {});
  await page.openBook(ctx.books.spanish);
  // "Mark unknown words in this chapter as known" gives an Undo toast.
  await page.clickButton('Vocab', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('.vocab-panel.open'), { message: 'the panel' });
  await page.clickButton('More', { within: '.vocab-panel .vocab-header' });
  await page.clickButton('Mark unknown', { within: '.vocab-panel', partial: true });
  const toast = await page.waitFor(
    () => {
      const t = document.querySelector('.undo-toast');
      if (!t) return null;
      const message = t.querySelector('.toast-message');
      const a = getComputedStyle(t.querySelector('.undo-btn'));
      return {
        clamp: getComputedStyle(message).webkitLineClamp,
        cut: message.scrollHeight > message.clientHeight + 1,
        border: a.borderTopColor,
        fill: a.backgroundColor,
      };
    },
    { message: 'an undo toast' },
  );
  assert.equal(toast.clamp, 'none', 'no line clamp');
  assert.equal(toast.cut, false, 'the message is not cut');
  assert.equal(toast.border, 'rgba(0, 0, 0, 0)', 'the action has no border at rest');
  assert.equal(toast.fill, 'rgba(0, 0, 0, 0)', 'the action has no fill at rest');
}

export async function aToastStaysAbovePracticeStartOnAPhone(ctx) {
  const page = await pageWith(ctx, {});
  await page.openBook(ctx.books.spanish);
  // One word tapped to learning, so that Practice has a card and its Start button.
  const rect = await page.evaluate(() => {
    const h = window.__e2e;
    const word = h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.dataset.name === undefined && s.textContent.length >= 4);
    return h.rect(word);
  });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => document.querySelector('.bottom-bar-stats')?.textContent.includes('1'), { message: 'a word marked' });
  await page.clickButton('Vocab', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Practice', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('.practice-content .practice-start'), { message: "Practice's start screen" });
  // An error toast, from a file that is not a book.
  const file = `${ctx.tempDir()}/notes.txt`;
  writeFileSync(file, 'Not a book.\n');
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [file]);
  await page.waitFor(() => document.querySelector('.practice-content .error-toast'), { message: 'an error toast in the dialog' });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 400)));
  const rects = await page.evaluate(() => {
    const r = (e) => {
      const b = e.getBoundingClientRect();
      return { top: b.top, bottom: b.bottom };
    };
    return { toast: r(document.querySelector('.practice-content .error-toast')), start: r(document.querySelector('.practice-content .practice-start')) };
  });
  assert.ok(rects.toast.bottom <= rects.start.top, `the toast (bottom ${rects.toast.bottom}) is above Start (top ${rects.start.top})`);
  assert.ok(rects.toast.top >= 0, 'the toast is on screen');
}

export async function focusModeExitHasThreeToOneContrastAtRest(ctx) {
  for (const theme of THEMES) {
    const page = await pageWith(ctx, { 'hilight-theme': theme });
    await page.openBook(ctx.books.spanish);
    await page.clickButton('More', { within: '.reader-toolbar' });
    await page.waitFor(() => document.querySelector('#overflow-menu.open'), { message: 'More' });
    await page.clickButton('Focus', { within: '#overflow-menu', partial: true });
    await page.waitFor(() => document.querySelector('.app.focus-mode .focus-bar .toolbar-btn'), { message: 'focus mode' });
    await page.evaluate(() => new Promise((r) => setTimeout(r, 400)));
    const ratio = await page.evaluate(() => {
      const button = document.querySelector('.focus-bar .toolbar-btn');
      const s = getComputedStyle(button);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const c = canvas.getContext('2d', { willReadFrequently: true });
      const rgb = (css) => {
        c.clearRect(0, 0, 1, 1);
        c.fillStyle = css;
        c.fillRect(0, 0, 1, 1);
        return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const bg = rgb(s.backgroundColor);
      const fg = rgb(s.color);
      const o = Number(s.opacity);
      const ink = fg.map((v, i) => o * v + (1 - o) * bg[i]);
      const lum = (a) => {
        const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 0.2126 * f(a[0]) + 0.7152 * f(a[1]) + 0.0722 * f(a[2]);
      };
      const [x, y] = [lum(ink), lum(bg)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    });
    assert.ok(ratio >= 3, `${theme}: the focus-mode exit icon has ${ratio.toFixed(2)}:1 at rest`);
    await page.close();
  }
}
