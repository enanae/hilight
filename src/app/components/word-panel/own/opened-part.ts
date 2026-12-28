/**
 * What a button of the reader's own word panel has opened: information, everything that has no place on the panel, or
 * the lists. One thing at a time, for the word it was opened at; the next word begins with everything closed.
 */
import { signal } from '@preact/signals';
import type { ButtonId, InfoId } from '../../../../word-panel/arrangement';
import { definition } from '../../../state';

export type OpenedPart = InfoId | 'more' | 'list';

const opened = signal<{ part: OpenedPart; at: DOMRect } | null>(null);

export const opensAPart = (id: ButtonId): id is OpenedPart => id === 'sentence' || id === 'definitions' || id === 'times' || id === 'more' || id === 'list';

export function openedPart(): OpenedPart | null {
  const now = opened.value;
  return now && now.at === definition.value?.anchor ? now.part : null;
}

/** Open the part in place of what was open; pressed again, close it. */
export function togglePart(part: OpenedPart): void {
  const at = definition.value?.anchor;
  opened.value = at && openedPart() !== part ? { part, at } : null;
}

export function closePart(): void {
  opened.value = null;
}
