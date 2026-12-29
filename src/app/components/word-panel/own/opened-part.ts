/**
 * What a button of the reader's own word panel has opened: something to read, everything under "More about this word",
 * or the lists. One thing at a time on the panel and one under More, for the word they were opened at; the next word
 * begins with everything closed.
 */
import { signal } from '@preact/signals';
import type { AreaName } from '../../../../word-panel/panel';
import { part, type PartId } from '../../../../word-panel/parts';
import { definition } from '../../../state';

const NOTHING = { panel: null, more: null };

const opened = signal<Readonly<Record<AreaName, PartId | null>> & { at: DOMRect | null }>({ ...NOTHING, at: null });

/** A button for one of these shows something in the panel. The definition is shown in its own button's place. */
export const opensHere = (id: PartId): boolean => id === 'more' || id === 'lists' || (part(id).reads === true && id !== 'definition');

export function openedPart(area: AreaName): PartId | null {
  const now = opened.value;
  return now.at && now.at === definition.value?.anchor ? now[area] : null;
}

/** Open the part in place of what was open there; pressed again, close it. More closes with all that is open under it. */
export function togglePart(area: AreaName, id: PartId): void {
  const next = openedPart(area) === id ? null : id;
  opened.value = { at: definition.value?.anchor ?? null, ...(area === 'panel' ? { panel: next, more: null } : { panel: openedPart('panel'), more: next }) };
}

export function closeParts(): void {
  opened.value = { ...NOTHING, at: null };
}
