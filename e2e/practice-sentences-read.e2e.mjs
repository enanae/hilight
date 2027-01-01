/**
 * A practice card's example sentence comes from the pages the reader has read, never from further on (Ane, 10 Dec:
 * casi was shown in a sentence from two chapters ahead, "Nick Casi Decapitado"). The well-used reader is in chapter 9
 * of the full-size book, chapters 1 to 8 read; each card of a session of their due words is looked up in the book's
 * text, and its sentence must be in chapter 9 or before it. A card with none says why, and shows one from further on
 * only when asked.
 */
import assert from 'node:assert/strict';
import { makeFullBook, READER_PLACE } from './fixtures/full-book.mjs';
import { LAPTOP, openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

export const timeouts = { practiceSentencesComeFromThePagesRead: 240_000 };

const CARDS = 16;

/** The chapter a card's sentence is from (its longest piece between cuts), or -1 when it is in none. */
function chapterOf(chapters, sentence) {
  const piece = sentence.split('…').map((s) => s.trim()).sort((a, b) => b.length - a.length)[0] ?? '';
  return chapters.findIndex((chapter) => chapter.includes(piece));
}

export async function practiceSentencesComeFromThePagesRead(ctx) {
  const chapters = makeFullBook().chapters.map((c) => c.text.join('\n'));
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Practice', '.practice-content[open]');
  await chooseDueOrNew(page);
  await page.clickButton('All', { within: '.practice' });
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots-area .practice-dot.now'), { message: 'a practice session' });
  const seen = [];
  const whys = [];
  let laterShown = null;
  const sorted = await page.evaluate(() => localStorage.getItem('hilight-sorted'));
  for (let n = 0; n < CARDS; n++) {
    const kind = await page.waitFor(
      () => {
        if (document.querySelector('.practice-end')) return 'end';
        if (document.querySelector('.practice-card .hl-placeholder, .practice-choice-waiting')) return null;
        if (document.querySelector('.practice-choice:not(:disabled)')) return 'choice';
        return document.querySelector('.practice-show:not(:disabled)') ? 'recall' : null;
      },
      { timeout: 30_000, message: 'a card or the end' },
    );
    if (kind === 'end') break;
    await settle(page, 600);
    const sentence = await page.evaluate(() => document.querySelector('.practice-card .practice-sentence')?.textContent.trim() ?? null);
    if (sentence) seen.push({ sentence, chapter: chapterOf(chapters, sentence) });
    // With none from the chapters read, the card says why, and can show one from further on when asked (Ane, 10 Dec).
    const why = await page.evaluate(() => document.querySelector('.practice-card .practice-no-sentence')?.textContent.trim() ?? null);
    if (!sentence && why && !laterShown) {
      whys.push(why);
      if (await page.evaluate(() => document.querySelector('.practice-later-sentence') !== null)) {
        await shot(page, 'why-no-sentence');
        await page.evaluate(() => document.querySelector('.practice-later-sentence').click());
        const later = await page.waitFor(() => document.querySelector('.practice-card .practice-sentence')?.textContent.trim() ?? null, { message: 'the later sentence' });
        laterShown = { later, chapter: chapterOf(chapters, later), still: await page.evaluate(() => document.querySelector('.practice-end, .practice-knew') === null) };
        await shot(page, 'later-sentence');
      }
    } else if (!sentence && why) whys.push(why);
    if (kind === 'choice') {
      await page.key('1');
      await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the pick shown' });
      await page.key('Enter');
    } else {
      await page.key(' ');
      await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
      await page.key('2');
    }
    await settle(page, 200);
  }
  assert.ok(seen.length > 0, 'some cards had a sentence');
  const ahead = seen.filter((s) => s.chapter > READER_PLACE.chapter);
  assert.deepEqual(ahead, [], `every sentence is from chapter ${READER_PLACE.chapter + 1} or before it`);
  assert.ok(whys.length > 0, 'a card with no sentence from the chapters read says why');
  const allowed = [
    /^You marked this word in Sort\. It is not in the chapters you have read yet\.Show a sentence from later in the book$/,
    /^This word is not in the chapters you have read yet\.Show a sentence from later in the book$/,
    /^This book has no sentence with this word\.$/,
  ];
  for (const why of whys) assert.ok(allowed.some((a) => a.test(why)), `a known reason: ${why}`);
  // Sort is named only for words marked there.
  if (!sorted) assert.ok(whys.every((w) => !w.includes('Sort')), `no word was marked in Sort: ${whys}`);
  assert.ok(laterShown, 'a sentence from later in the book was offered and shown');
  assert.ok(laterShown.still, 'showing it answers nothing: the card stays as it was');
  assert.ok(laterShown.chapter > READER_PLACE.chapter, `the sentence shown on asking is from further on: ${JSON.stringify(laterShown)}`);
}

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

/**
 * A word that is only in a heading or a short line is shown in that line (Ane, 27 Dec: المستوى, "Level", is only in the
 * line "المستوى 1" under each story's title, and its card said that the book had no sentence with it).
 */
export async function aWordFromAShortLineIsShownInThatLine(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(`${process.cwd()}/public/starters/ar.epub`);
  await page.waitFor(() => window.__e2e.levelsOf('المستوى').length > 0, { timeout: 30_000, message: 'the line under a story title' });
  await page.markWord('المستوى', 'Learning');
  await page.key('Escape');
  await openPlace(page, 'Practice', '.practice-content:is([open], .practice-column)');
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  const card = await page.waitFor(
    () => {
      const said = document.querySelector('.practice-sentence, .practice-no-sentence');
      return said && { text: said.textContent.trim(), marked: said.querySelector('.practice-mark')?.textContent ?? null, direction: getComputedStyle(said).direction };
    },
    { timeout: 30_000, message: 'the line on the card' },
  );
  await shot(page, 'word-from-a-short-line');
  assert.deepEqual(card, { text: 'المستوى 1', marked: 'المستوى', direction: 'rtl' });
}
