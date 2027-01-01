/**
 * "Reset or delete" (Settings, Data): setting many words back to Unknown (story VT11), or deleting everything (R16 D3).
 * Each asks on a page of its own, which says what goes, what stays and how to undo it, with the way out first.
 */
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { deviceNoun } from '../../../device-kind';
import { KEEP_CHANGES_DAYS } from '../../../vocab/changes';
import { savedWordCount } from '../../../vocab/word-count';
import { backupNotes } from '../../backup-settings';
import { backupHolds, lastBackupLine, useNoteCount } from '../../backup-status';
import { countsText, copySavedVersion, lastCopySaved, savedChanges } from '../../backup-tally';
import { titleOf } from '../../book-titles';
import { reader } from '../../book-reader';
import { countToForget, forgetRow, forgetWords, type WordsToForget } from '../../forget-words';
import { formatCount, joinAnd } from '../../format';
import type { SettingsPage } from '../../settings-book';
import { refreshShelf, shelf } from '../../shelf';
import { bookSplitting, language, languageName, levels, messageAt } from '../../state';
import { whileWorking } from '../../while-working';
import { totalWords, useWordsByLanguage } from '../../words-by-language';
import { PlacedMessage } from '../PlacedMessage';
import { useBookScan } from '../vocab/use-book-scan';
import { backUp } from './BackupPages';
import { CannotUndo, DeleteButton } from '../DeleteButton';
import { CardSection, FactRow, QuestionFact } from './parts';
import { WaitWords } from '../WaitWords';

interface GoesTo {
  onGo(page: SettingsPage): void;
}

const wordsText = (n: number): string => `${formatCount(n)} ${n === 1 ? 'word' : 'words'}`;

/** What the question on the next page is about: the words in the open book, or all of a language's. */
const asked = signal<{ language: string } | 'book'>('book');

/** The title of the question's page. */
export function resetWordsTitle(): string {
  return asked.value === 'book' ? 'Words in this book' : allWordsLabel(asked.value.language);
}

const allWordsLabel = (code: string): string => `All ${languageName(code)} words`;

/** The words in the open book that have a level; null with no book open, and `count` null while the book is read. */
function useWordsInBook(): { title: string; what: WordsToForget | null; count: number | null } | null {
  const book = reader.book.value;
  const code = language.value;
  const read = useBookScan(true, book, code, bookSplitting.value)?.index ?? null;
  if (!book) return null;
  const what = read && { language: code, inBook: { book, words: read.words } };
  return { title: titleOf(book), what, count: what && countToForget(what) };
}

/** Whether the language's row says what its reset did: it stays for the message and its Undo, though its words are gone. */
function resetSaid(code: string): boolean {
  const { place, key } = forgetRow(code, false);
  return messageAt(place, key) !== null;
}

export function ResetPage({ onGo }: GoesTo): JSX.Element {
  const languages = useWordsByLanguage(true, resetSaid);
  const inBook = useWordsInBook();
  const ask = (what: { language: string } | 'book') => {
    asked.value = what;
    onGo('reset-words');
  };
  return (
    <div class="book-page-body settings-rows">
      <CardSection title="Set words back to Unknown">
        {inBook && (
          <ResetRow row={forgetRow(language.value, true)} label="Words in this book" hint={inBook.title} count={inBook.count} onAsk={() => ask('book')} />
        )}
        {languages?.map(({ language: code, count }) => (
          <ResetRow key={code} row={forgetRow(code, false)} label={allWordsLabel(code)} count={count} onAsk={() => ask({ language: code })} />
        ))}
      </CardSection>
      <div class="card-section-card">
        <FactRow label={<span class="danger-text">Delete everything</span>} hint="Words, notes, books and settings" onClick={() => onGo('delete-everything')} />
      </div>
    </div>
  );
}

/** Words that can be set back, with how many there are; what a reset did is said over its row. None: nothing to press. */
function ResetRow({ row, label, hint, count, onAsk }: { row: { place: 'data'; key: string }; label: string; hint?: string; count: number | null; onAsk(): void }): JSX.Element {
  return (
    <div class="reset-row">
      <PlacedMessage place={row.place} itemKey={row.key} class="data-row-message" />
      <FactRow label={label} hint={hint} value={count === null ? '' : formatCount(count)} onClick={count === 0 ? undefined : onAsk} />
    </div>
  );
}

export function ResetWordsPage({ onGo }: GoesTo): JSX.Element {
  const inBook = useWordsInBook();
  const about = asked.value;
  const code = about === 'book' ? language.value : about.language;
  const what: WordsToForget | null = about === 'book' ? (inBook?.what ?? null) : { language: code };
  const total = savedWordCount(code, levels.value).total;
  const others = useWordsByLanguage()?.some((other) => other.language !== code && other.count > 0) ?? false;
  const count = about === 'book' ? (inBook?.count ?? null) : total;
  const where = about === 'book' ? `in “${inBook?.title ?? ''}”` : `in ${languageName(code)}`;
  const reset = () => {
    onGo('reset');
    if (what) void forgetWords(what);
  };
  return (
    <div class="book-page-body settings-rows">
      <div class="card-section-card">
        <div class="settings-row-block question-block">
          <p class="question-title" role="status">
            {count === null ? <WaitWords>Counting the words in this book…</WaitWords> : count === 0 ? `You have no words with a level ${where}.` : `Set ${wordsText(count)} ${where} back to Unknown?`}
          </p>
          {about === 'book' && count !== null && count > 0 && <p class="block-text">{sameLevelEverywhere(count, total, languageName(code))}</p>}
          {count !== 0 && (
            <>
              <QuestionFact icon="check">{others ? 'Your books and notes stay, and so do your words in other languages.' : 'Your books and notes stay.'}</QuestionFact>
              <QuestionFact icon="undo">{`You can undo this for ${KEEP_CHANGES_DAYS} days, in Settings, under Data: “Undo recent changes”.`}</QuestionFact>
            </>
          )}
          <div class="question-buttons">
            <button type="button" class="btn btn-secondary" onClick={() => onGo('reset')}>
              Keep my words
            </button>
            {count !== 0 && (
              <DeleteButton key={String(count === null)} disabled={count === null} onClick={reset}>
                {count === null ? 'Set to Unknown' : `Set ${wordsText(count)} to Unknown`}
              </DeleteButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The share of a language's words from which "the words in this book" are nearly all of them. */
const NEARLY_ALL = 0.8;

/** Why a reset of one book reaches further: readers took it to be about that book alone (interviews, 25 Dec 2026). */
function sameLevelEverywhere(count: number, total: number, name: string): string {
  const because = 'a word has the same level in every book';
  return count >= total * NEARLY_ALL && total > 1
    ? `That is nearly all of your ${formatCount(total)} ${name} words, because ${because}.`
    : `They are set to Unknown in your other ${name} books too, because ${because}.`;
}

export function DeleteEverythingPage({ onGo }: GoesTo): JSX.Element {
  useEffect(refreshShelf, []);
  // Read again when a backup is made from here.
  void copySavedVersion.value;
  const languages = useWordsByLanguage();
  const notes = useNoteCount();
  const words = languages && totalWords(languages);
  const books = shelf.value.length;
  const things = [
    ...(words ? [wordsText(words)] : []),
    ...(notes ? [`${formatCount(notes)} ${notes === 1 ? 'note' : 'notes'}`] : []),
    ...(books ? [`${formatCount(books)} ${books === 1 ? 'book' : 'books'}`] : []),
    'reading log',
    'settings',
  ];
  return (
    <div class="book-page-body settings-rows">
      <div class="card-section-card">
        <div class="settings-row-block question-block">
          <p class="question-title">{`Delete everything in HiLight on this ${deviceNoun()}?`}</p>
          <p class="block-text">
            {`Your ${joinAnd(things)} will be deleted. `}
            <CannotUndo />
          </p>
          <QuestionFact icon="copies">{lastBackupText(words, notes)}</QuestionFact>
          <div class="question-buttons">
            <button type="button" class="btn btn-secondary" onClick={backUp('delete-everything')}>
              Back up first
            </button>
            <button type="button" class="btn btn-secondary" onClick={() => onGo('reset')}>
              Keep everything
            </button>
            <DeleteButton onClick={whileWorking(() => import('../../../delete-everything').then((m) => m.askToDeleteEverything()))}>Delete everything</DeleteButton>
          </div>
          {/* Under the buttons, so that none moves from under the finger when the message comes. */}
          <PlacedMessage place="data" itemKey="delete-everything" class="data-row-message" />
        </div>
      </div>
    </div>
  );
}

/** What a backup would give back: nothing without one, else all but what changed since, and notes only where they are included. */
function lastBackupText(words: number | null, notes: number | null): string {
  const line = lastBackupLine();
  if (lastCopySaved() === undefined) return words === 0 ? line : 'You have not backed up yet, so you could not get anything back.';
  const changed = countsText(savedChanges());
  const lost = changed === '' ? `You can restore your ${backupHolds(notes)} from it.` : `The changes to ${changed} since then would be lost.`;
  const leftOut = notes && !backupNotes.value ? ' Your notes are not included in backups now.' : '';
  return `${line} ${lost}${leftOut}`;
}
