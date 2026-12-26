/**
 * The word list's keys (story W2), taken before the page's shortcuts while Vocabulary is open: while nothing lies over
 * the list (the word card, a dialog, a menu) and focus is not in a field; from the search, ↓ goes into the list.
 */
import { useEffect, useRef } from 'preact/hooks';
import { escapeIsTaken } from '../../escape';
import { digitOf } from '../../popup-keys';
import { definition, modal } from '../../state';
import { listKeyAction, type ListAction, type ListView } from './list-keys';

interface ListKeys {
  /** What the list shows, as far as its keys need to know. */
  view: ListView;
  /** What is typed in the search. */
  search: string;
  clearSearch(): void;
  /** Do what the key asks; false when it cannot be done, so that the key goes on to the page. */
  act(action: ListAction): boolean;
}

/** Whether the key was the list's; it is then done. */
function takeKey(event: KeyboardEvent, { view, search, clearSearch, act }: ListKeys): boolean {
  const target = event.target instanceof Element ? event.target : null;
  if (definition.value || modal.value || target?.closest('.hl-popup, [role="menu"], select, textarea')) return false;
  if (target?.closest('[aria-haspopup]')) return false;
  // The words being selected, or their review, close before the list does.
  if (event.key === 'Escape' && escapeIsTaken()) return false;
  const inSearch = target?.matches('input') ?? false;
  // Escape in the search goes back one step, as everywhere else (R19): it clears what was typed, then leaves the
  // field; it closes Vocabulary only from the list.
  if (inSearch && event.key === 'Escape' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (search) clearSearch();
    else (target as HTMLInputElement).blur();
    return true;
  }
  if (inSearch && event.key !== 'ArrowDown') return false;
  // Enter on another button of the panel presses that button.
  if (event.key === 'Enter' && target?.closest('button, a') && !target.closest('.vb-row-btn')) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const action = listKeyAction(event.key, digitOf(event), view);
  return action ? act(action) : false;
}

/** Listen for the list's keys while `open`; the latest `keys` given are used. */
export function useListKeys(open: boolean, keys: ListKeys): void {
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!takeKey(event, latest.current)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);
}
