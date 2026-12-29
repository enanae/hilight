/**
 * The ignored words, in place of Vocabulary's list while the dotted "Aa" beside the levels is chosen (design session, 28 Dec 2026):
 * those kept as names, with their capitals, and those ignored in every form (src/vocab/ignored-words.ts), from A to Z.
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { normalizeWord } from '../../../text/normalize-word';
import { searchFold } from '../../../text/word-key';
import { ignoreInEveryForm, ignoredInEveryForm } from '../../../vocab/ignored-words';
import { notForMe, notForMeVersion } from '../../../vocab/not-for-me';
import { shownForm } from '../../../vocab/shown-forms';
import { vocabulary } from '../../../vocab/vocabulary';
import { addName, addNameRun, correctionsOf, isName, stopIgnoring } from '../../corrections';
import { LevelMark } from '../LevelMark';

/** How many words of the language are ignored. */
export function ignoredCount(lang: string): number {
  void notForMeVersion.value;
  return correctionsOf(lang).names.length + notForMe(lang).size;
}

interface IgnoredWord {
  key: string;
  /** As it is printed on its row: a name with its capitals. */
  shown: string;
  isName: boolean;
}

function ignoredWords(lang: string): IgnoredWord[] {
  const names = correctionsOf(lang).names.map((name) => ({ key: normalizeWord(name, lang), shown: name, isName: true }));
  const words = Array.from(notForMe(lang), (word) => ({ key: word, shown: shownForm(lang, word), isName: false }));
  return [...names, ...words].sort((a, b) => a.shown.localeCompare(b.shown, lang));
}

function ignoreAgain(lang: string, { key, shown, isName }: IgnoredWord): void {
  if (!isName) ignoreInEveryForm(lang, [key]);
  else if (/\s/u.test(shown)) addNameRun(lang, shown);
  else addName(lang, shown, key);
}

/** The list. A word that is no longer ignored keeps its row until the list is left, so that the press can be taken back in the same place. */
export function IgnoredWords({ lang, search }: { lang: string; search: string }): JSX.Element {
  void notForMeVersion.value;
  const [words] = useState(() => ignoredWords(lang));
  const query = searchFold(search, lang);
  const inEveryForm = ignoredInEveryForm(lang);
  const found = words.filter((word) => searchFold(word.shown, lang).includes(query));
  if (found.length === 0) {
    return <div class="vb-empty" dir="ltr">{search.trim() ? `No words match “${search.trim()}” with these filters.` : 'No words match the current filters.'}</div>;
  }
  return (
    <ul class="vb-list vt-ignored-list">
      {found.map((word) => (
        <IgnoredWordRow key={`${word.isName} ${word.shown} ${word.key}`} word={word} lang={lang} ignored={(word.isName && isName(lang, word.shown, word.key)) || inEveryForm(word.key)} />
      ))}
    </ul>
  );
}

function IgnoredWordRow({ word, lang, ignored }: { word: IgnoredWord; lang: string; ignored: boolean }): JSX.Element {
  const { key, shown } = word;
  return (
    <li>
      {ignored ? (
        <span class="ignored-look" lang={lang}>{shown}</span>
      ) : (
        <LevelMark level={vocabulary.level(lang, key)} lang={lang}>{shown}</LevelMark>
      )}
      <button type="button" class="btn-secondary btn-small" dir="ltr" onClick={() => (ignored ? stopIgnoring(lang, shown, key) : ignoreAgain(lang, word))}>
        {ignored ? 'Stop ignoring' : 'Ignore'}
      </button>
    </li>
  );
}
