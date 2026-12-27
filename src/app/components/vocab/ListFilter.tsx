/**
 * The reader's lists in Vocabulary (story TP3): the Lists button beside the level row opens a menu of the lists, and
 * picking one shows only its words (the line over the list says so, with Show all). No list shows a count of words
 * waiting to be practised. Renaming or deleting the list shown is in ⋯ and is done on a line over the list
 * (ListEditLine): deleting asks first and never changes a word's level (TP1).
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { LIST_NAME_MAX, type WordList } from '../../../vocab/word-lists';
import { ActionMenu } from '../ActionMenu';
import { CannotUndo, DeleteButton } from '../DeleteButton';
import { OWN_WORDS } from '../../typing-help';

export function ListFilter({ lists, shown, onShow }: { lists: readonly WordList[]; shown: string | null; onShow(id: string | null): void }): JSX.Element | null {
  if (lists.length === 0) return null;
  return (
    <ActionMenu
      name="Show a list"
      icon="lists"
      class="vt-lists-button"
      pressed={shown !== null}
      actions={[
        ...lists.map((list) => ({ label: list.name, icon: 'lists' as const, run: () => onShow(list.id) })),
        ...(shown !== null ? [{ label: 'All words', icon: 'vocabulary' as const, run: () => onShow(null) }] : []),
      ]}
    />
  );
}

export function ListEditLine(props: { list: WordList; edit: 'rename' | 'delete'; onRename(name: string): void; onDelete(): void; onCancel(): void }): JSX.Element {
  const { list, edit } = props;
  const [name, setName] = useState(list.name);
  const field = useRef<HTMLInputElement>(null);
  const line = useRef<HTMLDivElement & HTMLFormElement>(null);
  useEffect(() => field.current?.select(), []);
  // On a phone on its side the line is drawn below the screen, and pressing Rename or Delete seemed to do nothing.
  useLayoutEffect(() => line.current?.scrollIntoView?.({ block: 'nearest' }), []);
  if (edit === 'delete') {
    return (
      <div ref={line} class="vt-showing vt-list-edit" role="group" aria-label="Delete this list">
        <span>
          Delete the list <b>{list.name}</b>? The words in it stay at the same levels. <CannotUndo />
        </span>
        <button type="button" class="btn btn-secondary btn-small" onClick={props.onCancel}>
          Keep it
        </button>
        <DeleteButton small onClick={props.onDelete}>
          Delete
        </DeleteButton>
      </div>
    );
  }
  return (
    <form
      ref={line}
      class="vt-showing vt-list-edit"
      onSubmit={(event) => {
        event.preventDefault();
        props.onRename(name);
      }}
    >
      <input ref={field} class="lists-picker-field" type="text" {...OWN_WORDS} aria-label="Name of the list" maxLength={LIST_NAME_MAX} value={name} onInput={(event) => setName(event.currentTarget.value)} />
      <button type="submit" class="btn btn-secondary btn-small" disabled={name.trim() === ''}>
        Save
      </button>
      <button type="button" class="btn btn-secondary btn-small" onClick={props.onCancel}>
        Cancel
      </button>
    </form>
  );
}
