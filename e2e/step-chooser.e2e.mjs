/**
 * Where a level starts in practice (Ane, 28 Dec 2026): the steps are a written list, and a small card with one of the
 * reader's own words shows what the chosen step asks. Three words of the Spanish book saved, on a phone, in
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

  for (const [name, step] of [['Picking the word', '2'], ['Picking the definition', '0'], ['Remembering the word', '3'], ['Remembering the definition', '1']]) {
    const at = await cell(name);
    await page.click(at.x, at.y);
    await page.waitFor((s) => document.querySelector('.step-sample')?.dataset.step === s, { message: `the card for ${name}` }, step);
    await settle(page, 200);
    const seen = await sample(page);
    if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/step-chooser-${name}.png`);
    assert.equal(seen.hidden, 'true', 'a picture: the cell carries the name for a screen reader');
    assert.deepEqual(await cell(name), at, `${name}: the pressed cell stays under the finger`);
    const chosen = await page.evaluate(() => document.querySelector('.level-practice [aria-pressed="true"]').textContent);
    assert.equal(chosen, name);
    if (name === 'Picking the word') {
      assert.ok(seen.gap, 'Picking the word: a gap');
      assert.equal(seen.choices.length, 3, `Picking the word: three words (${seen.choices})`);
      assert.equal(seen.right, 1, 'Picking the word: the right word filled');
    } else if (name === 'Picking the definition') {
      assert.ok(seen.word, 'Picking the definition: the word, in its level');
      // Up to three meanings: two of the three words have one in the test's dictionary.
      assert.ok(seen.choices.length >= 2, `Picking the definition: meanings to pick from (${seen.choices})`);
      assert.equal(seen.right, 1, 'Picking the definition: the right meaning filled');
    } else if (name === 'Remembering the word') {
      assert.ok(seen.gap, 'Remembering the word: a gap');
      assert.equal(seen.choices.length, 0, 'Remembering the word: nothing to pick');
      assert.equal(seen.button, 'Show the word', 'Remembering the word: its card\'s button');
    } else {
      assert.ok(seen.word, 'Remembering the definition: the word');
      assert.equal(seen.choices.length, 0, 'Remembering the definition: nothing to pick');
      assert.equal(seen.button, 'Show the definition', 'Remembering the definition: its card\'s button');
    }
  }
  // Not in Practice: no card.
  const out = await cell('Not in Practice');
  await page.click(out.x, out.y);
  await page.waitFor(() => document.querySelector('.step-sample') === null, { message: 'no card for Not in Practice' });
  await page.close();
}
