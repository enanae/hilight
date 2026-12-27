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
import { useBackCloses } from '../back-closes';
import { useEscapeCloses } from '../escape';
import { OWN_WORDS } from '../typing-help';
import { ListWords } from './ListWords';

interface Props {
  lang: string;
  item: string;
  /**
   * On the word's page in Vocabulary: named as the button that opens it there, and each list shows its words. In the word
   * panel the rows stay one line each, so that no more of the book is covered (Ane, 27 Dec).
   */
  onWordPage?: boolean;
  /** Called after the picker's height changed, for a sheet that sizes to what it holds. */
  onResize?: () => void;
  /** Escape and the phone's Back: close the picker (and only the picker). */
  onClose: () => void;
}

export function ListsPicker({ lang, item, onWordPage = false, onResize, onClose }: Props): JSX.Element {
  void listsVersion.value;
  const lists = wordLists(lang);
  const on = listsOf(lang, item);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useBackCloses(true, onClose);
  useEscapeCloses(true, onClose);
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
    >
      <p class="lists-picker-title" id="lists-picker-title">
        {onWordPage ? 'Add to a list' : 'Add to your lists'}
      </p>
      {lists.length > 0 && (
        <ul class="lists-picker-rows">
          {lists.map((list) => (
            <li key={list.id}>
              <button type="button" class="lists-picker-row" role="checkbox" aria-checked={on.has(list.id)} onClick={() => setOnList(lang, list.id, item, !on.has(list.id))}>
                <span class="lists-picker-list">
                  <span class="lists-picker-name">{list.name}</span>
                  {onWordPage && <ListWords lang={lang} list={list} />}
                </span>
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
