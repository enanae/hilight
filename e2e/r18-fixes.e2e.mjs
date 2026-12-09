/**
 * Fixes after the walkthrough R18 (6 Dec 2026, after the day's merges): a word the panel moves on to after a mark is
 * not a lookup.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

/** The words of the reading diary's latest session that it counts as looked up. */
function lookedUp(page) {
  return page.evaluate(async () => {
    const all = await window.__e2e.diary();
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
  await page.settled({ atLeast: 1500 });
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
  // No Undo after one word's level (Ane, 9 Dec): the line names the word and its level, with × only.
  await page.waitFor(() => document.querySelector('.panel-message-line') !== null, { message: 'the message' });
  await page.clickButton('Dismiss', { within: '.panel-message-line' });
  await page.waitFor(() => document.querySelector('.panel-message-line') === null, { message: 'the message put away' });
  assert.ok(await page.evaluate(() => window.__e2e.popup() !== null), 'the panel stays open');
}

/** Ignore in Fix moves on to the next word, which opens as usual, not on Fix (R18, R11). */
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
  // Fix is a button on the low word panel's row; the page that grows from it has no Fix tab (PR 449).
  await page.clickButton('Fix', { within: '.hl-popup .word-panel-low' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix tab' });
  await page.evaluate(() => window.__e2e.popup().querySelector('.fix-tab button[aria-keyshortcuts="I"], .fix-tab button')?.scrollIntoView({ block: 'nearest' }));
  await page.clickButton('Ignore', { within: '.fix-tab', partial: true });
  const pressedWord = () => window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.dataset.word;
  await page.waitFor(`(${pressedWord})() !== undefined && (${pressedWord})() !== ${JSON.stringify(first.word)}`, { message: 'the panel moved on' });
  await page.settled({ atLeast: 300 });
  const tab = await page.evaluate(() => window.__e2e.popup()?.querySelector('[role="tab"][aria-selected="true"]')?.textContent ?? null);
  assert.notEqual(tab, 'Fix', 'the next word does not open on the Fix tab');
  assert.equal(await page.evaluate(() => window.__e2e.popup()?.querySelector('.fix-tab') ?? null), null);
}

/**
 * A highlighted word outside the book answers a tap as in the book (R18 Q5): in the diary, with "A tap on a word:
 * Shows its definition", a tap opens the word's page in Vocabulary; with "Marks it", a tap moves it one level along.
 */
export async function aTapOnAWordInTheDiaryDoesWhatItDoesInTheBook(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-touch-gestures', 'hold-menu'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the panel of casa' });
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa set to Learning' });
  await page.key('Escape');
  await page.waitFor(async () => (await window.__e2e.diary()).some((s) => s.words.some((w) => w.word === 'casa')), { message: 'casa in the diary' });

  const openWordInDiary = async () => {
    await page.openPlace('History');
    await page.waitFor(() => document.querySelector('.diary-entry-head'), { message: 'the diary' });
    await page.evaluate(() => document.querySelector('.diary-entry-head').click());
    return page.waitFor(() => {
      const w = [...document.querySelectorAll('.diary-word-rows .panel-word')].find((s) => s.textContent === 'casa');
      return w ? window.__e2e.rect(w) : null;
    }, { message: 'casa in the session' });
  };
  let at = await openWordInDiary();
  await page.click(at.x, at.y);
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word[role="dialog"]')?.textContent.includes('casa'), { message: "casa's page in Vocabulary" });
  assert.equal(await page.evaluate(() => document.querySelector('dialog.modal[open]')), null, 'the diary closed for it');
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '1', 'the tap changed no level');

  // Marks it: the same tap moves casa along, as in the book.
  await page.evaluate(() => localStorage.setItem('hilight-touch-gestures', 'ring'));
  await page.reload();
  await page.openBook(ctx.books.spanish);
  at = await openWordInDiary();
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '2', { message: 'casa moved on to Known' });
}

/** The chapter end's session words open their page in Vocabulary on a tap too, with "Shows its definition" (R18 Q5). */
export async function aTapOnASessionWordAtTheChapterEndOpensItsPage(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-touch-gestures', 'hold-menu'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the panel of casa' });
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.key('Escape');
  await page.waitFor(() => !window.__e2e.popup(), { message: 'the panel closed' });
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  const at = await page.waitFor(() => {
    const w = [...window.__e2e.root().querySelectorAll('.hl-this-sitting .panel-word')].find((s) => s.textContent === 'casa');
    if (!w) return null;
    w.scrollIntoView({ block: 'center' });
    return window.__e2e.rect(w);
  }, { message: 'casa among the session words' });
  await new Promise((r) => setTimeout(r, 300));
  const again = await page.evaluate(() => window.__e2e.rect([...window.__e2e.root().querySelectorAll('.hl-this-sitting .panel-word')].find((s) => s.textContent === 'casa')));
  await page.click(again.x, again.y);
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word[role="dialog"]')?.textContent.includes('casa'), { message: "casa's page in Vocabulary" });
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no word panel in the book');
  assert.ok(at);
}
