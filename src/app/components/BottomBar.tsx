import { exitReview, reader } from '../actions';
import { savedCount } from '../state';

/** Word counts of the shown section, the number of saved words, and the key hints or the review bar. */
export function BottomBar() {
  const { unknown, learning, known } = reader.counts.value;
  const reviewing = reader.review.active.value;

  return (
    <div id="bottom-bar" class={reviewing ? 'bottom-bar visible review-active' : 'bottom-bar visible'}>
      <div class="bottom-bar-stats">
        <span class="stat stat-unknown" title="Unknown words in this chapter">
          ? {unknown}
        </span>
        <span class="stat stat-learning" title="Words you are learning in this chapter">
          ~ {learning}
        </span>
        <span class="stat stat-known" title="Known words in this chapter">
          ✓ {known}
        </span>
        <span class="stat stat-saved" title="Words saved for this language">
          {savedCount.value} saved
        </span>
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
    </div>
  );
}
