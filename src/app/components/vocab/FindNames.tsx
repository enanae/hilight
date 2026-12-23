import { percentText } from '../../../percent';
import { LiveRegion } from '../LiveRegion';
import type { JSX } from 'preact';
import type { Book } from '../../../types';
import { formatCount } from '../../format';
import { openCorrectionSettings } from '../../corrections';
import { canSuggestNames } from '../../names';
import { nameSearchOf, startNameSearch } from '../../name-search';

/**
 * "Find names in this book": runs the search here (the one Settings runs,
 * names.ts) and shows its progress; the names found are confirmed in Settings
 * → Word corrections, which the result opens. Without the Chinese word data
 * the search cannot run, and the button opens Settings, which says why.
 */
export function FindNames({ book, lang }: { book: Book; lang: string }): JSX.Element {
  const search = nameSearchOf(book, lang);
  // Shown as it runs; said (from a region there from the start of the search) when it starts and when it ends.
  const live = (text: string, said: string) => (
    <>
      <span class="vocab-names-status">{text}</span>
      <LiveRegion text={said} />
    </>
  );
  if (search.kind === 'running') return live(`Scanning the book for names… ${percentText(search.progress)}`, 'Scanning the book for names…');
  if (search.kind === 'done') {
    const n = search.names.length;
    if (n === 0) return live('HiLight found no likely names in this book.', 'HiLight found no likely names in this book.');
    return (
      <button type="button" class="vb-show-more vocab-find-names-btn" title="Check the names in Settings, under Language" onClick={openCorrectionSettings}>
        {`Check ${formatCount(n)} likely ${n === 1 ? 'name' : 'names'}`}
      </button>
    );
  }
  const runHere = canSuggestNames(lang);
  return (
    <button
      type="button"
      class="vb-show-more vocab-find-names-btn"
      title={runHere ? 'Scan this book for character and place names' : 'Open Settings, under Language, to look through this book for names'}
      onClick={() => (runHere ? startNameSearch(book, lang) : openCorrectionSettings())}
    >
      Find names in this book
    </button>
  );
}
