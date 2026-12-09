/**
 * The panel's Define tab (stories R8 and F1): the dictionary's definitions in its order, each a soft button, the one
 * this page uses with an ink edge and "on this page" (guidelines GB3). Pressing another makes it the one shown for
 * this word from then on.
 */
import { getDictionarySetting } from '../../../dictionary/settings';
import { wiktionaryPageUrl } from '../../../dictionary/wiktionary';
import type { DictionaryEntry, LookupResult } from '../../../types';
import { pickSense } from '../../sense-picks';
import { language } from '../../state';
import type { Sense } from './senses';
import { LookupFailed } from './HereView';

export function MeaningsView(props: {
  word: string;
  entry: DictionaryEntry | null;
  /** The lookup's answer, null while it runs: a lookup that failed says so, not that the word has no definitions. */
  result: LookupResult | null;
  senses: readonly Sense[];
  here: number;
  glossSource?: string;
  note?: string;
}) {
  const { word, entry, result, senses, here, glossSource, note } = props;
  const lang = language.value;
  if (senses.length === 0) {
    if (result && !result.ok && result.reason !== 'not-found') return <LookupFailed reason={result.reason} />;
    return <p class="panel-empty-line">{result ? 'No definitions to show for this word.' : 'Looking up…'}</p>;
  }
  // The heading already names the word class; each meaning names its own only when they differ.
  const mixed = new Set(senses.map((sense) => sense.partOfSpeech)).size > 1;
  return (
    <div class="meanings-view">
      {glossSource && <p class="panel-small-line">{glossSource}</p>}
      {note && <p class="panel-small-line">{note}</p>}
      {entry?.via === 'search' && <p class="panel-small-line">Found under a related form. Check that it fits here.</p>}
      <ol class="meanings-list">
        {senses.map((sense, i) => (
          <li key={sense.text} class={i === here ? 'here' : undefined}>
            <button type="button" class="meanings-pick" aria-pressed={i === here} onClick={() => pickSense(lang, word, sense.text)}>
              {mixed && sense.partOfSpeech && <em>{sense.partOfSpeech} </em>}
              {sense.text}
              {i === here && <span class="meanings-here">on this page</span>}
            </button>
          </li>
        ))}
      </ol>
      {entry && getDictionarySetting(lang) === null && (
        <p class="panel-small-line">
          From{' '}
          <a href={wiktionaryPageUrl(entry.word, lang)} target="_blank" rel="noopener noreferrer">
            Wiktionary
          </a>
        </p>
      )}
    </div>
  );
}
