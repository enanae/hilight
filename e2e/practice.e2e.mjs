/**
 * Practice with cards (story 22.1) on a phone: words tapped to learning in
 * the Spanish book, a session from the vocabulary panel with the direction
 * "mixed" (word first and meaning first in turn), one word missed, and the
 * next session starting with that word. The dialog fills the screen and its
 * buttons are at least 44 px tall.
 */
import assert from 'node:assert/strict';

export const knownDefects = {
  // Seen after the vocabulary panel stopped looking up every saved word's dictionary form when it opens (reader fixes, item 11):
  // "Practise again" counts 2 due where 1 (the missed word) is expected. Likely cause, not confirmed: "hablaba" is now found to be a
  // form of "hablar" during the session, and the answer and the record's move to the dictionary form cross. To be investigated.
  practiceSessionOnAPhone: 'a practice record and a dictionary form learned during the session cross (suspected): 2 due after the session where 1 is expected',
};

/** Tap each word once, to learning (the canned dictionary has entries for "casa" and "hablaba" only). */
async function tapToLearning(page, words) {
  for (const word of words) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    assert.ok(rect, `"${word}" is in the chapter`);
    await page.click(rect.x, rect.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
}

/** What the practice dialog shows now: the card's word (null while hidden), and its buttons. */
function cardState(page) {
  return page.evaluate(() => {
    const dialog = document.querySelector('.modal.practice-content');
    if (!dialog) return null;
    const label = (b) => b.textContent.replace(/\s+/g, ' ').trim();
    const word = dialog.querySelector('.practice-word')?.firstChild?.textContent ?? null;
    return {
      word,
      position: dialog.querySelector('.practice-position')?.textContent ?? null,
      hidden: dialog.querySelector('.practice-defs .practice-blank') !== null || (word === null && dialog.querySelector('.practice-card') !== null),
      buttons: [...dialog.querySelectorAll('.practice-actions button')].map(label),
      summary: dialog.querySelector('.practice-summary')?.textContent ?? null,
    };
  });
}

export async function practiceSessionOnAPhone(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-practice-direction', 'mixed'));
  await page.reload();
  await page.openBook(ctx.books.spanish);
  await tapToLearning(page, ['casa', 'hablaba']);

  await page.clickButton('Vocab', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Practice', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('.modal.practice-content[open]'), { message: 'the practice dialog' });

  // The dialog fills the phone's screen.
  const box = await page.evaluate(() => {
    const r = document.querySelector('.modal.practice-content').getBoundingClientRect();
    return { width: r.width, height: r.height };
  });
  assert.deepEqual(box, { width: 375, height: 812 }, 'the dialog fills the screen');
  const status = await page.evaluate(() => document.querySelector('.practice-due').textContent);
  assert.equal(status, '2 due now. This session: 2 cards.');
  await page.clickButton('Start', { within: '.practice' });

  // Answer every card: tap "Show answer" (or press Space), miss the first word once, know the rest.
  const seen = [];
  let missed = null;
  const directions = new Set();
  for (let i = 0; i < 12; i++) {
    let state = await page.waitFor(() => document.querySelector('.practice-summary, .practice-reveal, .practice-actions button'), { message: 'a card or the end' }).then(() => cardState(page));
    if (state.summary) break;
    if (state.buttons.includes('Skip')) {
      await page.clickButton('Skip', { within: '.practice' });
      seen.push('(skipped)');
      continue;
    }
    directions.add(state.word === null ? 'meaning' : 'word');
    if (i % 2 === 0) await page.clickButton('Show answer', { within: '.practice', partial: true });
    else await page.key(' ');
    await page.waitFor(() => document.querySelector('.practice-knew'), { timeout: 10_000, message: 'the answer revealed' });
    state = await cardState(page);
    assert.ok(state.word, 'the word shows once revealed');
    const heights = await page.evaluate(() => [...document.querySelectorAll('.practice-actions button')].map((b) => b.getBoundingClientRect().height));
    assert.ok(heights.every((h) => h >= 44), `answer buttons are at least 44 px tall (${heights.join(', ')})`);
    seen.push(state.word);
    if (missed === null) {
      missed = state.word;
      await page.clickButton('Did not know', { within: '.practice', partial: true });
    } else await page.clickButton('Knew it', { within: '.practice', partial: true });
  }
  const end = await cardState(page);
  assert.match(end.summary ?? '', /^Session done\. 2 words, 1 known, 1 missed\./, `the session ended: ${seen.join(', ')}`);
  assert.equal(seen.filter((w) => w === missed).length, 2, 'the missed word came again in the session');
  assert.deepEqual([...directions].sort(), ['meaning', 'word'], 'cards in both directions');

  // The next session: the missed word first.
  await page.clickButton('Practise again', { within: '.practice' });
  const again = await page.evaluate(() => document.querySelector('.practice-due').textContent);
  assert.equal(again, '1 due now. This session: 1 card.');
  await page.clickButton('Start', { within: '.practice' });
  await page.key(' ');
  await page.waitFor(() => document.querySelector('.practice-knew'), { timeout: 10_000, message: 'the answer revealed' });
  assert.equal((await cardState(page)).word, missed, 'the missed word comes first');
  await page.key('2');
  await page.waitFor(() => document.querySelector('.practice-summary'), { message: 'the second session ended' });
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.modal') === null, { message: 'practice closed' });
}
