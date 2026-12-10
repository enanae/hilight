/**
 * The panel's Here view (stories R6 and R14): the meaning picked for this
 * sentence in large type, a line saying which of the dictionary's meanings it
 * is when it is not the first, the few words of the sentence around the word
 * with the word marked, and "Translate the sentence" pinned just above the
 * tabs. Translating swaps the sentence for its translation in the same space,
 * and the button becomes "Show the Spanish" without moving.
 *
 * While the word is looked up, grey bars stand where the meaning will be; a
 * word not found offers to look it up online or to write one's own meaning;
 * offline, it says marking still works and offers Try again.
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { wiktionaryPageUrl } from '../../../dictionary/wiktionary';
import type { LookupResult } from '../../../types';
import { retryDefinition } from '../../actions';
import { wordTab } from '../../panel-state';
import { language, languageName } from '../../state';
import { Icon } from '../Icon';
import { FromSentence } from '../FromSentence';
import { PhraseTranslation } from '../PhraseTranslation';
import { meaningParts, type Sense } from './senses';
import type { SentenceWindow } from './sentence-window';
import { useArrivesAfterWait } from '../../use-arrives-after-wait';

export interface Waiting {
  /** The lookup has run long: the reader may keep waiting or stop. */
  slow: boolean;
  keep(): void;
  stop(): void;
}

export function HereView(props: {
  word: string;
  result: LookupResult | null;
  sense: Sense | null;
  /** Which of the dictionary's meanings `sense` is, from 0. */
  index: number;
  window: SentenceWindow | null;
  waiting: Waiting;
  /** "This is a name", offered when a word is not found. */
  /** "Another form of your phrase …?", when the word is in a near match of a saved phrase. */
  like: ComponentChildren;
  /** For a word with no entry: its part of the sentence's machine translation (F1), when this device made one. */
  machine?: string | null;
  /** Who marked the word, when the app did (KW11): "Known since 5 Dec, marked when you turned the page." */
  marked?: string | null;
  /** Buttons beside Translate the sentence, in the same row (the page's "Add a note"). */
  after?: ComponentChildren;
  onResize(): void;
}) {
  const { word, result, sense, index, window: shown, waiting, like, machine, marked, after, onResize } = props;
  return (
    // Shown whole at the sheet's default height: the sheet grows to it rather than scroll (DefinitionPopup's SHEET_WHOLE_ATTRIBUTE).
    <div class="here-view" data-sheet-whole="">
      <Meaning word={word} result={result} sense={sense} waiting={waiting} machine={machine ?? null} />
      {sense && index > 0 && <p class="here-where">Definition {index + 1} in the dictionary, picked for this sentence</p>}
      {marked && <p class="here-where here-marked-by">{marked}</p>}
      {like}
      {shown && <HereSentence window={shown} onResize={onResize} after={after} />}
    </div>
  );
}

/**
 * The few words of the sentence around the word or the phrase, the word or the phrase marked, and "Translate the
 * sentence" pinned just above the tabs; translating swaps the words for the translation in the same space, and the
 * button becomes "Show the Spanish" without moving.
 */
export function HereSentence({ window: shown, onResize, after }: { window: SentenceWindow; onResize(): void; after?: ComponentChildren }) {
  const [translating, setTranslating] = useState(false);
  const lang = language.value;
  return (
    <>
      <div class={translating ? 'here-sentence here-sentence-translated' : 'here-sentence'}>
        {translating ? (
          <PhraseTranslation text={shown.sentence} noun="sentence" onResize={onResize} compact />
        ) : (
          <p class="here-context book-lang" lang={lang} dir="auto">
            {shown.before}
            <mark class="here-word">{shown.word}</mark>
            {shown.after}
          </p>
        )}
      </div>
      {after ? (
        <div class="here-sentence-actions">
          <TranslateButton translating={translating} lang={lang} onToggle={() => setTranslating(!translating)} />
          {after}
        </div>
      ) : (
        <TranslateButton translating={translating} lang={lang} onToggle={() => setTranslating(!translating)} />
      )}
    </>
  );
}

function TranslateButton({ translating, lang, onToggle }: { translating: boolean; lang: string; onToggle(): void }) {
  return (
    <button type="button" class="here-translate" aria-pressed={translating} onClick={onToggle}>
      {translating ? `Show the ${languageName(lang)}` : 'Translate the sentence'}
    </button>
  );
}

/** The meaning, or what stands in its place while there is none. Placeholder text, for the writer. */
function Meaning({ word, result, sense, waiting, machine }: { word: string; result: LookupResult | null; sense: Sense | null; waiting: Waiting; machine: string | null }) {
  // A definition the reader saw being waited for fades in where the grey bar stood (motion round 8, 3C).
  const arrived = useArrivesAfterWait(!sense && !result) ? ' hl-arrived' : '';
  if (sense) {
    const { gloss, explanation } = meaningParts(sense.text);
    return (
      <div class={`here-meaning here-sense${arrived}`}>
        {gloss}
        {explanation && <span class="here-explanation">{explanation}</span>}
      </div>
    );
  }
  if (!result) {
    return (
      <div class="here-meaning here-waiting hl-popup-loading hl-placeholder">
        <span class="visually-hidden">Looking up…</span>
        <span class="hl-ph-line" aria-hidden="true" style={{ width: '80%' }} />
        {waiting.slow && (
          <div class="here-actions">
            <span class="here-note">The dictionary is taking a while to answer.</span>
            <button type="button" class="btn btn-secondary btn-small" onClick={waiting.keep}>
              Keep waiting
            </button>
            <button type="button" class="btn btn-secondary btn-small" onClick={waiting.stop}>
              Stop
            </button>
          </div>
        )}
      </div>
    );
  }
  if (!result.ok && result.reason !== 'not-found' && !machine) return <LookupFailed reason={result.reason} />;
  return (
    <div class="here-meaning here-failed">
      {machine ? (
        <div class="here-sense here-machine">
          <FromSentence text={machine} />
        </div>
      ) : (
        <p class="here-note">No definition found for “{word}”</p>
      )}
      <div class="here-actions">
        <a class="btn btn-secondary btn-small" href={wiktionaryPageUrl(word, language.value)} target="_blank" rel="noopener noreferrer">
          Look it up online
          <Icon name="out" class="btn-arrow" />
        </a>
        <button type="button" class="btn btn-secondary btn-small" onClick={() => (wordTab.value = 'note')}>
          Add my own
        </button>
      </div>
    </div>
  );
}

/** A lookup that did not reach the dictionary or was not answered in time: what happened, and Try again. Also on the Define tab. */
export function LookupFailed({ reason }: { reason: 'offline' | 'timeout' }) {
  return (
    <div class="here-meaning here-failed">
      <p class="here-note">{lookupFailedText(reason)}</p>
      <div class="here-actions">
        <button type="button" class="btn btn-secondary btn-small" onClick={retryDefinition}>
          Try again
        </button>
      </div>
    </div>
  );
}

/** What a failed lookup says, in the panel and to a screen reader. */
export function lookupFailedText(reason: 'offline' | 'timeout'): string {
  return reason === 'offline' ? 'Could not reach the dictionary. Marking words still works.' : 'The dictionary took too long to answer. Try again in a moment.';
}
