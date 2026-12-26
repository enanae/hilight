/** When someone new gets the first tips, and that a tap on a word shows no message. */
import assert from 'node:assert/strict';
import { open, press, shot } from './lib/open-counting-lookups.mjs';

export const knownDefects = {};

/** The tip on the page: its text and where it stands against the text, or null. */
const tipOnPage = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.slip-tip');
    if (!el) return null;
    return { bottom: el.getBoundingClientRect().bottom, text: el.textContent, footline: document.querySelector('#footline').getBoundingClientRect().top };
  });

/** Close the open definition or phrase with its × (a tap beside a word opens that word where a tap gives the meaning). */
async function closePopup(page) {
  const close = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.panel-nav-close, .hl-popup-close')));
  await page.click(close.x, close.y);
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
}

/**
 * Round A (MA8): no tip as a book opens and no outlined word. A tip comes only when a longer way was used: here, the
 * panel closed and the next new word tapped three times in a row brings the › tip, above the bottom bar. × closes it,
 * and it never comes again.
 */
export async function tipsComeOnlyAfterALongerWay(ctx) {
  const page = await open(ctx, { hint: true, settings: { 'hilight-touch-gestures': 'hold-menu' } });
  await page.settled({ atLeast: 500 });
  assert.equal(await tipOnPage(page), null, 'no tip as the book opens');
  assert.equal(await page.evaluate(() => window.__e2e.words().some((s) => s.classList.contains('hl-tip-word'))), false, 'no outlined word');
  // Four new words in a row, each opened by a tap with the panel closed between; slower than the phrase tip's few seconds.
  const words = await page.evaluate(() => {
    const h = window.__e2e;
    const all = h.words().filter((s) => h.inView(s) && s.dataset.level === '0');
    return all.slice(0, 4).map((s, i) => ({ ...h.rect(s), i }));
  });
  assert.equal(words.length, 4, 'four new words on screen');
  for (const [n, word] of words.entries()) {
    await page.click(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup(), { message: `word ${n + 1} open` });
    if (n < 3) {
      assert.equal(await tipOnPage(page), null, `no tip after ${n + 1} taps`);
      await closePopup(page);
      await page.settled({ atLeast: 4200 });
    }
  }
  const tip = await page.waitFor(() => document.querySelector('.slip-tip')?.textContent, { message: 'the › tip' });
  assert.match(tip, /›/);
  await shot(page, 'phone-06-tip-arrows');
  await page.clickButton('Close tip');
  await page.waitFor(() => document.querySelector('.slip-tip') === null, { message: 'the tip closed' });
  const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('hilight-tips')));
  assert.ok(stored.done.length > 0, `kept as shown (${JSON.stringify(stored)})`);
}

export async function aTapShowsNoMessage(ctx) {
  // A reader who has set a tap to mark a word.
  const page = await open(ctx, { settings: { 'hilight-touch-gestures': 'ring' } });
  // The owner's first finding (6 Dec) was a tap raising a separate "casa: learning · Undo" notice box; R21 design A
  // made it one message line. Since 9 Dec (Ane: "why do i still get notifs of the mark i put on a word") a tap that
  // marks shows no message at all: the word's mark is the sign.
  const notices = () =>
    page.evaluate(() => [...document.querySelectorAll('.app > .toast-area > *')].filter((el) => window.__e2e.visible(el)).map((el) => window.__e2e.text(el)));
  const nothingShown = async (w) => {
    const shown = await notices();
    assert.equal(shown.length, 0, `no message after the tap on ${w} (${JSON.stringify(shown)})`);
  };
  for (const w of ['casa', 'vivía', 'pequeña']) {
    const r = await page.wordRect(w, 0);
    await page.click(r.x, r.y);
    await page.waitFor((t) => window.__e2e.levelsOf(t).some((l) => l !== '0' && l !== undefined), { message: `${w} marked by the tap` }, w);
    await page.settled({ atLeast: 400 });
    await nothingShown(w);
  }
  await shot(page, 'phone-07-tap-no-message');
  // With the sheet open, a tap on another word marks it and closes the sheet (QM3), and again shows nothing.
  await press(page, 'agua');
  const rio = await page.wordRect('río', 1);
  await page.click(rio.x, rio.y);
  await page.waitFor(() => window.__e2e.popup() === null && window.__e2e.levelsOf('río').every((l) => l === '1'), { message: 'río marked, the sheet closed' });
  await page.settled({ atLeast: 400 });
  await nothingShown('río');
}
