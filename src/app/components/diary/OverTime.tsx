/**
 * Under This book, how the reader's look-ups change over time: a book compared with itself, as two books are seldom
 * equally hard. A sentence says how often they look a word up now and when they began the book (it stood in Vocabulary
 * until 30 Dec 2026, where it pushed the first word down), and then how many words they looked up for every 100 they
 * read, chapter by chapter, once two chapters have enough read (chapterRates).
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { bookRates, chapterRates, rateSaid, type ChapterRate, type ReadCount } from '../../../diary/look-ups';
import type { Sitting } from '../../../diary/sittings';
import { bookText } from '../../../text/script';
import { formatCount } from '../../format';

/** In a long book, the first chapter and the latest ones stand here, and the rest wait behind a button. */
const SHOWN_AT_FIRST = 6;

export function OverTime({ sittings, language, book }: { sittings: readonly Sitting[]; language: string; book: string }): JSX.Element | null {
  const rates = bookRates(sittings, language, book);
  const line = rates && lookUpLine(rates.now, rates.began, rates.fromStart);
  const chapters = chapterRates(sittings, language, book).map(asShown);
  const compared = chapters.length >= 2;
  if (!line && !compared) return null;
  return (
    <section class="diary-over-time" aria-labelledby="diary-over-time-title">
      <h3 id="diary-over-time-title" class="diary-day-head">
        Over time
      </h3>
      {line && <p class="diary-look-ups">{line}</p>}
      {compared && <ChapterBars chapters={chapters} language={language} />}
    </section>
  );
}

function ChapterBars({ chapters, language }: { chapters: readonly ChapterRate[]; language: string }): JSX.Element {
  const [all, setAll] = useState(false);
  const first = chapters[0]!;
  const shown = all ? chapters : [first, ...chapters.slice(1).slice(1 - SHOWN_AT_FIRST)];
  const most = Math.max(...chapters.map(({ per100 }) => per100));
  return (
    <>
      <p class="diary-over-time-lede">How many words you looked up for every 100 you read, by chapter</p>
      <ul class="diary-chapters">
        {shown.map(({ chapter, per100 }, i) => (
          <li key={i} class="diary-chapter">
            <bdi class="diary-chapter-name" {...bookText(language)}>
              {chapter}
            </bdi>
            <span class="diary-chapter-bar" aria-hidden="true">
              <i style={{ width: `${most === 0 ? 0 : (per100 / most) * 100}%` }} />
            </span>
            <span class="diary-chapter-value">{countText(per100)}</span>
          </li>
        ))}
      </ul>
      {shown.length < chapters.length && (
        <button type="button" class="btn-secondary btn-small" onClick={() => setAll(true)}>
          Show all {chapters.length} chapters
        </button>
      )}
      <p class="diary-over-time-sum">
        In <Chapter of={first} language={language} /> you looked up {wordsText(first.per100)} out of every 100. In <Chapter of={chapters.at(-1)!} language={language} /> you looked up {countText(chapters.at(-1)!.per100).toLowerCase()}.
      </p>
    </>
  );
}

/**
 * "In this book you look up about 1 word in every 90 you read. When you began it, you looked up 1 word in every 25." A span with no
 * look-ups says how many words were read without any. "Earlier in this book" in place of "When you began it" when the
 * book was begun before its look-ups were counted (`fromStart` false). Null when either span's rate cannot be told
 * (rateSaid): half a comparison, or one against a number that does not count the same thing, would mislead.
 */
export function lookUpLine(now: ReadCount, began: ReadCount, fromStart: boolean): string | null {
  const nowSaid = rateSaid(now);
  const beganSaid = rateSaid(began);
  if (!nowSaid || !beganSaid) return null;
  const first =
    'every' in nowSaid
      ? `In this book you look up about 1 word in every ${formatCount(nowSaid.every)} you read.`
      : `Lately in this book you read ${formatCount(nowSaid.none)} words without looking any up.`;
  const then = fromStart ? 'When you began it' : 'Earlier in this book';
  const second =
    'every' in beganSaid ? `${then}, you looked up 1 word in every ${formatCount(beganSaid.every)}.` : `${then}, you read ${formatCount(beganSaid.none)} words without looking any up.`;
  return `${first} ${second}`;
}

/** "chapter V" for a chapter named by its number alone, else its name in quotation marks. */
function Chapter({ of: { chapter }, language }: { of: ChapterRate; language: string }): JSX.Element {
  const name = <bdi {...bookText(language)}>{chapter}</bdi>;
  return /^(?:\p{N}+|[IVXLC]+)\.?$/u.test(chapter) ? <>chapter {name}</> : <>“{name}”</>;
}

/** In whole numbers, the bar too: two chapters that both say 4 have bars of one length. */
const asShown = ({ chapter, per100 }: ChapterRate): ChapterRate => ({ chapter, per100: per100 < 1 ? per100 : Math.round(per100) });

const countText = (per100: number): string => (per100 > 0 && per100 < 1 ? 'Under 1' : String(per100));

function wordsText(per100: number): string {
  const count = countText(per100).toLowerCase();
  return count === '1' || count === 'under 1' ? `${count} word` : `${count} words`;
}
