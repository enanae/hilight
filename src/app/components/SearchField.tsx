import { LEARNED_WORD } from '../typing-help';
import { Icon } from './Icon';

interface Props {
  /** The place it stands in, as a class on the field itself. */
  class: string;
  /** What it searches, for a screen reader. */
  label: string;
  placeholder: string;
  search: string;
  onSearch: (text: string) => void;
  /** The language of the words searched, when it is one. */
  lang?: string;
}

/** The app's search field, with the same clear × on every device while it holds text (CS22). */
export function SearchField({ class: place, label, placeholder, search, onSearch, lang }: Props) {
  return (
    <div class="search-field">
      <Icon name="search" size={18} />
      <input type="search" class={place} lang={lang} {...LEARNED_WORD} enterKeyHint="search" placeholder={placeholder} aria-label={label} value={search} onInput={(event) => onSearch(event.currentTarget.value)} />
      {search && (
        <button
          type="button"
          class="search-field-clear"
          aria-label="Clear the search"
          title="Clear the search"
          onClick={(event) => {
            onSearch('');
            event.currentTarget.parentElement?.querySelector('input')?.focus();
          }}
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}
