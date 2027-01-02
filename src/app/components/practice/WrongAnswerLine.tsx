/**
 * The line over the answers once a wrong one is picked: the word it belongs to (“pocket” is bolsillo), or, where words
 * are picked, what the word is (cama is “bed”; vivía is a form of vivir, “to live”). It says it from the answer that was
 * pressed: with "You picked bolsillo (pocket)" readers who had pressed "pocket" did not know what was meant (28 Dec 2026).
 * Nothing is said of a word that nothing is known of on this device.
 */
import type { JSX } from 'preact';
import { shortened, type WordBehind } from '../../../practice/wrong-answer';
import { PatternWords } from '../vocab/PhraseName';

/**
 * The most letters of the definition: a definition that was picked can be read whole on its button, so the line keeps to
 * one row on the narrowest phone, where long answers leave the card no room to give; that of a word may take two.
 */
const MOST_LETTERS = { definition: 24, word: 40 } as const;

interface Props {
  behind: WordBehind | undefined;
  /** What was picked: a definition, or a word (or phrase). */
  picked: 'definition' | 'word';
  lang: string;
}

export function WrongAnswerLine({ behind, picked, lang }: Props): JSX.Element | null {
  if (!behind || !(behind.definition || behind.formOf)) return null;
  const definition = behind.definition && `“${shortened(behind.definition, MOST_LETTERS[picked])}”`;
  const word = <BookWord lang={lang}>{behind.pattern ? <PatternWords name={behind.word} /> : behind.word}</BookWord>;
  if (picked === 'definition') return <span class="practice-wrong-line">{definition} is {word}.</span>;
  if (!behind.formOf) return <span class="practice-wrong-line">{word} is {definition}.</span>;
  return (
    <span class="practice-wrong-line">
      {word} is a form of <BookWord lang={lang}>{behind.formOf}</BookWord>
      {definition && `, ${definition}`}.
    </span>
  );
}

/** A word of the language being learned inside an English sentence, kept apart so that Arabic does not turn the sentence round. */
function BookWord({ lang, children }: { lang: string; children: JSX.Element | string }): JSX.Element {
  return (
    <bdi class="book-lang" lang={lang}>
      {children}
    </bdi>
  );
}
