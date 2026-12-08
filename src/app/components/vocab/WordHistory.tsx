/**
 * A word's history on its page in Vocabulary: drawn, not told (story WH3, study B), in its own History tab (option C of
 * the Context tab round, picked 8 Dec: the top bar holds only the word, so it stays short at every text size). The tab
 * is there only when the word has a history (useWordHistory).
 *
 * - Steps back in time: a path down the page, oldest at the top, each step a dot on a line with the word in the book's
 *   typeface and its language beside it, ending at the word itself, filled.
 * - Built from parts (un- + glauben + -lich): each part a button with its short definition under it; a press opens
 *   the part's own page, as a relative in the family tree does.
 * - Chinese and Japanese words of several characters: each character a button with its definition, then the page's
 *   first sentence.
 * - Anything else: the first sentence, in words.
 * When Wiktionary says more, "Read more on Wiktionary" opens the page there; the long text is never shown here.
 * A word with no history shows nothing at all, and nothing is shown while it is being fetched.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { wiktionaryPageUrl } from '../../../dictionary/wiktionary';
import { historyFor, type HistoryPart, type WordHistory as History } from '../../../dictionary/wiktionary-history';
import { fetchWordHistory, keptHistory } from '../../../dictionary/word-history';
import { shortGloss, useLookup } from './meaning';

/** Languages whose words are drawn as their characters, when the page names no steps or parts. */
const CHARACTER_LANGUAGES = /^(ja|zh)/;
const HAN = /\p{Script=Han}/u;

/** The history above the shown definition, or null while it is fetched and when there is none. */
export function useWordHistory(language: string, word: string | null, shownPartOfSpeech: string | null): History | null {
  const pick = (groups: ReturnType<typeof keptHistory>) => (groups ? historyFor(groups, headingOf(shownPartOfSpeech)) : null);
  const [history, setHistory] = useState<History | null>(() => (word === null ? null : pick(keptHistory(language, word))));
  useEffect(() => {
    // No word: nothing is asked for (the word panel asks only once its page is open).
    if (word === null) return setHistory(null);
    const controller = new AbortController();
    setHistory(pick(keptHistory(language, word)));
    void fetchWordHistory(language, word, controller.signal).then((answer) => {
      if (!controller.signal.aborted) setHistory(answer.kind === 'found' ? historyFor(answer.groups, headingOf(shownPartOfSpeech)) : null);
    });
    return () => controller.abort();
  }, [language, word, shownPartOfSpeech]);
  return history;
}

/** "verb" → "Verb", the page's heading for it. */
function headingOf(partOfSpeechName: string | null): string | null {
  return partOfSpeechName ? partOfSpeechName.charAt(0).toUpperCase() + partOfSpeechName.slice(1) : null;
}

/** The History tab's page: the drawing, the page's first sentence where the drawing does not say it, and the link to the rest. */
export function WordHistory(props: { history: History; language: string; word: string; onOpenWord(word: string): void }): JSX.Element {
  const { history, language, word } = props;
  const characters = history.parts.length === 0 && history.steps.length === 0 && CHARACTER_LANGUAGES.test(language) ? [...word].filter((c) => HAN.test(c)) : [];
  let picture: JSX.Element | null = null;
  if (history.parts.length >= 2) picture = <Parts parts={history.parts} language={language} onOpenWord={props.onOpenWord} />;
  else if (characters.length >= 2) picture = <Parts parts={characters.map((c) => ({ word: c }))} language={language} onOpenWord={props.onOpenWord} />;
  else if (history.steps.length > 0) picture = <Steps history={history} word={word} language={language} />;
  return (
    <section class="vt-history" aria-label="Word history">
      {picture}
      {(!picture || characters.length >= 2) && <p class="vt-history-line">{history.first}</p>}
      {history.more && (
        <a class="btn btn-secondary vt-history-more" href={`${wiktionaryPageUrl(word, language).split('#')[0]}#Etymology`} target="_blank" rel="noopener noreferrer">
          Read more on Wiktionary
        </a>
      )}
    </section>
  );
}

/** Oldest on the left, the word itself last. */
function Steps({ history, word, language }: { history: History; word: string; language: string }): JSX.Element {
  const steps = history.steps;
  return (
    <ol class="vt-history-steps" aria-label={history.first}>
      {steps.map((step) => (
        <li key={`${step.language}${step.word}`} class="vt-history-step">
          <span class="vt-history-dot" aria-hidden="true" />
          <i class="vt-history-word book-lang">{step.word}</i>
          <span class="vt-history-language">{step.gloss ? `${step.language}, “${step.gloss}”` : step.language}</span>
        </li>
      ))}
      <li class="vt-history-step now">
        <span class="vt-history-dot" aria-hidden="true" />
        <span class="vt-history-word book-lang" lang={language}>
          {word}
        </span>
        <span class="vt-history-language">Today</span>
      </li>
    </ol>
  );
}

/** The parts a word is built from, or its characters, joined by "+": each opens its own page. */
function Parts({ parts, language, onOpenWord }: { parts: HistoryPart[]; language: string; onOpenWord(word: string): void }): JSX.Element {
  return (
    <ul class="vt-history-parts">
      {parts.map((part, i) => (
        <li key={`${i}${part.word}`}>
          {i > 0 && (
            <span class="vt-history-plus" aria-hidden="true">
              +
            </span>
          )}
          <Part part={part} language={language} onOpen={() => onOpenWord(part.word)} />
        </li>
      ))}
    </ul>
  );
}

/** One part: the word in the book's typeface, its short definition under it once looked up. */
function Part({ part, language, onOpen }: { part: HistoryPart; language: string; onOpen(): void }): JSX.Element {
  const found = useLookup(language, part.word, 0);
  const gloss = part.gloss ?? (found?.ok ? shortGloss(found.entry) : '');
  return (
    <button type="button" class="vt-history-part" onClick={onOpen}>
      <span class="vt-history-part-word book-lang" lang={language}>
        {part.word}
      </span>
      {gloss && <span class="vt-history-part-gloss">{gloss}</span>}
    </button>
  );
}

