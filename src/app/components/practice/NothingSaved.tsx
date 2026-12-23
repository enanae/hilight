/**
 * Practice before any word or phrase is saved in the language (story GT6): a drawing of word cards, one line, and
 * one button. With a book open the button goes back to it; without one it opens the language's starter book.
 */
import type { JSX } from 'preact';
import { reader } from '../../book-reader';
import { languageName } from '../../state';
import { openStarterBook, starterBook } from '../../starter-books';
import { EmptyPage } from '../EmptyPage';

interface Props {
  lang: string;
  onClose(): void;
}

export function NothingSaved({ lang, onClose }: Props): JSX.Element {
  const starter = reader.book.value ? null : starterBook(lang);
  const button = reader.book.value
    ? { label: 'Continue reading', onClick: onClose }
    : starter
      ? { label: 'Start with a book', onClick: () => (onClose(), void openStarterBook(starter)) }
      : null;
  return <EmptyPage drawing="practice" line={`${languageName(lang)} words you mark will show up here.`} button={button} />;
}
