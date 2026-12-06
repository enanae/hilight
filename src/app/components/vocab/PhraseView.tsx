/**
 * A saved phrase opened from Vocabulary's list (stories VT9, VT16): the same sheet as a word, over the list, so a
 * phrase never opens a second sheet on top of the first. The top bar, on the desk tone, holds the phrase in its mark,
 * its definition (or why it has none, with Get it), the reader's note and "Your level for this phrase". Two file tabs
 * join it to the paper page: In context (the sentence it was saved from, the phrase marked, and the book) and Words
 * (each of its words wearing its own mark; a tap opens the word). The last row steps to the phrases before and after
 * it in the list.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SavedPhrase } from '../../../phrases/store';
import type { Level } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { LevelMark } from '../LevelMark';
import { PhraseDefinitionLine } from './PhraseDefinitionLine';
import { LevelRow, SheetFrame, type SheetSteps } from './SheetFrame';

type PhraseTab = 'context' | 'words';

const TABS: readonly (readonly [PhraseTab, string])[] = [
  ['context', 'In context'],
  ['words', 'Words'],
];

export function PhraseView(props: {
  row: SavedPhrase;
  steps: SheetSteps;
  onChoose(level: Level): void;
  onOpenWord(word: string): void;
  onForget(): void;
  onBack(): void;
}): JSX.Element {
  const { row, steps } = props;
  const [tab, setTab] = useState<PhraseTab>('context');
  useEffect(() => setTab('context'), [row.id]);
  return (
    <SheetFrame
      label={row.text}
      openKey={row.id}
      head={(small) => <PhraseHead row={row} small={small} />}
      levelCaption="Your level for this phrase"
      levels={<LevelRow label={`Level of ${row.text}`} level={row.level} onChoose={props.onChoose} />}
      tabs={TABS}
      tab={tab}
      onTab={(next) => setTab(next)}
      tabsLabel="About this phrase"
      steps={steps}
      noun="phrase"
      language={row.language}
      backLabel="Back to list"
      onBack={props.onBack}
    >
      {tab === 'context' ? <PhraseContext row={row} /> : <PhraseWords row={row} onOpenWord={props.onOpenWord} onForget={props.onForget} />}
    </SheetFrame>
  );
}

/** The phrase in its mark, its definition and the note; smaller once the page is scrolled. */
function PhraseHead({ row, small }: { row: SavedPhrase; small: boolean }): JSX.Element {
  return (
    <div class={'vt-word-head' + (small ? ' small' : '')}>
      <div class="vt-word-title">
        <h3 class="vt-word-word vt-phrase-word book-lang" lang={row.language} dir="auto">
          <LevelMark level={row.level}>{row.text}</LevelMark>
        </h3>
        <p class="vt-word-def">
          <PhraseDefinitionLine row={row} />
        </p>
      </div>
      {row.note && (
        <p class="vt-word-note" dir="auto">
          <span class="vt-word-note-label">Your note: </span>
          <span class="vt-word-note-text">“{row.note}”</span>
        </p>
      )}
    </div>
  );
}

/** The sentence the phrase was saved from, the phrase in it marked, and the book; other wordings kept with it. */
function PhraseContext({ row }: { row: SavedPhrase }): JSX.Element {
  const variants = row.variants ?? [];
  return (
    <div class="vt-context">
      {row.sentence ? (
        <p class="vt-sentence book-lang" lang={row.language} dir="auto">
          <MarkedSentence sentence={row.sentence} phrase={row.text} level={row.level} />
        </p>
      ) : (
        <p class="vt-word-empty">No sentence was kept with this phrase.</p>
      )}
      {row.book && (
        <p class="vt-phrase-book">
          From <i>{row.book}</i>
        </p>
      )}
      {variants.length > 0 && (
        <div class="vt-phrase-variants">
          <p class="vt-phrase-also">Also met as</p>
          {variants.map((variant) => (
            <p key={variant.text} class="vt-sentence vt-phrase-variant book-lang" lang={row.language} dir="auto">
              {variant.sentence ? <MarkedSentence sentence={variant.sentence} phrase={variant.text} level={row.level} /> : variant.text}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** A sentence with the phrase in it wearing the phrase's mark (matched without regard to capitals). */
export function MarkedSentence({ sentence, phrase, level }: { sentence: string; phrase: string; level: Level }): JSX.Element {
  const at = sentence.toLocaleLowerCase().indexOf(phrase.toLocaleLowerCase());
  if (at < 0) return <>{sentence}</>;
  return (
    <>
      {sentence.slice(0, at)}
      <LevelMark level={level} class="vt-sentence-word">
        {sentence.slice(at, at + phrase.length)}
      </LevelMark>
      {sentence.slice(at + phrase.length)}
    </>
  );
}

/** Each word of the phrase in its own mark; a tap opens the word. Forget this phrase at the foot. */
function PhraseWords({ row, onOpenWord, onForget }: { row: SavedPhrase; onOpenWord(word: string): void; onForget(): void }): JSX.Element {
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  const words = row.words.filter((word, i) => word && row.words.indexOf(word) === i);
  return (
    <div class="vt-phrase-words">
      <ul class="vb-list">
        {words.map((word) => (
          <li key={word} class="vb-row">
            <button type="button" class="vb-row-btn" onClick={() => onOpenWord(word)}>
              <span class="vb-row-line">
                <LevelMark level={vocabulary.level(row.language, word)} class="vb-row-word" lang={row.language}>
                  {word}
                </LevelMark>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p class="vt-info">Tap a word to open it on its own.</p>
      <button type="button" class="btn btn-secondary btn-small vt-phrase-forget" onClick={onForget}>
        Forget this phrase
      </button>
    </div>
  );
}
