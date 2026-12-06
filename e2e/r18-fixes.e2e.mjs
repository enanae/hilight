/**
 * Fixes after the walkthrough R18 (6 Dec 2026, after the day's merges): a word the panel moves on to after a mark is
 * not a lookup.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

/** The words of the reading diary's latest session that it counts as looked up. */
function lookedUp(page) {
  return page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('hilight-diary') ?? '[]');
    return (all.at(-1)?.words ?? []).filter((w) => w.looked).map((w) => w.word);
  });
}

export async function aWordReachedByMovingOnIsNotLookedUp(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  // A new reader's default: the panel moves on after a mark (the tests start with it off).
  await page.evaluate(() => localStorage.setItem('hilight-word-mode-move-on', 'on'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  const first = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => window.__e2e.inView(s));
    return { ...window.__e2e.rect(span), word: span.dataset.word };
  });
  // The test pages start with taps that change the level: a hold opens the panel.
  await page.longPress(first.x, first.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the panel' });
  await page.clickButton('Learning', { within: '.hl-popup' });
  const pressedWord = () => window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.dataset.word;
  await page.waitFor(`(${pressedWord})() !== undefined && (${pressedWord})() !== ${JSON.stringify(first.word)}`, { message: 'the panel moved on' });
  const next = await page.evaluate(`(${pressedWord})()`);
  // The diary notes a lookup once the panel is drawn, and saves a moment later.
  await sleep(1500);
  const looked = await lookedUp(page);
  assert.ok(looked.includes(first.word), `the word asked for is looked up: ${looked}`);
  assert.ok(!looked.includes(next), `the word moved on to is not: ${next} in ${looked}`);
}

/** Every message can be closed (R18, Q6): the panel's "word: Learning" line with Undo has a × that puts it away. */
export async function thePanelsMessageCanBeClosed(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const first = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((s) => window.__e2e.inView(s))));
  await page.longPress(first.x, first.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the panel' });
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('.word-panel-state .word-panel-undo') !== null, { message: 'the message with Undo' });
  await page.clickButton('Dismiss', { within: '.word-panel-state' });
  await page.waitFor(() => document.querySelector('.word-panel-state .word-panel-undo') === null, { message: 'the message put away' });
  assert.ok(await page.evaluate(() => window.__e2e.popup() !== null), 'the panel stays open');
}

/** Ignore on the Fix tab moves on to the next word, which opens on its first tab, not on Fix (R18, R11). */
export async function theWordAfterAnIgnoreOpensOnItsFirstTab(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const first = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => window.__e2e.inView(s));
    return { ...window.__e2e.rect(span), word: span.dataset.word };
  });
  await page.longPress(first.x, first.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the panel' });
  await page.wholeSheet();
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix tab' });
  await page.evaluate(() => window.__e2e.popup().querySelector('.fix-tab button[aria-keyshortcuts="I"], .fix-tab button')?.scrollIntoView({ block: 'nearest' }));
  await page.clickButton('Ignore', { within: '.fix-tab', partial: true });
  const pressedWord = () => window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.dataset.word;
  await page.waitFor(`(${pressedWord})() !== undefined && (${pressedWord})() !== ${JSON.stringify(first.word)}`, { message: 'the panel moved on' });
  await sleep(300);
  const tab = await page.evaluate(() => window.__e2e.popup()?.querySelector('[role="tab"][aria-selected="true"]')?.textContent ?? null);
  assert.notEqual(tab, 'Fix', 'the next word does not open on the Fix tab');
  assert.equal(await page.evaluate(() => window.__e2e.popup()?.querySelector('.fix-tab') ?? null), null);
}
