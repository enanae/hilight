/** What is open beside the word panel while the reader edits it. One thing at a time. */
import { signal } from '@preact/signals';
import { asSheet } from '../../popup-place';
import type { Panel } from '../../../../word-panel/panel';
import type { PartId } from '../../../../word-panel/parts';

export type ListName = 'add' | 'choices' | 'name';

export type OpenInEditor =
  /** What can be added, the panels to choose between, or the name of the one in use. `said`: what was just done, until something else is. */
  | { list: ListName; said?: string }
  /** The settings of one part. `removedFrom`: the panel from before the part was removed in them, which can still be taken back there. */
  | { part: PartId; removedFrom?: Panel };

export const openInEditor = signal<OpenInEditor | null>(null);

export const chosenPart = (): PartId | null => {
  const open = openInEditor.value;
  return open && 'part' in open ? open.part : null;
};

/** Open the settings of a part in place of what is open; null closes settings that are open, and leaves a list as it is. */
export function choosePart(id: PartId | null): void {
  if (id !== chosenPart()) openInEditor.value = id ? { part: id } : atRest();
}

/** On a laptop there is room for the list beside the panel (Ane, 29 Dec 2026: "add should be open from the start"). */
export const atRest = (): OpenInEditor | null => (asSheet() ? null : { list: 'add' });
