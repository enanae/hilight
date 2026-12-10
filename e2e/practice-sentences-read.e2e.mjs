/**
 * A practice card's example sentence comes from the pages the reader has read, never from further on (Ane, 10 Dec:
 * casi was shown in a sentence from two chapters ahead, "Nick Casi Decapitado"). The well-used reader is in chapter 9
 * of the full-size book, chapters 1 to 8 read; each card of a session of their due words is looked up in the book's
 * text, and its sentence must be in chapter 9 or before it.
 */
import assert from 'node:assert/strict';
import { makeFullBook, READER_PLACE } from './fixtures/full-book.mjs';
import { openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';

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
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  await page.clickButton('All due', { within: '.practice' });
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots-area .practice-now'), { message: 'a practice session' });
  const seen = [];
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
}
