import { formatCount } from '../../format';
import { Icon } from '../Icon';

type Kind = 'words' | 'phrases';

/** Words / Phrases, beside Vocabulary's title. */
export function KindRow({ kind, covered, onPick }: { kind: Kind; covered: boolean; onPick: (kind: Kind) => void }) {
  return (
    <div class="place-tabs place-tabs-sideways vt-kind" role="group" aria-label="Show" inert={covered}>
      {(['words', 'phrases'] as const).map((value) => (
        <button key={value} type="button" class="place-tab" aria-pressed={kind === value} onClick={() => kind !== value && onPick(value)}>
          <Icon name={value === 'words' ? 'tab-word' : 'tab-phrase'} size={22} />
          {/* The bold width is kept for both, so that the other button does not move when one is picked (design rule 2). */}
          <span class="vt-kind-label" data-label={value === 'words' ? 'Words' : 'Phrases'}>
            {value === 'words' ? 'Words' : 'Phrases'}
          </span>
        </button>
      ))}
    </div>
  );
}

/** While choosing several words (VT8): how many are chosen, Select all (not while reviewing them) and Cancel. */
export function ChooseBar({ count, reviewing, covered, onSelectAll, onCancel }: { count: number; reviewing: boolean; covered: boolean; onSelectAll: () => void; onCancel: () => void }) {
  return (
    <div class="vt-top vt-bar vt-choose-bar" inert={covered || reviewing}>
      <p class="vt-chosen-count" aria-live="polite">
        <b>{reviewing ? `${formatCount(count)} ${count === 1 ? 'word' : 'words'} selected` : `${formatCount(count)} selected`}</b>
      </p>
      {!reviewing && (
        <button type="button" class="btn btn-secondary btn-small" onClick={onSelectAll}>
          Select all
        </button>
      )}
      <button type="button" class="btn btn-secondary btn-small" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

/** Vocabulary's search field, with the same clear × on every device while it holds text (CS22). */
export function SearchField({ search, hint, phrases, onSearch }: { search: string; hint: string; phrases: boolean; onSearch: (text: string) => void }) {
  return (
    <div class="vocab-search-field">
      <Icon name="search" size={18} />
      <input
        type="search"
        class="vocab-search input-full"
        // Arabic typed here runs and lines up from the right (R23 youssef-15), as in every field a reader types book words in.
        dir="auto"
        placeholder={hint}
        aria-label={phrases ? 'Search phrases' : 'Search words'}
        value={search}
        onInput={(e) => onSearch(e.currentTarget.value)}
      />
      {search && (
        <button
          type="button"
          class="vocab-search-clear"
          aria-label="Clear the search"
          title="Clear the search"
          onClick={(e) => {
            onSearch('');
            (e.currentTarget.parentElement?.querySelector('input') as HTMLInputElement | null)?.focus();
          }}
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}
