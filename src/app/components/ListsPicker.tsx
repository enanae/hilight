/**
 * Add to your lists (story TP2, mockup S1): each of the reader's lists with a tick, and "+ New list". A tick saves at
 * once, with no Done button; the picker closes with the button that opened it, Escape or Back. Used by the low word
 * panel's Lists button and on the Vocabulary word page (TP3).
 *
 * `item` is what goes on a list: a word's key (vocabulary.levelWord) or a phrase's practice item.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { createList, LIST_NAME_MAX, listsOf, listsVersion, setOnList, wordLists } from '../../vocab/word-lists';
import { OWN_WORDS } from '../typing-help';

interface Props {
  lang: string;
  item: string;
  /** Called after the picker's height changed, for a sheet that sizes to what it holds. */
  onResize?: () => void;
  /** Escape: close the picker (and only the picker). */
  onClose?: () => void;
}

export function ListsPicker({ lang, item, onResize, onClose }: Props): JSX.Element {
  void listsVersion.value;
  const lists = wordLists(lang);
  const on = listsOf(lang, item);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => onResize?.(), [naming, lists.length]);
  useEffect(() => {
    if (naming) field.current?.focus({ preventScroll: true });
  }, [naming]);

  function addList(): void {
    if (!createList(lang, name, [item])) return;
    setName('');
    setNaming(false);
  }

  return (
    <div
      class="lists-picker"
      role="group"
      aria-labelledby="lists-picker-title"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !onClose) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <p class="lists-picker-title" id="lists-picker-title">
        Add to your lists
      </p>
      {lists.length > 0 && (
        <ul class="lists-picker-rows">
          {lists.map((list) => (
            <li key={list.id}>
              <button type="button" class="lists-picker-row" role="checkbox" aria-checked={on.has(list.id)} onClick={() => setOnList(lang, list.id, item, !on.has(list.id))}>
                <span class="lists-picker-name">{list.name}</span>
                <span class={on.has(list.id) ? 'tick-box on' : 'tick-box'} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {naming ? (
        <form
          class="lists-picker-new"
          onSubmit={(event) => {
            event.preventDefault();
            addList();
          }}
        >
          <input
            ref={field}
            class="lists-picker-field"
            type="text"
            {...OWN_WORDS}
            aria-label="Name of the new list"
            placeholder="Name of the new list"
            maxLength={LIST_NAME_MAX}
            value={name}
            onInput={(event) => setName(event.currentTarget.value)}
          />
          <button type="submit" class="btn btn-secondary lists-picker-add" disabled={name.trim() === ''}>
            Add
          </button>
        </form>
      ) : (
        <button type="button" class="btn btn-secondary lists-picker-new-button" onClick={() => setNaming(true)}>
          + New list
        </button>
      )}
    </div>
  );
}
