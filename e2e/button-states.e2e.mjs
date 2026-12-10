/**
 * Round B, the button looks (locked by Ane, 6 Dec): one main button per screen, Undo a small ordinary button, a
 * greyed-out button with no fill, dimmed (since the iPhone-native round: no dashed edge) and a line that says why, one
 * chosen look (since the iPhone-native round, Ane's "Ink 3": filled with ink, no tick), the focus ring only after a key
 * press, and Stronger marks on by default for Chinese and Japanese.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

/** Runs in the page: the visible main buttons inside a root. */
function mainButtons(root) {
  return [...document.querySelector(root).querySelectorAll('.btn-primary')].filter((b) => b.getClientRects().length > 0).map((b) => b.textContent.trim());
}

/** Runs in the page: how a button is drawn. */
function looks(selector) {
  const b = document.querySelector(selector);
  if (!b) return null;
  const s = getComputedStyle(b);
  return { disabled: b.disabled, dimmed: Number(s.opacity) < 0.6, fill: s.backgroundColor, primary: b.classList.contains('btn-primary') };
}

async function learningWords(page, words) {
  for (const word of words) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
}

/** Tap a button in the practice dialog by its class, as a finger does. */
async function tap(page, selector) {
  const rect = await page.waitFor((s) => {
    const b = document.querySelector(s);
    return b && !b.disabled ? window.__e2e.rect(b) : null;
  }, { message: selector }, selector);
  await page.click(rect.x, rect.y);
}

export async function phonePracticeHasOneMainButtonAndSaysWhyNextWaits(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await learningWords(page, ['casa', 'hablaba', 'río']);
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the start screen' });
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  assert.deepEqual(await page.evaluate(mainButtons, '.practice-content'), ['Start with 3 words'], 'the start screen has one main button');
  await page.clickButton('Start with 3 words', { within: '.practice' });
  const kind = await page.waitFor(() => (document.querySelector('.practice-choice') ? 'recognise' : document.querySelector('.practice-show') ? 'recall' : null), { timeout: 10_000, message: 'the first card' });

  // Nothing to go back to on the first card: Previous is greyed out, an ordinary button keeping its room (Ane, 10 Dec).
  assert.deepEqual(await page.evaluate(() => { const b = document.querySelector('.practice-prev'); return b && { disabled: b.disabled, main: b.classList.contains('btn-primary') }; }), { disabled: true, main: false }, 'Previous greyed out on the first card');
  // Greyed out, it keeps a faint outline that shows its place (Ane, 10 Dec).
  assert.equal(await page.evaluate(() => /inset/.test(getComputedStyle(document.querySelector('.practice-prev')).boxShadow)), true, 'a greyed-out button keeps a faint outline');

  if (kind === 'recognise') {
    assert.equal(await page.evaluate(() => document.querySelector('.reason-line').textContent), 'Pick a definition first', 'the reason line says why Next waits');
    assert.equal((await page.evaluate(looks, '.practice-next')).dimmed, true, 'Next is greyed out until a pick');
    // Greyed out, Previous and Next keep a faint outline that shows their places (Ane, 10 Dec), and the reason line is
    // drawn over the band's fade, not dimmed by it.
    assert.deepEqual(await page.evaluate(() => ['.practice-prev', '.practice-next'].map((s) => /inset/.test(getComputedStyle(document.querySelector(s)).boxShadow))), [true, true], 'greyed-out buttons keep a faint outline');
    assert.equal(await page.evaluate(() => {
      const line = document.querySelector('.reason-line');
      const r = line.getBoundingClientRect();
      return line.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    }), true, 'nothing lies over the reason line');
    const before = await page.evaluate(() => window.__e2e.rect(document.querySelector('.practice-next')));
    await tap(page, '.practice-choice');
    await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the right definition shown' });
    const after = await page.evaluate(() => window.__e2e.rect(document.querySelector('.practice-next')));
    assert.ok(Math.abs(before.y - after.y) <= 1 && Math.abs(before.x - after.x) <= 1, 'Next stays put when its reason goes');
    assert.equal(await page.evaluate(() => document.querySelector('.reason-line').textContent), '', 'no reason once Next can be pressed');
    assert.deepEqual(await page.evaluate(mainButtons, '.practice-content'), ['Next Enter'], 'one main button on the card');
  }

  // Answer the rest with taps; the answers are two equal ordinary buttons, never main ones.
  for (let i = 0; i < 12; i++) {
    const state = await page.waitFor(
      () => (document.querySelector('.practice-end') ? 'end' : document.querySelector('.practice-next:not(:disabled)') ? 'next' : document.querySelector('.practice-choice:not(:disabled)') ? 'pick' : document.querySelector('.practice-show') ? 'show' : document.querySelector('.practice-knew') ? 'answer' : null),
      { timeout: 10_000, message: 'a card or the end' },
    );
    if (state === 'end') break;
    if (state === 'pick') await tap(page, '.practice-choice');
    else if (state === 'next') await tap(page, '.practice-next');
    else if (state === 'show') {
      // Before the answer shows, its button is the band's one main button and nothing grades yet (GP4).
      assert.deepEqual(await page.evaluate(mainButtons, '.practice-content'), [await page.evaluate(() => document.querySelector('.practice-show').textContent)], 'Show is the one main button');
      assert.equal(await page.evaluate(() => document.querySelector('.practice-knew, .practice-missed')), null, 'no grading before the answer shows');
      await tap(page, '.practice-show');
    } else {
      const answers = await page.evaluate(() => ['.practice-missed', '.practice-knew'].map((s) => document.querySelector(s)).map((b) => ({ main: b.classList.contains('btn-primary'), width: Math.round(b.getBoundingClientRect().width) })));
      assert.deepEqual(answers.map((a) => a.main), [false, false], 'Did not know and Knew it are ordinary buttons');
      assert.ok(Math.abs(answers[0].width - answers[1].width) <= 1, 'Did not know and Knew it are as wide as each other');
      const lines = await page.evaluate(() => ['.practice-missed', '.practice-knew'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().height)));
      assert.equal(lines[0], lines[1], 'Did not know and Knew it are on one line each');
      await tap(page, '.practice-knew');
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  await page.waitFor(() => document.querySelector('.practice-end'), { message: "the session's end" });

  // The end: Close is the main button, Previous an ordinary one at the band's start; Close took the focus after a tap, with no ring.
  assert.deepEqual(await page.evaluate(mainButtons, '.practice-content'), ['Close'], 'Close is the one main button at the end');
  assert.equal((await page.evaluate(looks, '.practice-prev')).primary, false, 'Previous is not a main button at the end');
  assert.equal(await page.evaluate(() => document.querySelector('.undo-button, .message-line')), null, 'no Undo or message line after the answers');
  const ring = () => {
    const el = document.activeElement;
    const s = getComputedStyle(el);
    return { name: el?.textContent.trim(), shown: s.outlineStyle !== 'none' && s.outlineColor !== 'rgba(0, 0, 0, 0)' };
  };
  await page.waitFor(() => document.activeElement?.textContent.trim() === 'Close', { message: 'Close focused' });
  assert.equal((await page.evaluate(ring)).shown, false, 'no focus ring on Close after a tap');
  await page.key('Tab', { shift: true });
  await page.key('Tab');
  const keyed = await page.evaluate(ring);
  assert.deepEqual(keyed, { name: 'Close', shown: true }, 'the ring shows after a key press');
}

export async function phoneChosenOptionsAreAnOutlineWithNoTick(ctx) {
  // Word panel focus group (9 Dec): every pick-one row's chosen cell is an outline, as the level row's; no raised white
  // cell (Ane, 6 Dec: "too iPhone gimmicky"), and no tick beside the outline (Ane, 10 Dec: "a bit redundant").
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Text');
  await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'the Text sheet open' });
  const marks = await page.evaluate(() =>
    ['.theme-thumbs', '.spacing-choice'].map((row) => {
      const chosen = document.querySelector(`#text-sheet ${row} > label:has(> input:checked)`);
      const other = document.querySelector(`#text-sheet ${row} > label:has(> input:not(:checked))`);
      const outlined = (el) => /inset/.test(getComputedStyle(el).boxShadow) && /^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(el).backgroundColor);
      return {
        row,
        tick: getComputedStyle(chosen, '::before').content.includes('✓'),
        otherTick: getComputedStyle(other, '::before').content.includes('✓'),
        outlined: outlined(chosen),
        otherOutlined: /inset/.test(getComputedStyle(other).boxShadow),
      };
    }),
  );
  for (const m of marks) assert.deepEqual(m, { row: m.row, tick: false, otherTick: false, outlined: true, otherOutlined: false }, `the chosen cell of ${m.row} is an outline, with no tick`);
  await page.key('Escape');
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content'), { message: 'practice open' });
  const ticks = await page.evaluate(() => {
    const chosen = document.querySelector('.practice-content .joined-row > [aria-pressed="true"]');
    if (!chosen) return null;
    const own = getComputedStyle(chosen, '::before').content.includes('✓');
    const label = chosen.querySelector('.cell-label');
    return { own, label: label ? getComputedStyle(label, '::before').content.includes('✓') : false };
  });
  // With nothing saved, Practice says so and offers no choices; with choices, the chosen one carries no tick.
  if (ticks !== null) assert.deepEqual(ticks, { own: false, label: false }, 'a chosen cell carries no tick');
}

export async function strongerMarksAreOnForJapaneseUntilTheReaderChooses(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.marks ?? null), null, 'Spanish: the usual marks');
  const japanese = await ctx.newPage();
  await japanese.goto(ctx.appUrl);
  // No word list download in the test: the marks follow the language either way.
  await japanese.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await japanese.openBook(ctx.books.japanese);
  await japanese.waitFor(() => document.documentElement.dataset.marks === 'strong', { message: 'Japanese: stronger marks' });
  assert.equal(await japanese.evaluate(() => localStorage.getItem('hilight-marks-choice')), null, 'the default is not written down as a choice');
}
