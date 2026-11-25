import { sectionNoun } from '../../reader/reader';
import { reader } from '../actions';
import { analyserStates, language, languageName, savedCount } from '../state';
import { ReviewBar } from './ReviewBar';

/** Word counts of the shown section, the number of saved words, the key hints or the review bar, and the position in the book. */
export function BottomBar() {
  const { unknown, learning, known } = reader.counts.value;
  const reviewing = reader.review.active.value;
  const book = reader.book.value;
  const noun = sectionNoun(book);

  return (
    <div id="bottom-bar" class={reviewing ? 'bottom-bar visible review-active' : 'bottom-bar visible'}>
      <div class="bottom-bar-stats">
        <span class="stat stat-unknown" title={`Unknown words in this ${noun}, every occurrence counted`}>
          ? {unknown}
        </span>
        <span class="stat stat-learning" title={`Words you are learning in this ${noun}, every occurrence counted`}>
          ~ {learning}
        </span>
        <span class="stat stat-known" title={`Known words in this ${noun}, every occurrence counted`}>
          ✓ {known}
        </span>
        <span class="stat stat-saved" title="Words saved for this language">
          {savedCount.value} saved
        </span>
        <AnalyserProgress />
      </div>
      {reviewing ? (
        <ReviewBar />
      ) : (
        <div class="bottom-bar-hints">
          <kbd>Tab</kbd> review · <kbd>k</kbd> mark known · <kbd>r</kbd> reference · <kbd>?</kbd> help
        </div>
      )}
      {book && <Position sectionCount={book.sectionCount} />}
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

/**
 * "第二章 消えたガラス · 51%": the contents entry on screen, cut short to fit,
 * and how far through the book. The file number is only in the tooltip: front
 * matter can make chapter 1 the book's 22nd file.
 */
function Position({ sectionCount }: { sectionCount: number }) {
  const number = reader.sectionIndex.value + 1;
  const percent = Math.round(reader.progress.value * 100);
  const label = reader.partLabel.value;
  return (
    <span class="bottom-bar-position" title={`${label ? `${label}. ` : ''}Section ${number} of ${sectionCount}, ${percent}% through the book`}>
      {label && (
        <>
          <span class="position-label">{label}</span>
          <span class="position-separator"> · </span>
        </>
      )}
      <span class="position-percent">{percent}%</span>
    </span>
  );
}
