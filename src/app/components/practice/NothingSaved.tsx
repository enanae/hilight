/**
 * Practice before any word or phrase is saved in the language: what fills it,
 * and, without a book open, the language's starter book in the thumb zone,
 * where Start sits once there are words. Back to the book, or to the start
 * page, is the frame's Close.
 */
import type { JSX } from 'preact';
import { reader } from '../../actions';
import { Icon } from '../Icon';
import { languageName } from '../../state';
import { openStarterBook, starterBook } from '../../starter-books';
import { howToMarkAWord } from '../../gesture-scheme';

interface Props {
  lang: string;
  onClose(): void;
}

export function NothingSaved({ lang, onClose }: Props): JSX.Element {
  const starter = reader.book.value ? null : starterBook(lang);
  // Back to the book or the start page is the frame's Close (round E, CF9): only a starter book is a step of its own.
  const next = !reader.book.value && starter ? { label: 'Start with a book', act: () => (onClose(), void openStarterBook(starter)) } : null;
  return (
    <>
      <div class="practice-nothing">
        <p class="practice-nothing-title">No saved words yet in {languageName(lang)}.</p>
        <p class="practice-note">
          While you read, {howToMarkAWord()}. Words you are learning come here to practise.
        </p>
      </div>
      {next && (
        <div class="practice-actions">
          <button type="button" class="btn-secondary practice-onward" onClick={next.act}>
            {next.label}
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </div>
      )}
    </>
  );
}
