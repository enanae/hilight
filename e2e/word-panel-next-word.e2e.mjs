/**
 * The word the panel moves on to after a mark or an ignore, and the word pressed while Fix is open: how the panel
 * opens on it, and what counts as looked up.
 */
import assert from 'node:assert/strict';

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

/** R18 Q6 had a × on the panel's "word: Learning" line; since 9 Dec (Ane) a level shows no line at all. */
export async function aLevelInThePanelShowsNoMessage(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const first = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((s) => window.__e2e.inView(s))));
  await page.longPress(first.x, first.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the panel' });
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.settled({ atLeast: 400 });
  assert.equal(await page.evaluate(() => document.querySelector('.panel-message-line')), null, 'no message after the level');
  assert.ok(await page.evaluate(() => window.__e2e.popup() !== null), 'the panel stays open');
}

/**
 * The next word opens as usual, not on Fix (R18, R11). Ignore left Fix on 10 Dec (#719) and stands with the levels,
 * so the reader leaves Fix by Back, then Ignores; the word that follows must not take over the Fix step. "Go to the next
 * word" is on, so Ignore goes on as a level does.
 */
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
  await page.clickButton('Fix', { within: '.hl-popup .word-panel-low' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix step' });
  assert.equal(await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.fix-tab button')].some((b) => /Ignore/.test(b.textContent))), false, 'Ignore is not on Fix');
  await page.clickButton('Back to the word', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') === null, { message: 'back on the word' });
  await page.clickButton('Ignore', { within: '.hl-popup' });
  const pressedWord = () => window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.dataset.word;
  await page.waitFor(`(${pressedWord})() !== undefined && (${pressedWord})() !== ${JSON.stringify(first.word)}`, { message: 'the panel moved on' });
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => window.__e2e.popup()?.querySelector('.fix-tab') ?? null), null, 'the next word does not open on Fix');
  assert.ok(await page.evaluate(() => window.__e2e.popup()?.querySelector('.word-panel-low') !== null), 'the next word opens on its low panel');
}

/** A word pressed in the book while Fix is open opens on its low panel: Fix never carries over to another word. */
export async function anotherWordPressedWhileFixIsOpenOpensOnItsLowPanel(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const [first, second] = await page.evaluate(() =>
    window.__e2e.words().filter((s) => window.__e2e.inView(s)).slice(0, 2).map((s) => ({ ...window.__e2e.rect(s), word: s.dataset.word })));
  await page.longPress(first.x, first.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the panel' });
  await page.clickButton('Fix', { within: '.hl-popup .word-panel-low' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix step' });
  await page.longPress(second.x, second.y);
  await page.waitFor(`window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.dataset.word === ${JSON.stringify(second.word)}`, { message: 'the second word pressed' });
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => window.__e2e.popup()?.querySelector('.fix-tab') ?? null), null, 'the second word does not open on Fix');
}
