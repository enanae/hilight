/**
 * Touch targets and toasts after the design review (docs/real-book-test-report.md, "Menus, panels and dialogs"), at
 * 375 px: controls are at least 44 px, a toast's text is never cut and its action is quiet, a toast stays above
 * Practice's Start button.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';
import { raiseNotice } from './lib/toasts.mjs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const MIN_TARGET = 44;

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

/**
 * The height a finger can press: the box, plus a press area its ::after reaches beyond it (an ink pill's). A cell of a
 * joined row sits a few pixels inside its track (iPhone-native round), so a finger on the track's edge still lands on
 * it: the track's height counts.
 */
const pressHeights = (page, selector) =>
  page.evaluate(
    (sel) =>
      [...document.querySelectorAll(sel)]
        .filter((e) => e.getBoundingClientRect().height > 0)
        .map((e) => {
          if (e.parentElement?.classList.contains('joined-row')) return Math.round(e.parentElement.getBoundingClientRect().height * 10) / 10;
          const after = getComputedStyle(e, '::after');
          const beyond = after.content === 'none' || after.position !== 'absolute' ? 0 : Math.max(0, -parseFloat(after.top) || 0) + Math.max(0, -parseFloat(after.bottom) || 0);
          return Math.round((e.getBoundingClientRect().height + beyond) * 10) / 10;
        }),
    selector,
  );

export async function touchTargetsAreAtLeast44At375(ctx) {
  const page = await pageWith(ctx, {});
  await page.openBook(ctx.books.spanish);

  // The footline is one button the screen's width; the desk's places are large tiles.
  for (const h of await heights(page, '#footline .footline-row')) assert.ok(h >= MIN_TARGET, `the footline ${h}`);
  await page.openDesk();
  for (const h of await heights(page, '#desk .desk-place')) assert.ok(h >= MIN_TARGET, `a place on the desk ${h}`);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#desk'), { message: 'the desk closed' });

  // The Text sheet's colours, size buttons, spacing and Settings button.
  await page.openPlace('Text');
  await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'the Text sheet' });
  for (const h of await heights(page, '#text-sheet .theme-thumb, #text-sheet .size-step, #text-sheet .spacing-option, #text-sheet button.btn')) assert.ok(h >= MIN_TARGET, `Text sheet control ${h}`);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#text-sheet.open'), { message: 'the sheet closed' });

  // Contents' links.
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('.toc-panel.open .toc-link'), { message: 'Contents open' });
  const links = await heights(page, '.toc-panel.open .toc-link');
  assert.ok(links.length > 0, 'Contents has links');
  for (const h of links) assert.ok(h >= MIN_TARGET, `Contents link ${h}`);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.toc-panel.open'), { message: 'Contents closed' });

  // The vocabulary panel's controls: Words or Phrases, the search, the order, the level row and the rows (VT1 to VT4).
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('.vocab-panel.open .vocab-search'), { message: 'the vocabulary panel' });
  await page.waitFor(() => document.querySelector('.vocab-panel .vt-orders'), { message: 'the order row' });
  for (const h of await pressHeights(page, '.vocab-panel .vt-kind button, .vocab-panel .vocab-search, .vocab-panel .vt-orders button, .vocab-panel .vt-level-row button, .vocab-panel .vb-row-btn')) assert.ok(h >= MIN_TARGET, `vocabulary panel control ${h}`);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.vocab-panel.open'), { message: 'the panel closed' });

  // The level-name field, and every control on the Marks tab, in Settings.
  await openWordLevels(page);
  const fields = await heights(page, '.level-editor input.level-name');
  assert.equal(fields.length, 1, 'the open level has a name field');
  for (const h of fields) assert.ok(h >= MIN_TARGET, `level name field ${h}`);
  for (const h of await pressHeights(page, '.level-card-open, .level-handle:not(.level-handle-fixed), .level-bin, .level-style, .level-swatch, .level-add, .settings-action')) assert.ok(h >= MIN_TARGET, `Marks control ${h}`);
}

export async function toastTextIsNeverCutAndItsActionIsAButton(ctx) {
  const page = await pageWith(ctx, {});
  await page.openBook(ctx.books.spanish);
  // Marking the chapter's unknown words known (K, as the chapter's end does) gives a message about many words. Since
  // R21 design A its one action is "See 164", which opens the list with an Undo on each; a single word's is its Undo.
  await page.key('k');
  const toast = await page.waitFor(
    () => {
      const t = document.querySelector('.undo-toast');
      if (!t) return null;
      const message = t.querySelector('.message-line-text');
      const action = t.querySelector('.undo-button, .message-line-act');
      const a = getComputedStyle(action);
      return {
        clamp: getComputedStyle(message).webkitLineClamp,
        cut: message.scrollHeight > message.clientHeight + 1,
        border: a.borderTopColor,
        fill: a.backgroundColor,
        // A small button (kind 5) is drawn 32 px and reaches 44 px with its ::after target.
        height: (() => {
          const b = action;
          const reach = Math.max(0, -parseFloat(getComputedStyle(b, '::after').top) || 0);
          return b.getBoundingClientRect().height + 2 * reach;
        })(),
      };
    },
    { message: 'an undo toast' },
  );
  assert.equal(toast.clamp, 'none', 'no line clamp');
  assert.equal(toast.cut, false, 'the message is not cut');
  // Round 6 (Q10): the action looks like a button, and is a whole finger tall. Since the iPhone-native round a button
  // is filled rather than outlined: an edge or a fill.
  assert.ok(toast.border !== 'rgba(0, 0, 0, 0)' || toast.fill !== 'rgba(0, 0, 0, 0)', 'the action has an edge or a fill');
  assert.ok(toast.height >= 44, `the action is at least 44 px to tap (${toast.height})`);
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
  await page.waitFor(() => window.__e2e.counts().learning === 1, { message: 'a word marked' });
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-start'), { message: "Practice's start screen" });
  await raiseNotice(page);
  await page.waitFor(() => document.querySelector('.practice-content .notice-toast'), { message: 'a toast in the dialog' });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 400)));
  const rects = await page.evaluate(() => {
    const r = (e) => {
      const b = e.getBoundingClientRect();
      return { top: b.top, bottom: b.bottom };
    };
    return { toast: r(document.querySelector('.practice-content .notice-toast')), start: r(document.querySelector('.practice-content .practice-start')) };
  });
  assert.ok(rects.toast.bottom <= rects.start.top, `the toast (bottom ${rects.toast.bottom}) is above Start (top ${rects.start.top})`);
  assert.ok(rects.toast.top >= 0, 'the toast is on screen');
}
