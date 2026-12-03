/**
 * The warm-up offered at a chapter's end (story P5), below its last line, as
 * part of the page (nothing pops up over the text): "End of chapter II",
 * "Warm up for chapter
 * III?", how much of it the reader knows, the 6, 12 or 20 choice, and two
 * buttons of the same height, "Warm up with 6 words" and "Not now", which goes
 * straight to the next chapter. Shown only when the next chapter has at least
 * MIN_ITEMS saved words or phrases to practise.
 *
 * It lives inside the book's shadow root (reader.ts places its row), so its
 * look is in book-theme.css.
 */
import { Icon } from './components/Icon';
import type { JSX } from 'preact';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { SESSION_SIZES, practicePhrases, sessionSize } from '../practice/settings';
import type { ChapterEnd } from '../reader/reader';
import { ReadinessBar } from './components/practice/ReadinessBar';
import { reader } from './actions';
import { language, levels, modal, vocabularyVersion } from './state';
import { labelOf, nextChapter, readinessOf, scopeOf, warmUpItems, warmUpRequest, type PagesAhead } from './warm-up';

/** Fewer items than this to practise in the next chapter: no offer. */
export const MIN_ITEMS = 3;

export function createChapterOffer(doc: Document): ChapterEnd {
  const row = doc.createElement('div');
  row.className = 'hl-warmup-row';
  return {
    row,
    show(sectionIndex) {
      render(sectionIndex === null ? null : <ChapterOffer key={sectionIndex} sectionIndex={sectionIndex} />, row);
    },
  };
}

function ChapterOffer({ sectionIndex }: { sectionIndex: number }): JSX.Element | null {
  const lang = language.value;
  const config = levels.value;
  vocabularyVersion.value;
  // Read again when a dialog closes: a warm-up's answers change what the reader knows there (FS7).
  modal.value;
  const [ahead, setAhead] = useState<PagesAhead | null>(null);
  useEffect(() => {
    const book = reader.book.peek();
    if (!book) return;
    let live = true;
    void nextChapter(book, lang, sectionIndex).then((found) => live && setAhead(found));
    return () => {
      live = false;
    };
  }, [sectionIndex, lang]);
  if (!ahead) return null;
  const items = warmUpItems(ahead, config, practicePhrases.value !== 'off', Date.now());
  if (items.length < MIN_ITEMS) return null;
  const size = sessionSize.value;
  const name = ahead.label ?? 'the next chapter';
  const here = labelOf(ahead.book, sectionIndex);
  return (
    <section class="hl-warmup" aria-label={`Warm up for ${name}`}>
      {here && <p class="hl-warmup-place">End of {here}</p>}
      <p class="hl-warmup-title">Warm up for {name}?</p>
      <ReadinessBar readiness={readinessOf(ahead, config, Date.now())} label={`Words you know ${scopeOf(ahead)}`} />
      <p class="hl-warmup-label" id={`hl-warmup-sizes-${sectionIndex}`}>
        How many words?
      </p>
      <div class="joined-row hl-warmup-sizes" role="group" aria-labelledby={`hl-warmup-sizes-${sectionIndex}`}>
        {SESSION_SIZES.map((n) => (
          <button key={n} type="button" aria-pressed={size === n} onClick={() => (sessionSize.value = n)}>
            {n}
          </button>
        ))}
      </div>
      <div class="hl-warmup-actions">
        <button
          type="button"
          class="hl-warmup-go"
          onClick={() => {
            warmUpRequest.value = { ahead, size };
            modal.value = 'practice';
          }}
        >
          Warm up with {size} words
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
        <button type="button" class="hl-warmup-skip" onClick={() => void reader.nextSection()}>
          Not now
        </button>
      </div>
    </section>
  );
}
