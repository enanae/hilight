/**
 * The pieces Arabic writes onto a word, in the word panel's row of parts (Ane, 18 Dec 2026: وَجَدَّتِي showed only
 * "grandmother"): يَدِهِ is يَد "hand" + ـهِ "his".
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

export async function anArabicWordNamesWhatIsWrittenOntoIt(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabicVowelled);
  const word = await page.wordRect('يَدِهِ', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => /hand/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the definition of يَدِهِ' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-parts') !== null, { message: 'the row of parts' });
  const row = await page.evaluate(() => {
    const parts = window.__e2e.popup().querySelector('.word-panel-low-parts');
    return { text: parts.textContent.replace(/\s+/g, ' ').trim(), dir: parts.getAttribute('dir'), overflowY: getComputedStyle(parts).overflowY };
  });
  assert.match(row.text, /يَد\s*\+\s*ـهِ\s*his, him, its/, `the word, then "his": ${row.text}`);
  assert.equal(row.dir, 'rtl', 'the row runs right to left, as the book does');
  // The dots under ـي and the marks above and below the letters reach past the line: the row cuts only sideways.
  assert.equal(row.overflowY, 'visible', 'nothing above or below the row\'s letters is cut off');
}
