/**
 * Another word, as a button to its page: it wears its highlight where the reader has met or marked it, and answers a
 * hold and a click as in the book (PanelWord); else it is grey, as forms not seen yet are.
 */
import type { JSX } from 'preact';
import { UNKNOWN } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { PanelWord } from './PanelWord';

interface Props {
  word: string;
  language: string;
  /** The word is in the open book. */
  inBook?: boolean;
  /** The word whose page this is. */
  current?: boolean;
  onOpen(word: string): void;
}

export function WordLink({ word, language, inBook = false, current = false, onOpen }: Props): JSX.Element {
  const level = vocabulary.level(language, word);
  const open = (event?: Event) => {
    event?.stopPropagation();
    onOpen(word);
  };
  return (
    <button type="button" class={'vt-form-met vt-table-word' + (current ? ' vt-table-word-current' : '')} aria-label={`Open ${word}`} aria-current={current || undefined} onClick={open}>
      {inBook || level !== UNKNOWN ? (
        <PanelWord word={word} level={level} lang={language} onMeaning={open}>
          {word}
        </PanelWord>
      ) : (
        <span class="vt-form-unmet book-lang" lang={language}>
          {word}
        </span>
      )}
    </button>
  );
}
