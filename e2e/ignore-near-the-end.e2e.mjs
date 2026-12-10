/**
 * Ane, 10 Dec ("pressing ignore at end of chapter doesn't scroll word enough"): Ignore splits the chapter's words anew,
 * and the chapter's end below the text was taken down and put up again. For a frame the page ran short, the book was
 * pulled back by what it lost, and the word the panel had moved to in the last lines stood under the panel, then came up
 * in steps. The end stays up now, and the next word is clear of the panel at once.
 */
import assert from 'node:assert/strict';
import { PHONE, openFullReader } from './lib/full-reader.mjs';
import { SAFARI } from './lib/late-layout.mjs';
import { define } from './edge-lib.mjs';

export const knownDefects = {};
export const timeouts = { phoneIgnoreInAChaptersLastLinesKeepsTheNextWordClearOfThePanel: 120_000 };

export async function phoneIgnoreInAChaptersLastLinesKeepsTheNextWordClearOfThePanel(ctx) {
  // A long chapter laid out in Safari's way (late-layout.ts), as on Ane's iPhone.
  const page = await openFullReader(ctx, PHONE);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: SAFARI });
  await page.reload({ timeout: 30_000 });
  await page.waitForBook({ timeout: 60_000 });
  await page.waitFor(() => !window.__e2e.busy(), { timeout: 30_000, message: 'the chapter marked' });
  await page.settled({ atLeast: 1500 });
  await page.setReducedMotion(false);
  const words = await page.evaluate(() => window.__e2e.words().map((w) => w.textContent));
  const at = words.length - 25;
  await define(page, words[at], words.slice(0, at).filter((w) => w === words[at]).length);
  await page.settled({ atLeast: 1000 });
  for (let i = 0; i < 3; i++) {
    const seen = await page.evaluate(async () => {
      const ignore = [...(window.__e2e.popup()?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === 'Ignore');
      if (!ignore) return null;
      const scroller = window.__e2e.scroller();
      const before = scroller.scrollTop;
      ignore.click();
      const endUp = window.__e2e.root().querySelector('.hl-chapter-end') !== null;
      const pulledBack = Math.round(before - scroller.scrollTop);
      // The book's glide to the word takes --dur-scroll (0.45 s).
      await new Promise((r) => setTimeout(r, 700));
      const word = window.__e2e.words().find((s) => s.classList.contains('hl-pressed'));
      const panel = window.__e2e.popup();
      return { label: window.__e2e.popupLabel(), pressed: window.__e2e.root().querySelectorAll('.hl-pressed').length, endUp, pulledBack, word: word?.textContent, clear: word && panel ? Math.round(panel.getBoundingClientRect().top - word.getBoundingClientRect().bottom) : null };
    });
    if (seen === null) break;
    // Past the chapter's last word the panel closes and the chapter's end comes into view (PR 697).
    if (seen.label === null) break;
    assert.ok(seen.endUp, `the chapter's end stays up after Ignore (${JSON.stringify(seen)})`);
    assert.ok(seen.pulledBack <= 1, `the book is not pulled back (${JSON.stringify(seen)})`);
    assert.ok(seen.clear !== null && seen.clear >= 0, `the next word is above the panel (${JSON.stringify(seen)})`);
  }
}
