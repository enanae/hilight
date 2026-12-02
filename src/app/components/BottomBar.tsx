import { useEffect, useRef, useState } from 'preact/hooks';
import { sectionNoun } from '../../reader/reader';
import { reader } from '../actions';
import type { LevelConfig, LevelDef } from '../../levels/config';
import { analyserStates, focusMode, language, languageName, levels, openVocabulary, panel, savedCount, togglePanel } from '../state';
import { formatCount } from '../format';
import { phraseStore, phrasesVersion } from '../../phrases/store';
import { hasDefaultName, LevelMark, levelWord } from './LevelMark';

/** Word counts of the shown section, the number of saved words, the key hints, and the position in the book. */
export function BottomBar() {
  const counts = reader.counts.value;
  const config = levels.value;
  const book = reader.book.value;
  const noun = sectionNoun(book);
  // Saved phrases are counted apart from words.
  const lang = language.value;
  phrasesVersion.value;
  useEffect(() => {
    void phraseStore.load(lang).then(() => phrasesVersion.value++).catch(() => {});
  }, [lang]);
  const phrases = phraseStore.list(lang).length;

  return (
    // A right-to-left book's bar is mirrored: the counts at the right, the position at the left.
    <div id="bottom-bar" class="bottom-bar visible" role="region" aria-label="Word counts and reading progress" dir={book !== null && reader.rtl.value ? 'rtl' : undefined}>
      {/* Each count wears its words' mark: a line, a tint, coloured text, nothing; its name follows where there is room
          (style.css; with more than three levels the middle levels' names go first), and is always there for screen readers. */}
      <div class={config.length > 3 ? 'bottom-bar-stats stats-many' : 'bottom-bar-stats'}>
        {config.map((level, i) => (
          // A button that opens the vocabulary panel with that level's words; it looks like the text it was.
          <button
            type="button"
            key={level.id}
            class={i === 0 || i === config.length - 1 ? 'stat stat-level stat-btn' : 'stat stat-level stat-middle stat-btn'}
            data-level={level.id}
            title={countTitle(config, level, noun, counts[level.id] ?? 0)}
            aria-label={countTitle(config, level, noun, counts[level.id] ?? 0)}
            aria-controls="vocab-panel"
            onClick={() => openVocabulary(level.id)}
          >
            <LevelMark level={level.id}>{formatCount(counts[level.id] ?? 0)}</LevelMark>
            <span class="stat-name"> {levelWord(config, level.id)}</span>
          </button>
        ))}
        <button
          type="button"
          class="stat stat-saved stat-btn"
          title={savedTitle(savedCount.value, phrases, languageName(language.value))}
          aria-label={savedTitle(savedCount.value, phrases, languageName(language.value))}
          aria-controls="vocab-panel"
          onClick={() => openVocabulary('all')}
        >
          {`${formatCount(savedCount.value)} saved${phrases > 0 ? ` · ${formatCount(phrases)} ${phrases === 1 ? 'phrase' : 'phrases'}` : ''}`}
        </button>
        <AnalyserProgress inBottomBar />
      </div>
      {/* Placeholder text, for the writer: "word by word" names the mode until the writer does. */}
      <div class="bottom-bar-hints" dir="ltr">
        <kbd>Tab</kbd> word by word · <kbd>R</kbd> reference · <kbd>?</kbd> help
      </div>
      {book && <Position sectionCount={book.sectionCount} />}
    </div>
  );
}

/**
 * "143 unknown words in this chapter (counting every time a word appears)" with a default name; a name the reader
 * chose is quoted. The tooltip and the screen reader's name of a count. Placeholder text, for the writer's review.
 */
function countTitle(config: LevelConfig, level: LevelDef, noun: string, n: number): string {
  const counting = '(counting every time a word appears)';
  if (hasDefaultName(config, level.id)) return `${formatCount(n)} ${level.name.toLowerCase()} ${n === 1 ? 'word' : 'words'} in this ${noun} ${counting}`;
  return `${formatCount(n)} ${n === 1 ? 'word' : 'words'} marked “${level.name}” in this ${noun} ${counting}`;
}

/** "25 words and 1 phrase saved in Spanish": the saved count's tooltip and name. Placeholder text, for the writer. */
function savedTitle(words: number, phrases: number, language: string): string {
  const plural = (n: number, noun: string) => `${formatCount(n)} ${noun}${n === 1 ? '' : 's'}`;
  return `${plural(words, 'word')} and ${plural(phrases, 'phrase')} saved in ${language}`;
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
    // A button that opens Contents; it looks like the text it was.
    <button
      type="button"
      class="bottom-bar-position"
      title={`${label ? `${label}, part` : 'Part'} ${number} of ${sectionCount}${through}`}
      aria-controls="toc-panel"
      aria-expanded={panel.value === 'toc'}
      onClick={() => togglePanel('toc')}
    >
      {/* The chapter's name is the book's text, read in its language. */}
      {label && <bdi class="position-label" lang={language.value}>{label}</bdi>}
      {label && percent !== null && <span class="position-separator"> · </span>}
      {/* Isolated, so that an Arabic chapter number before it ("١ · 0%") does not run into it. */}
      {percent !== null && <bdi class="position-percent" dir="ltr">{percent}%</bdi>}
    </button>
  );
}
