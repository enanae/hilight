/** The detail under a word row: definition, examples from the book, and a re-fetch button. */
import { partOfSpeechLabel } from '../../../dictionary/wiktionary';
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { fetchLemmas, lookupWord } from '../../../dictionary/lookup';
import { tokenize, wordKey } from '../../../text/tokenizer';
import type { Book, DictionaryEntry, LookupResult } from '../../../types';
import { findExamples } from '../../../vocab/book-scan';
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
}

export function WordDetail({ language, word, book, hasLemma, onLemma }: Props): JSX.Element {
  const [result, setResult] = useState<LookupResult | null>(null);
  const [examples, setExamples] = useState<string[] | null>(null);
  // Each Re-fetch increments this; a positive value bypasses the caches.
  const [attempt, setAttempt] = useState(0);
  const splitting = wordSplitting.value.count;

  useEffect(() => {
    // Cancelled when the detail closes or shows another word.
    const controller = new AbortController();
    const { signal } = controller;
    setResult(null);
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
    findExamples(book, language, word, MAX_EXAMPLES, controller.signal)
      .then((found) => controller.signal.aborted || setExamples(found))
      .catch(() => setExamples([]));
    return () => controller.abort();
  }, [book, language, word, splitting]);

  return (
    <div class="vb-word-detail">
      {result === null ? (
        <div class="vb-detail-loading">Loading definition…</div>
      ) : result.ok ? (
        <Definition entry={result.entry} />
      ) : (
        <div class="vb-detail-empty">
          {result.reason === 'offline' ? 'You are offline—cannot look up a definition right now' : 'No definition found in the dictionary'}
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

/** The sentence with each occurrence of the word in bold. */
function Sentence({ text, word, language }: { text: string; word: string; language: string }): JSX.Element {
  return (
    <>
      {tokenize(text, language).map((token, i) =>
        token.isWord && wordKey(token, language) === word ? <strong key={i}>{token.text}</strong> : token.text,
      )}
    </>
  );
}
