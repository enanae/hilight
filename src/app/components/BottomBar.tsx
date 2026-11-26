import { useEffect, useRef, useState } from 'preact/hooks';
import { sectionNoun } from '../../reader/reader';
import { reader } from '../actions';
import { analyserStates, focusMode, language, languageName, savedCount } from '../state';
import { formatCount } from '../format';
import { ReviewBar, ReviewExit } from './ReviewBar';

/** Word counts of the shown section, the number of saved words, the key hints or the review bar, and the position in the book. */
export function BottomBar() {
  const { unknown, learning, known } = reader.counts.value;
  const reviewing = reader.review.active.value;
  const book = reader.book.value;
  const noun = sectionNoun(book);

  return (
    // A right-to-left book's bar is mirrored: the counts at the right, the position at the left.
    <div id="bottom-bar" class={reviewing ? 'bottom-bar visible review-active' : 'bottom-bar visible'} dir={book !== null && reader.rtl.value ? 'rtl' : undefined}>
      {/* Each count wears its words' mark: a line, a tint, nothing; its name follows where there is room (style.css), and is always there for screen readers. */}
      <div class="bottom-bar-stats">
        <span class="stat stat-unknown" title={`Unknown words in this ${noun} (counting every time a word appears)`}>
          <span class="word-mark-unknown">{formatCount(unknown)}</span>
          <span class="stat-name"> unknown</span>
        </span>
        <span class="stat stat-learning" title={`Learning words in this ${noun} (counting every time a word appears)`}>
          <span class="word-mark-learning">{formatCount(learning)}</span>
          <span class="stat-name"> learning</span>
        </span>
        <span class="stat stat-known" title={`Known words in this ${noun} (counting every time a word appears)`}>
          {formatCount(known)}
          <span class="stat-name"> known</span>
        </span>
        <span class="stat stat-saved" title={`Total learning and known words saved in ${languageName(language.value)}`}>
          {formatCount(savedCount.value)} saved
        </span>
        <AnalyserProgress inBottomBar />
      </div>
      {reviewing ? (
        <ReviewBar />
      ) : (
        <div class="bottom-bar-hints" dir="ltr">
          <kbd>Tab</kbd> review · <kbd>K</kbd> mark known · <kbd>R</kbd> reference · <kbd>?</kbd> help
        </div>
      )}
      {book && <Position sectionCount={book.sectionCount} />}
      {reviewing && <ReviewExit />}
    </div>
  );
}

/**
 * While the current language's word analyser downloads: how far it has got.
 * Also shown in the focus bar; of the two, the one in the bar on screen tells
 * a screen reader when the download starts and when it is done.
 */
export function AnalyserProgress({ inBottomBar = false }: { inBottomBar?: boolean }) {
  const state = analyserStates.value[language.value];
  const name = languageName(language.value);
  return (
    <>
      {state?.kind === 'loading' && (
        <span class="stat stat-analyser" title={`Downloading ${name} word data…`}>
          {name} word data {Math.round(state.progress * 100)}%
        </span>
      )}
      {inBottomBar !== focusMode.value && <AnalyserAnnouncer />}
    </>
  );
}

/** "Downloading the Japanese word data", then "Japanese word data ready"; not every percent. A failure is said by a notice. */
function AnalyserAnnouncer() {
  const lang = language.value;
  const kind = analyserStates.value[lang]?.kind ?? 'off';
  const [message, setMessage] = useState('');
  const previous = useRef(kind);
  useEffect(() => {
    const was = previous.current;
    previous.current = kind;
    if (kind === 'loading' && was !== 'loading') setMessage(`Downloading ${languageName(lang)} word data`);
    else if (kind === 'on' && was === 'loading') setMessage(`${languageName(lang)} word data is ready`);
  }, [kind, lang]);
  return (
    <span class="visually-hidden" aria-live="polite">
      {message}
    </span>
  );
}

/**
 * "第二章 消えたガラス · 51%": the contents entry on screen, cut short to fit,
 * and how far through the book's text. The file number is only in the
 * tooltip: front matter can make chapter 1 the book's 22nd file. While a book
 * opened for the first time is being measured there is no percentage: a
 * count of files would read 84% in chapter 1 and then drop to 1%. The label
 * is isolated (bdi), so a right-to-left title keeps its order and the
 * percentage still follows it.
 */
function Position({ sectionCount }: { sectionCount: number }) {
  const number = reader.sectionIndex.value + 1;
  const progress = reader.progress.value;
  const percent = progress === null ? null : Math.round(progress * 100);
  const label = reader.partLabel.value;
  const through = percent === null ? '' : `, ${percent}% through the book`;
  return (
    <span class="bottom-bar-position" title={`${label ? `${label} — ` : ''}File ${number} of ${sectionCount}${through}`}>
      {label && <bdi class="position-label">{label}</bdi>}
      {label && percent !== null && <span class="position-separator"> · </span>}
      {/* Isolated, so that an Arabic chapter number before it ("١ · 0%") does not run into it. */}
      {percent !== null && <bdi class="position-percent" dir="ltr">{percent}%</bdi>}
    </span>
  );
}
