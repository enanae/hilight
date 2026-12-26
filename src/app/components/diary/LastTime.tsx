/**
 * Last time (story RD7): when a book is opened again after a long gap, a page
 * in the book look lies over the top of the text: when the reader was last
 * here and in which chapter, the last line they read, and the words of that
 * sitting, each answering as in the book. Read on puts it away; it does not
 * come back for this opening. It quotes the reader's own last line and never
 * writes a summary of the story.
 */
import { bookText } from '../../../text/script';
import type { JSX } from 'preact';
import { dayName } from '../../../days';
import { LISTED_WORDS, placeOf } from '../../../diary/sittings';
import { vocabulary } from '../../../vocab/vocabulary';
import { lastTime, openDiary } from '../../diary';
import { vocabularyVersion } from '../../state';
import { PanelWord } from '../vocab/PanelWord';
import { PanelTapHint } from '../vocab/PanelTapHint';

export function LastTime(): JSX.Element | null {
  const sitting = lastTime.value;
  void vocabularyVersion.value;
  if (!sitting) return null;
  const place = sitting.endChapter ?? placeOf(sitting);
  const words = sitting.words.slice(0, LISTED_WORDS);
  return (
    <section class="last-time" aria-labelledby="last-time-title">
      <p id="last-time-title" class="diary-kicker">
        Where you were
      </p>
      <p>
        You last read this book on {dayName(sitting.end)}
        {place ? `, in ${place}` : ''}.
      </p>
      {sitting.lastLine && (
        <blockquote class="diary-line book-lang" {...bookText(sitting.language)}>
          {sitting.lastLine}
        </blockquote>
      )}
      {words.length > 0 && (
        <>
          <h3 class="diary-label">Words from that session</h3>
          <PanelTapHint />
          <p class="diary-words book-lang" lang={sitting.language}>
            {words.map((w) => (
              <PanelWord key={w.word} word={w.word} level={vocabulary.level(sitting.language, w.word)} lang={sitting.language} opens>
                {w.word}
              </PanelWord>
            ))}
          </p>
        </>
      )}
      <div class="last-time-buttons">
        <button type="button" class="btn btn-primary" onClick={() => (lastTime.value = null)}>
          Read on
        </button>
        <button type="button" class="btn btn-secondary" onClick={() => openDiary(sitting.id)}>
          Open in Reading log
        </button>
      </div>
      <p class="diary-ornament" aria-hidden="true">
        ❦
      </p>
    </section>
  );
}
