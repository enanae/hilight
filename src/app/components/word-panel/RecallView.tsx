/**
 * The panel's Recall view (story R7): a Learning word opens with its
 * definition covered. A few words from a sentence where the reader met it
 * before stand in its place, with where that was, and "Show definition" sits
 * where Translate the sentence is in Here, just above the tabs. Show turns the
 * first tab into Here.
 */
import type { Encounter } from '../../encounters';
import { showRecalled } from '../../panel-state';
import { language } from '../../state';
import { hintOver, type SentenceWindow } from './sentence-window';

export function RecallView(props: { word: string; printed: string; lastSeen: Encounter | null; onPage: SentenceWindow | null; book: string }) {
  const { word, printed, lastSeen, onPage, book } = props;
  const lang = language.value;
  const forms = [printed, word];
  const earlier = lastSeen ? hintOver(lastSeen.sentence, forms, lang) : null;
  // Not met before elsewhere (or the earlier sentence does not show the word): another sentence on this page with it.
  const hint = earlier ?? (onPage ? hintOver(onPage.sentence, [onPage.word], lang) : null);
  const where = earlier && lastSeen ? placeOf(lastSeen, book) : hint ? 'on this page' : null;
  return (
    <div class="here-view recall-view" data-sheet-whole="">
      {hint && (
        <p class="recall-hint book-lang" lang={lang} dir="auto">
          {hint.before}
          <mark class="here-word">{hint.word}</mark>
          {hint.after}
        </p>
      )}
      {where && <p class="here-where">Seen before, {where}</p>}
      <button type="button" class="panel-button recall-show" onClick={showRecalled}>
        Show definition
      </button>
    </div>
  );
}

/** Where the earlier sentence was: its chapter in this book, else the other book's title. */
function placeOf(met: Encounter, book: string): string {
  if (met.book === book) return met.chapter || 'earlier in this book';
  return met.book || 'in another book';
}
