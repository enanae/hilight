import { sectionNoun } from '../../reader/reader';
import { exitReview, reader } from '../actions';
import { analyserStates, language, languageName, savedCount } from '../state';

/** Word counts of the shown section, the number of saved words, the key hints or the review bar, and the position in the book. */
export function BottomBar() {
  const { unknown, learning, known } = reader.counts.value;
  const reviewing = reader.review.active.value;
  const book = reader.book.value;
  const noun = sectionNoun(book);

  return (
    <div id="bottom-bar" class={reviewing ? 'bottom-bar visible review-active' : 'bottom-bar visible'}>
      <div class="bottom-bar-stats">
        <span class="stat stat-unknown" title={`Unknown words in this ${noun}`}>
          ? {unknown}
        </span>
        <span class="stat stat-learning" title={`Words you are learning in this ${noun}`}>
          ~ {learning}
        </span>
        <span class="stat stat-known" title={`Known words in this ${noun}`}>
          ✓ {known}
        </span>
        <span class="stat stat-saved" title="Words saved for this language">
          {savedCount.value} saved
        </span>
        <AnalyserProgress />
      </div>
      {reviewing ? (
        <div class="bottom-bar-review">
          <span class="review-bar-label">REVIEW</span>
          <span class="review-bar-keys">
            <kbd>←</kbd>
            <kbd>→</kbd>
            <kbd>↑</kbd>
            <kbd>↓</kbd> navigate
          </span>
          <span class="review-bar-keys">
            <kbd>1</kbd>
            <kbd>2</kbd>
            <kbd>3</kbd> grade
          </span>
          <span class="review-bar-keys">
            <kbd>Space</kbd> next
          </span>
          <button type="button" class="review-exit-btn" title="Exit review mode" onClick={exitReview}>
            ✕ Exit
          </button>
        </div>
      ) : (
        <div class="bottom-bar-hints">
          <kbd>Tab</kbd> review · <kbd>k</kbd> mark known · <kbd>r</kbd> reference · <kbd>?</kbd> help
        </div>
      )}
      {book && <Position sectionCount={book.sectionCount} noun={noun} />}
    </div>
  );
}

/** While the current language's word analyser downloads: how far it has got. Also shown in the focus bar. */
export function AnalyserProgress() {
  const state = analyserStates.value[language.value];
  if (state?.kind !== 'loading') return null;
  const name = languageName(language.value);
  return (
    <span class="stat stat-analyser" title={`Downloading the ${name} word data`}>
      {name} word data {Math.round(state.progress * 100)}%
    </span>
  );
}

/** "50 / 99 · 51%": the shown section's number, the section count, and how far through the book. */
function Position({ sectionCount, noun }: { sectionCount: number; noun: string }) {
  const number = reader.sectionIndex.value + 1;
  const percent = Math.round(reader.progress.value * 100);
  return (
    <span class="bottom-bar-position" title={`${noun} ${number} of ${sectionCount}, ${percent}% through the book`}>
      {number} / {sectionCount} · {percent}%
    </span>
  );
}
