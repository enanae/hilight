/**
 * An Arabic word written with vowel marks and the same word without them are one word (Ane, 9 Dec 2026): كِتَابٌ and
 * كتاب share one key, one level and one count, while the page still prints each as the book wrote it.
 */
import assert from 'node:assert/strict';

/** A tap changes a word's level here, as in the settings tests started with before 7 Dec 2026: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

/** The printed text and key of every word span that prints one of these spellings. */
const spans = (page, printed) =>
  page.evaluate((texts) => window.__e2e.words().filter((s) => texts.includes(s.textContent)).map((s) => ({ text: s.textContent, word: s.dataset.word, level: s.dataset.level })), printed);

export async function aVowelledWordAndItsBareSpellingAreOneWord(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabicVowelled);

  const before = await spans(page, ['كِتَابٌ', 'كتاب']);
  assert.deepEqual(
    before.map((s) => s.text),
    ['كِتَابٌ', 'كتاب'],
    'the page prints each spelling as the book wrote it',
  );
  assert.ok(
    before.every((s) => s.word === 'كتاب'),
    `both spellings are the word كتاب: ${JSON.stringify(before)}`,
  );
  const unknownBefore = (await page.counts()).unknown;

  // Marking the vowelled spelling marks the bare one too.
  const vowelled = await page.wordRect('كِتَابٌ', 0, { scroll: true });
  await page.click(vowelled.x, vowelled.y);
  await page.waitFor(() => window.__e2e.levelsOf('كتاب').every((level) => level === '1'), { message: 'both spellings of كتاب at Learning' });
  const counts = await page.counts();
  assert.equal(counts.learning, 1, `one word learning, not two: ${JSON.stringify(counts)}`);
  assert.equal(counts.unknown, unknownBefore - 1, 'one word left the unknown count');

  // The same after reopening: one saved word.
  await page.reload();
  await page.waitFor(() => window.__e2e.words().length > 0, { message: 'the book again' });
  await page.waitFor(() => window.__e2e.levelsOf('كتاب').length === 2 && window.__e2e.levelsOf('كتاب').every((level) => level === '1'), {
    message: 'both spellings still at Learning',
  });

  // And the other way: marking the bare spelling of الولد marks the vowelled الوَلَدُ.
  const bare = await page.wordRect('الولد', 0, { scroll: true });
  await page.click(bare.x, bare.y);
  await page.waitFor(() => window.__e2e.levelsOf('الولد').length === 2 && window.__e2e.levelsOf('الولد').every((level) => level === '1'), {
    message: 'both spellings of الولد at Learning',
  });
  assert.deepEqual(
    (await spans(page, ['الوَلَدُ'])).map((s) => s.word),
    ['الولد'],
  );
}
