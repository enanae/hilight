import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { isDefaultLevels, STYLE_WORDS, readerLevels, type LevelConfig } from '../../levels/config';
import { KNOWN, UNKNOWN, type Level } from '../../types';
import { FEEDBACK_URL } from '../feedback';
import { levels, modal, openVocabulary } from '../state';
import { LevelMark, levelWord } from './LevelMark';

/**
 * The start screen: what the app is, an example of the marks first (it shows
 * what the app does faster than the text under it), then a button to choose
 * an epub. A file can be dropped anywhere on it.
 */
export function UploadArea({ hidden, onBrowse }: { hidden: boolean; onBrowse(): void }) {
  const [dragOver, setDragOver] = useState(false);
  const config = levels.value;
  const middle = readerLevels(config)[0]?.id ?? KNOWN;

  // Only the highlight is the start screen's: the window opens what is dropped (App.tsx).

  return (
    <div
      id="upload-area"
      class={`upload-area${hidden ? ' hidden' : ''}${dragOver ? ' drag-over' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer?.types.includes('Files')) setDragOver(true);
      }}
      onDragLeave={(e) => {
        // Leaving for one of the area's own children is not leaving the area.
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setDragOver(false);
      }}
      onDrop={() => setDragOver(false)}
    >
      <div class="upload-content">
        <h2 class="upload-headline">Read books in the language you are learning</h2>
        {/* A line as a book shows it: two unknown words, one at the reader's first level (being learned), the rest known. */}
        <figure class="upload-example">
          <p class="upload-example-text" lang="es">
            La mañana era <LevelMark level={UNKNOWN}>gris</LevelMark> y la <ExampleWord level={middle}>calle</ExampleWord> estaba casi{' '}
            <LevelMark level={UNKNOWN}>vacía</LevelMark>.
          </p>
          <figcaption class="upload-example-caption">
            {isDefaultLevels(config) ? (
              <>
                <LevelMark level={UNKNOWN}>Underlined</LevelMark>: unknown · <LevelMark level={1}>Tinted</LevelMark>: learning · Plain:
                known
              </>
            ) : (
              <Caption config={config} />
            )}
          </figcaption>
        </figure>
        <p class="upload-lead">
          Open an epub book. New words start underlined—tap a word as you learn it, and press and hold (or right-click) to look up its meaning.
        </p>
        <button type="button" class="btn-primary upload-browse" onClick={onBrowse}>
          Open an epub
        </button>
        <p class="upload-drop">or drag and drop a book file anywhere on this page</p>
        <p class="upload-gutenberg">
          Don't have a book handy? Browse free epubs at{' '}
          <a href="https://www.gutenberg.org/browse/languages/" target="_blank" rel="noopener">
            Project Gutenberg
          </a>
        </p>
        {/* Where the app comes from, in the owner's words. Placeholder text, for the writer's review. */}
        <p class="upload-gutenberg upload-about">
          HiLight is my own little take on{' '}
          <a href="https://chromewebstore.google.com/detail/vocab-tracker/dmnblpfefmpaflamlfgmimhkmdmhlcda" target="_blank" rel="noopener">
            Vocab Tracker
          </a>
          , a free browser extension that is itself inspired by{' '}
          <a href="https://www.lingq.com/" target="_blank" rel="noopener">
            LingQ
          </a>
          . It adds a few features I find helpful and looks a little different. It only reads epub books; Vocab Tracker works on almost any
          website.
        </p>
        {/* Saved words and practice need no book. Placeholder text, for the writer's review. */}
        <p class="upload-links">
          <button type="button" class="upload-link" aria-controls="vocab-panel" onClick={() => openVocabulary('all')}>
            Vocabulary
          </button>
          <span aria-hidden="true"> · </span>
          <button type="button" class="upload-link" onClick={() => (modal.value = 'practice')}>
            Practice
          </button>
        </p>
        {/* What the app sends, and where to write. Placeholder text, for the writer's review. */}
        <p class="upload-links">
          <button type="button" class="upload-link" onClick={() => (modal.value = 'privacy')}>
            What HiLight sends
          </button>
          <span aria-hidden="true"> · </span>
          <a class="upload-link" href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
            Send feedback
          </a>
        </p>
      </div>
    </div>
  );
}

/** A word of the example in a level's mark; known words are plain text, as before. */
function ExampleWord({ level, children }: { level: Level; children: string }) {
  return level === KNOWN ? <>{children}</> : <LevelMark level={level}>{children}</LevelMark>;
}

/** "Underlined: unknown · Tinted: learning · Plain: known" for the reader's levels: each level's style, in its mark, and its name. */
function Caption({ config }: { config: LevelConfig }) {
  return (
    <>
      {config.map((level, i) => (
        <Fragment key={level.id}>
          {i > 0 && ' · '}
          {/* Placeholder text (the pattern "{style}: {name}"), for the writer's review. */}
          <LevelMark level={level.id}>{STYLE_WORDS[level.style]}</LevelMark>: {levelWord(config, level.id)}
        </Fragment>
      ))}
    </>
  );
}
