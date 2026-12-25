/** A tap on a word outside the book: in the reading log, and among the session's words at a chapter's end. */
import assert from 'node:assert/strict';

export const knownDefects = {};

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
    await page.openPlace('Reading log');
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
  await page.settled();
  const again = await page.evaluate(() => window.__e2e.rect([...window.__e2e.root().querySelectorAll('.hl-this-sitting .panel-word')].find((s) => s.textContent === 'casa')));
  await page.click(again.x, again.y);
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word[role="dialog"]')?.textContent.includes('casa'), { message: "casa's page in Vocabulary" });
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no word panel in the book');
  assert.ok(at);
}
