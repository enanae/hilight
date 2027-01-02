/**
 * Open in Vocabulary from the phone's low word panel (Ane, 10 Dec: "glitchy"; recorded frame by frame): the word's
 * page comes up as the page, never the list first, and the word panel stands still until that page lies over it,
 * rather than sink away while Vocabulary rises. Back on that page goes back to the book.
 */
import assert from 'node:assert/strict';
import { LAPTOP, openFullReader, PHONE, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

export async function phoneOpenInVocabularyShowsTheWordsPageFromTheFirstFrame(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await page.setReducedMotion(false);
  await page.evaluate(async () => {
    await window.__e2e.reach(window.__e2e.words()[60]);
    window.__e2e.words()[60].scrollIntoView({ block: 'center' });
  });
  await settle(page, 300);
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[60]));
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low'), { message: 'the low word panel' });
  await settle(page, 600);
  await page.evaluate(() => {
    window.__frames = [];
    const look = () => {
      const vocab = document.querySelector('#vocab-panel.open');
      window.__frames.push({
        vocab: vocab !== null,
        page: vocab?.querySelector('.vt-word-head') != null,
        // On a slow phone Vocabulary's frame is there first, with grey lines, until its code has come.
        waiting: vocab?.querySelector('.panel-waiting-body') != null,
        panelTop: document.querySelector('.hl-popup')?.getBoundingClientRect().top ?? null,
        rising: document.querySelector('#vocab-panel.card-moving') !== null,
      });
      if (window.__frames.length < 60) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await settle(page, 1200);
  const frames = await page.evaluate(() => window.__frames);
  const shown = frames.filter((f) => f.vocab);
  assert.ok(shown.some((f) => f.page), 'Vocabulary opened on the word page');
  assert.equal(shown.filter((f) => !f.page && !f.waiting).length, 0, `every frame of Vocabulary shows the word page, not the list first: ${shown.map((f) => (f.page ? 'page' : f.waiting ? 'waiting' : 'list')).join(' ')}`);
  const untilItRests = frames.slice(0, frames.findLastIndex((f) => f.rising) + 1);
  assert.ok(untilItRests.length > 0, 'the page of the word was seen coming up');
  assert.deepEqual([...new Set(untilItRests.map((f) => f.panelTop))], [frames[0].panelTop], 'the word panel stands still under Vocabulary, and the foot of the page is never bare');
  assert.equal(frames.at(-1).panelTop, null, 'the word panel is gone once the page lies over it');
  const last = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .frame-last button')].map((button) => button.getAttribute('aria-label') ?? button.textContent));
  assert.deepEqual(last, ['Close vocabulary'], 'Close stands there alone, and leads back to the book');
}

/**
 * On a laptop the word's page stands beside the list (VT10), so the list must still hold the book's words. It said "No
 * words match the current filters" beside the page for a reader with 96 words marked (Ane, 18 Dec, Chinese starter):
 * the list was left unworked while the page was open, as on a phone, where the page covers it.
 */
export async function laptopOpenInVocabularyKeepsTheListBesideThePage(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  const word = await page.evaluate(() => {
    const marked = window.__e2e.words().find((w) => window.__e2e.inView(w) && Number(w.dataset.level) > 0 && Number(w.dataset.level) < 5);
    return marked?.textContent ?? null;
  });
  assert.ok(word, 'a marked word on screen');
  const at = await page.wordRect(word, 0, { scroll: true });
  // A right-click opens a word's card with a mouse (a click changes its level).
  await page.rightClick(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: `the word card of ${word}` });
  await settle(page, 400);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-word-head'), { message: 'the word page' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row'), { message: "the book's marked words in the list beside the page" });
  await settle(page, 600);
  const said = await page.evaluate(() => document.querySelector('#vocab-panel')?.textContent ?? '');
  assert.ok(!said.includes('No words match'), 'the list beside the page does not say no words match');
}

/**
 * The word page's tabs never move under the pointer (press-in-place rule): Origin, greyed out while the word's history
 * is asked for, stays in its place when none is found. Taking it away moved Context, Forms and Family by 20, 40 and
 * 60 px a moment after the page came, so a press meant for Family landed on Forms (18 Dec).
 */
export async function theWordPagesTabsStayWhereTheyAreWhenAWordHasNoHistory(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  const word = await page.wordRect('كتاب', 0, { scroll: true });
  await page.rightClick(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the card of كتاب' });
  await page.evaluate(() => {
    window.__tabs = [];
    const look = () => {
      const tabs = [...document.querySelectorAll('#vocab-panel .vt-tabs [role="tab"]')];
      if (tabs.length) window.__tabs.push(tabs.map((t) => `${t.textContent.trim()}@${Math.round(t.getBoundingClientRect().x)}`).join(' '));
      if (window.__tabs.length < 120) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await settle(page, 1500);
  const seen = [...new Set(await page.evaluate(() => window.__tabs))];
  assert.equal(seen.length, 1, `the tabs stayed where they came: ${seen.join(' then ')}`);
  assert.match(seen[0], /Origin@/, 'Origin is in its place');
  await page.clickButton('Origin', { within: '#vocab-panel .vt-tabs' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-history-line')?.textContent === 'No history of this word was found.', { message: 'Origin says there is no history' });
}

/**
 * Open in Vocabulary on a laptop draws only the rows around the word in the list beside its page, as A to Z does: it
 * drew every row up to the word (1,500 rows in a starter book), which held the page for seconds (Ane, 21 Dec 2026: lag
 * in the actions used most). The rows above wait behind Show earlier, and come when the reader moves the list.
 */
export async function laptopOpenInVocabularyDrawsOnlyTheRowsAroundTheWord(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(new URL('../public/starters/es.epub', import.meta.url).pathname, { timeout: 120_000 });
  await settle(page, 1500);
  // A word near the end of the list (Recent lists the words never marked after the marked ones, in the book's order).
  for (let i = 0; i < 6; i++) await page.evaluate(() => window.__e2e.scroller().scrollBy(0, window.innerHeight * 0.8));
  await settle(page, 800);
  const at = await page.evaluate(() => {
    const w = window.__e2e.words().filter((s) => window.__e2e.inView(s) && s.getBoundingClientRect().top > 80 && s.textContent.length > 3)[2];
    return w ? { ...window.__e2e.rect(w), word: w.textContent } : null;
  });
  assert.ok(at, 'a word on screen');
  await page.rightClick(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: `the word card of ${at.word}` });
  await settle(page, 400);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-word-head'), { message: 'the word page' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row'), { message: 'the rows around the word' });
  await settle(page, 800);
  const list = await page.evaluate(() => ({
    rows: document.querySelectorAll('#vocab-panel .vb-row').length,
    earlier: document.querySelector('#vocab-panel .vb-show-earlier') !== null,
  }));
  assert.ok(list.rows <= 310, `only the rows around the word are drawn (${list.rows} rows)`);
  if (!list.earlier) return;
  // The rows above come once the reader moves the list towards them.
  const scroller = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vocab-scroll')));
  await page.mouse('mouseMoved', scroller.x, scroller.y);
  for (let i = 0; i < 4; i++) {
    await page.session.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: scroller.x, y: scroller.y, deltaX: 0, deltaY: -400 });
    await settle(page, 300);
  }
  await page.waitFor((n) => document.querySelectorAll('#vocab-panel .vb-row').length > n, { message: 'the rows above drawn' }, list.rows);
}

/**
 * Beside the page of a second word opened from the book, the list shows that word among its rows too. The book's words
 * are known by then, and the list said that nothing was marked instead (25 Dec 2026).
 */
export async function laptopTheListShowsTheSecondWordOpenedToo(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const text of ['casa', 'ventana']) {
    const word = await page.wordRect(text, 0, { scroll: true });
    await page.rightClick(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { message: `the word card of ${text}` });
    await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
    await page.waitFor((w) => document.querySelector('#vocab-panel.open .vt-word-word')?.textContent.trim() === w, { message: `the page of ${text}` }, text);
    await page.waitFor((w) => [...document.querySelectorAll('#vocab-panel .vb-row')].some((row) => row.dataset.key === w), { message: `${text} among the rows of the list` }, text);
    await page.escapeOut();
    for (let i = 0; i < 3 && (await page.evaluate(() => document.querySelector('#vocab-panel.open') !== null)); i++) {
      await page.key('Escape');
      await page.settled();
    }
  }
}
