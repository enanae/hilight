/**
 * The panel's Define tab (stories R8 and F1): the dictionary's definitions in its order, as one pick-one column (word
 * panel tabs round, 9 Dec: 11 of 17 readers), the one this page uses outlined, as every chosen option is (no ✓ since 10 Dec).
 * Pressing another makes it the one shown for this word from then on.
 */
import type { ComponentChildren } from 'preact';
import { getDictionarySetting } from '../../../dictionary/settings';
import { wiktionaryPageUrl } from '../../../dictionary/wiktionary';
import type { DictionaryEntry, LookupResult } from '../../../types';
import { pickSense, pickedSense } from '../../sense-picks';
import { language } from '../../state';
import { useRowsFromKeys } from '../../focus';
import { useRef } from 'preact/hooks';
import type { Sense } from './senses';
import { LookupFailed, NO_DEFINITION } from './LookupFailed';
import { DefinitionText, NamingText } from '../BookPieces';

export function MeaningsView(props: {
  word: string;
  entry: DictionaryEntry | null;
  /** The lookup's answer, null while it runs: a lookup that failed says so, not that the word has no definitions. */
  result: LookupResult | null;
  senses: readonly Sense[];
  here: number;
  glossSource?: string;
  /** A line above the list; it may name the word in the book's face. */
  note?: ComponentChildren;
  /** Under the list: Fix's way on when no definition fits (look it up as another word). */
  after?: ComponentChildren;
}) {
  const { word, entry, result, senses, here, glossSource, note, after } = props;
  const lang = language.value;
  const list = useRef<HTMLDivElement>(null);
  useRowsFromKeys(list, senses.length > 0);
  if (senses.length === 0) {
    if (result && !result.ok && result.reason !== 'not-found') return <LookupFailed reason={result.reason} />;
    return (
      <>
        <p class="panel-empty-line">{result ? NO_DEFINITION : 'Looking up…'}</p>
        {result && after}
      </>
    );
  }
  // The heading already names the word class; each meaning names its own only when they differ, and the dictionary
  // form it belongs to when the word is a form of more than one ("adjective · bajo", "verb · bajar"), as the heading does.
  const mixed = new Set(senses.map((sense) => sense.partOfSpeech)).size > 1;
  const ofSeveral = new Set(senses.map((sense) => sense.of ?? word)).size > 1;
  const picked = pickedSense(lang, word) !== null;
  const label = (sense: Sense) => [mixed ? sense.partOfSpeech : '', ofSeveral ? (sense.of ?? word) : ''].filter(Boolean).join(' · ');
  return (
    <div ref={list} class="meanings-view">
      {glossSource && <p class="panel-small-line">{glossSource}</p>}
      {note && <p class="panel-small-line">{note}</p>}
      {entry?.via === 'search' && <p class="panel-small-line">Found under a related form. Check that it fits here.</p>}
      <div class="joined-row joined-column meanings-list" role="group" aria-label="Definitions">
        {senses.map((sense, i) => (
          <button key={sense.text} type="button" class={i === here ? 'meanings-pick here' : 'meanings-pick'} data-panel-row="" aria-pressed={i === here} onClick={() => pickSense(lang, word, sense.text)}>
            {/* The dictionary word it belongs to and the word's own words in the book's face (style guide 6). */}
            {label(sense) && (
              <em>
                <NamingText text={label(sense)} words={ofSeveral ? [sense.of ?? word] : []} lang={lang} />{' '}
              </em>
            )}
            <DefinitionText text={sense.text} word={word} lang={lang} />
            {i === here && <span class="visually-hidden"> (on this page)</span>}
          </button>
        ))}
      </div>
      {/* A pick is kept for the word, not for this sentence (promise A-002): the reader is told where it reaches. The
          line's room is kept before the first pick too, unseen: on a phone the sheet grows upwards, and the line coming
          in moved the definition just pressed 38 px up from under the finger (press-sweep, 15 Dec). */}
      <p class={picked ? 'panel-small-line meanings-picked' : 'panel-small-line meanings-picked not-yet'} aria-hidden={picked ? undefined : 'true'}>
        You picked a definition. HiLight shows it for this word everywhere, and Practice uses it.
      </p>
      {entry && getDictionarySetting(lang) === null && (
        <p class="panel-small-line">
          From{' '}
          <a href={wiktionaryPageUrl(entry.word, lang)} target="_blank" rel="noopener noreferrer">
            Wiktionary
          </a>
        </p>
      )}
      {after}
    </div>
  );
}
