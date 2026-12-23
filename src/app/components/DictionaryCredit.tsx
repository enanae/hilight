/**
 * Where an entry's definitions come from, with a link to each dictionary's page: Wiktionary, and Simple English
 * Wiktionary when an English word's first definitions are its (dictionary/simple-english.ts). Nothing for a dictionary
 * the reader set up.
 */
import type { JSX } from 'preact';
import { getDictionarySetting } from '../../dictionary/settings';
import { simpleWordOf } from '../../dictionary/simple-english';
import { simpleWiktionaryPageUrl, wiktionaryPageUrl } from '../../dictionary/wiktionary';
import type { DictionaryEntry } from '../../types';

export function DictionaryCredit({ entry, lang, class: className }: { entry: DictionaryEntry | null; lang: string; class: string }): JSX.Element | null {
  if (!entry || getDictionarySetting(lang) !== null) return null;
  const simple = simpleWordOf(entry);
  return (
    <p class={className}>
      From{' '}
      {simple !== null && (
        <>
          <a href={simpleWiktionaryPageUrl(simple)} target="_blank" rel="noopener noreferrer">
            Simple English Wiktionary
          </a>{' '}
          and{' '}
        </>
      )}
      <a href={wiktionaryPageUrl(entry.word, lang)} target="_blank" rel="noopener noreferrer">
        Wiktionary
      </a>
    </p>
  );
}
