/**
 * The panel's Define tab (stories R8 and F1): the dictionary's definitions in its order, as one pick-one column (word
 * panel tabs round, 9 Dec: 11 of 17 readers), the one this page uses outlined, as every chosen option is (no ✓ since 10 Dec).
 * Pressing another makes it the one shown for this word from then on.
 */
import type { ComponentChildren } from 'preact';
import { getDictionarySetting } from '../../../dictionary/settings';
import { wiktionaryPageUrl } from '../../../dictionary/wiktionary';
import type { DictionaryEntry, LookupResult } from '../../../types';
import { pickSense } from '../../sense-picks';
import { language } from '../../state';
import type { Sense } from './senses';
import { LookupFailed } from './LookupFailed';

export function MeaningsView(props: {
  word: string;
  entry: DictionaryEntry | null;
  /** The lookup's answer, null while it runs: a lookup that failed says so, not that the word has no definitions. */
  result: LookupResult | null;
  senses: readonly Sense[];
  here: number;
  glossSource?: string;
  note?: string;
  /** Under the list: Fix's way on when no definition fits (look it up as another word). */
  after?: ComponentChildren;
}) {
  const { word, entry, result, senses, here, glossSource, note, after } = props;
  const lang = language.value;
  if (senses.length === 0) {
    if (result && !result.ok && result.reason !== 'not-found') return <LookupFailed reason={result.reason} />;
    return (
      <>
        <p class="panel-empty-line">{result ? 'No definitions to show for this word.' : 'Looking up…'}</p>
        {result && after}
      </>
    );
  }
  // The heading already names the word class; each meaning names its own only when they differ, and the dictionary
  // form it belongs to when the word is a form of more than one ("adjective · bajo", "verb · bajar"), as the heading does.
  const mixed = new Set(senses.map((sense) => sense.partOfSpeech)).size > 1;
  const ofSeveral = new Set(senses.map((sense) => sense.of ?? word)).size > 1;
  const label = (sense: Sense) => [mixed ? sense.partOfSpeech : '', ofSeveral ? (sense.of ?? word) : ''].filter(Boolean).join(' · ');
  return (
    <div class="meanings-view">
      {glossSource && <p class="panel-small-line">{glossSource}</p>}
      {note && <p class="panel-small-line">{note}</p>}
      {entry?.via === 'search' && <p class="panel-small-line">Found under a related form. Check that it fits here.</p>}
      <div class="joined-row joined-column meanings-list" role="group" aria-label="Definitions">
        {senses.map((sense, i) => (
          <button key={sense.text} type="button" class={i === here ? 'meanings-pick here' : 'meanings-pick'} aria-pressed={i === here} onClick={() => pickSense(lang, word, sense.text)}>
            {label(sense) && <em>{label(sense)} </em>}
            {sense.text}
            {i === here && <span class="visually-hidden"> (on this page)</span>}
          </button>
        ))}
      </div>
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
