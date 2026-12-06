/**
 * Practice before any word or phrase is saved in the language: what fills it,
 * and one next step in the thumb zone, where Start sits once there are words.
 * With a book open the step is back to it; without one, the language's
 * starter book; without that, closing, which shows the start page behind.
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
  const next = reader.book.value
    ? { label: 'Back to the book', act: onClose }
    : starter
      ? { label: 'Start with a book', act: () => (onClose(), void openStarterBook(starter)) }
      : { label: 'Choose a book', act: onClose };
  return (
    <>
      <div class="practice-nothing">
        <p class="practice-nothing-title">No saved words yet in {languageName(lang)}.</p>
        <p class="practice-note">
          While you read, {howToMarkAWord()}. Words you are learning come here to practise.
        </p>
      </div>
      <div class="practice-actions">
        <button type="button" class="btn-secondary practice-onward" onClick={next.act}>
          {next.label}
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </div>
    </>
  );
}
