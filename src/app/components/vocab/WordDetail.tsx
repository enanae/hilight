/** The detail under a word row: the reader's note, the definition, examples from the book, and a re-fetch button. */
import { partOfSpeechLabel } from '../../../dictionary/wiktionary';
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { peekDefinition } from '../../../dictionary/definition-memory';
import { fetchLemmas, lookupWord } from '../../../dictionary/lookup';
import { tokenize, wordKey } from '../../../text/tokenizer';
import type { Book, DictionaryEntry, LookupResult } from '../../../types';
import { findExamplesWhere } from '../../../vocab/book-scan';
import { standsFor } from '../../../vocab/stands-for';
import { wordSplitting } from '../../state';
import { Icon } from '../Icon';

const MAX_DEFINITIONS = 3;
const MAX_EXAMPLES = 5;

interface Props {
  language: string;
  word: string;
  book: Book | null;
  /** Whether the word's dictionary form is cached; if not, it is resolved when the detail opens. */
  hasLemma: boolean;
  /** Called with a newly resolved dictionary form (null: Wiktionary has no entry). */
  onLemma: (word: string, lemma: string | null) => void;
  /** The reader's note on the word, or null. */
  note?: string | null;
}

/** The word's cached entry if this session has it in memory, so that it shows without placeholders. */
function peeked(language: string, word: string): LookupResult | null {
  const entry = peekDefinition(language, word);
  return entry ? { ok: true, entry } : null;
}

export function WordDetail({ language, word, book, hasLemma, onLemma, note = null }: Props): JSX.Element {
  const [result, setResult] = useState<LookupResult | null>(() => peeked(language, word));
  const [examples, setExamples] = useState<string[] | null>(null);
  // Each Re-fetch increments this; a positive value bypasses the caches.
  const [attempt, setAttempt] = useState(0);
  const splitting = wordSplitting.value.count;

  useEffect(() => {
    // Cancelled when the detail closes or shows another word.
    const controller = new AbortController();
    const { signal } = controller;
    setResult(attempt > 0 ? null : peeked(language, word));
    lookupWord(language, word, { fresh: attempt > 0, signal }).then((found) => signal.aborted || setResult(found));
    if (attempt > 0 || !hasLemma) {
      fetchLemmas(language, [word], { signal }).then((lemmas) => {
        const lemma = lemmas.get(word);
        if (!signal.aborted && lemma !== undefined) onLemma(word, lemma);
      });
    }
    return () => controller.abort();
  }, [language, word, attempt]);

  useEffect(() => {
    if (!book) return;
    const controller = new AbortController();
    setExamples(null);
    findExamplesWhere(book, language, (key) => standsFor(key, word, language), MAX_EXAMPLES, controller.signal)
      .then((found) => controller.signal.aborted || setExamples(found))
      .catch(() => setExamples([]));
    return () => controller.abort();
  }, [book, language, word, splitting]);

  return (
    <div class="vb-word-detail">
      {note && (
        <div class="vb-detail-note">
          <span class="vb-detail-note-label">Note</span>
          <span class="vb-note-text" dir="auto">
            {note}
          </span>
        </div>
      )}
      {result === null ? (
        <DefinitionPlaceholder />
      ) : result.ok ? (
        <Definition entry={result.entry} />
      ) : (
        <div class="vb-detail-empty">
          {result.reason === 'offline' ? 'You are offline, so the definition cannot be looked up now.' : 'No definition found in the dictionary'}
        </div>
      )}
      {book && (
        <div class="vb-detail-sentences">
          {examples === null ? (
            <span class="vb-detail-loading">Finding example sentences in this book…</span>
          ) : examples.length === 0 ? (
            <div class="vb-detail-empty">This word does not appear in the current book</div>
          ) : (
            examples.map((sentence) => (
              <div class="vb-sentence" key={sentence}>
                “<Sentence text={sentence} word={word} language={language} />”
              </div>
            ))
          )}
        </div>
      )}
      <button
        type="button"
        class="vb-refetch-btn"
        title="Look this word up online again instead of using the saved definition"
        onClick={() => setAttempt((n) => n + 1)}
      >
        <Icon name="refresh" size={16} /> Re-fetch
      </button>
    </div>
  );
}

/**
 * The room a definition takes while it loads: the headword and three
 * definition lines as grey bars (style.css, .hl-ph-line), in the classes of
 * the definition itself; a screen reader hears "Loading definition".
 */
function DefinitionPlaceholder(): JSX.Element {
  return (
    <div class="vb-detail-defs vb-detail-placeholder">
      <span class="visually-hidden">Loading definition…</span>
      <span class="vb-detail-headword" aria-hidden="true">
        <span class="hl-ph-line" style={{ width: '6em' }} />
      </span>
      {['90%', '75%', '55%'].map((width) => (
        <div class="vb-detail-def" key={width} aria-hidden="true">
          <span class="hl-ph-line" style={{ width }} />
        </div>
      ))}
    </div>
  );
}

/** For an inflected form, the form-of line and then the dictionary form's definitions. */
function Definition({ entry }: { entry: DictionaryEntry }): JSX.Element {
  const inflected = entry.lemma !== undefined && entry.lemma !== entry.word;
  const definitions = (inflected && entry.lemmaDefinitions) || entry.definitions;
  return (
    <>
      {inflected && <div class="vb-detail-lemma">{entry.definitions[0]?.text}</div>}
      {definitions.length > 0 && (
        <div class="vb-detail-defs">
          <span class="vb-detail-headword">{inflected ? entry.lemma : entry.word}</span>
          {definitions.slice(0, MAX_DEFINITIONS).map((d, i) => (
            <div class="vb-detail-def" key={i}>
              {partOfSpeechLabel(d.partOfSpeech) && <em>{partOfSpeechLabel(d.partOfSpeech)}</em>} {d.text}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** The sentence with each occurrence of the word, in any form that shows its level, in bold. */
function Sentence({ text, word, language }: { text: string; word: string; language: string }): JSX.Element {
  return (
    <>
      {tokenize(text, language).map((token, i) =>
        token.isWord && standsFor(wordKey(token, language), word, language) ? <strong key={i}>{token.text}</strong> : token.text,
      )}
    </>
  );
}
