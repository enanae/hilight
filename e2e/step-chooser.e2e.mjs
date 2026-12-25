/**
 * Where a level starts in practice (R21 C, the pick): the steps are circles in joined cells, and a small card with one
 * of the reader's own words shows what the chosen step asks. Three words of the Spanish book saved, on a phone, in
 * Settings > Practice.
 *
 * E2E_SHOTS=<dir> also writes screenshots there.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';
import { settle } from './lib/full-reader.mjs';

export const knownDefects = {};

const sample = (page) =>
  page.evaluate(() => {
    const card = document.querySelector('.step-sample');
    if (!card) return null;
    return {
      step: card.dataset.step,
      gap: card.querySelector('.practice-blank') !== null,
      word: card.querySelector('.level-mark')?.textContent ?? null,
      choices: [...card.querySelectorAll('.practice-choice')].map((c) => c.textContent),
      right: card.querySelectorAll('.practice-choice.right').length,
      button: card.querySelector('.btn-primary')?.textContent ?? null,
      hidden: card.getAttribute('aria-hidden'),
    };
  });

export async function phoneStepChooserShowsWhatEachStepAsks(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['hablaba', 'casa', 'vivía']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to Learning` }, word);
  }
  await openSettingsAt(page, 'practice');
  await page.waitFor(() => document.querySelector('.level-practice > .joined-row'), { message: 'the starting steps' });
  await page.evaluate(() => document.querySelector('.level-practice').scrollIntoView({ block: 'start' }));
  await page.waitFor(() => document.querySelector('.step-sample'), { timeout: 10_000, message: 'a small card with one of my words' });
  await settle(page);
  const cell = (name) =>
    page.evaluate((n) => {
      const button = [...document.querySelectorAll('.level-practice')[0].querySelectorAll('button')].find((b) => b.textContent === n);
      const r = button.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    }, name);

  for (const [name, step] of [['Choose', '2'], ['Recognise', '0'], ['Produce', '3'], ['Remember', '1']]) {
    const at = await cell(name);
    await page.click(at.x, at.y);
    await page.waitFor((s) => document.querySelector('.step-sample')?.dataset.step === s, { message: `the card for ${name}` }, step);
    await settle(page, 200);
    const seen = await sample(page);
    if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/step-chooser-${name}.png`);
    assert.equal(seen.hidden, 'true', 'a picture: the cell carries the name for a screen reader');
    assert.deepEqual(await cell(name), at, `${name}: the pressed cell stays under the finger`);
    const sentence = await page.evaluate(() => document.querySelector('.level-practice .book-switch-label').textContent);
    assert.ok(sentence.endsWith(`start at ${name}`), `the sentence ends with the chosen step: ${sentence}`);
    if (name === 'Choose') {
      assert.ok(seen.gap, 'Choose: a gap');
      assert.equal(seen.choices.length, 3, `Choose: three words (${seen.choices})`);
      assert.equal(seen.right, 1, 'Choose: the right word filled');
    } else if (name === 'Recognise') {
      assert.ok(seen.word, 'Recognise: the word, in its level');
      // Up to three meanings: two of the three words have one in the test's dictionary.
      assert.ok(seen.choices.length >= 2, `Recognise: meanings to pick from (${seen.choices})`);
      assert.equal(seen.right, 1, 'Recognise: the right meaning filled');
    } else if (name === 'Produce') {
      assert.ok(seen.gap, 'Produce: a gap');
      assert.equal(seen.choices.length, 0, 'Produce: nothing to pick');
      assert.equal(seen.button, 'Show the word', 'Produce: its card\'s button');
    } else {
      assert.ok(seen.word, 'Remember: the word');
      assert.equal(seen.choices.length, 0, 'Remember: nothing to pick');
      assert.equal(seen.button, 'Show the definition', 'Remember: its card\'s button');
    }
  }
  // Left out: no card.
  const out = await cell('Left out');
  await page.click(out.x, out.y);
  await page.waitFor(() => document.querySelector('.step-sample') === null, { message: 'no card for Left out' });
  await page.close();
}
