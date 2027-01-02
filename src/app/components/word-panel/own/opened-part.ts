/**
 * What a button of the reader's own word panel has opened: something to read, everything under "More about this word",
 * or the lists. One thing at a time on the panel and one under More, for the word they were opened at; the next word
 * begins with everything closed.
 */
import { signal } from '@preact/signals';
import type { AreaName } from '../../../../word-panel/panel';
import { part, type PartId } from '../../../../word-panel/parts';
import { shownPhrase } from '../../../definition-card';
import { definition } from '../../../state';

/** Where the open word or phrase stands on the page: the panel is about another one as soon as it is another place. */
const openAt = (): DOMRect | null => definition.value?.anchor ?? shownPhrase()?.anchorRect ?? null;

const NOTHING = { panel: null, more: null };

const opened = signal<Readonly<Record<AreaName, PartId | null>> & { at: DOMRect | null }>({ ...NOTHING, at: null });

/** A button for one of these shows something in the panel. The definition is shown in its own button's place. */
export const opensHere = (id: PartId): boolean => id === 'more' || id === 'lists' || (part(id).reads === true && id !== 'definition');

/** Whether its button is drawn as text with an arrow, without a shape of its own: a press shows something on the panel to read. */
export const isPlainButton = (id: PartId): boolean => opensHere(id) && id !== 'lists';

export function openedPart(area: AreaName): PartId | null {
  const now = opened.value;
  return now.at && now.at === openAt() ? now[area] : null;
}

/** Open the part in place of what was open there; pressed again, close it. More closes with all that is open under it. */
function togglePart(area: AreaName, id: PartId): void {
  const next = openedPart(area) === id ? null : id;
  opened.value = { at: openAt(), ...(area === 'panel' ? { panel: next, more: null } : { panel: openedPart('panel'), more: next }) };
}

/** For a press on its button, or for More on the top of the panel. */
export function pressPart(area: AreaName, id: PartId, { onHold }: { onHold(): void }): void {
  if (openedPart(area) !== id) onHold();
  togglePart(area, id);
}

/** More was opened only to arrange what is under it. */
let openedToEdit: DOMRect | null = null;

export function openMoreToEdit(): void {
  if (openedPart('panel') === 'more') return;
  togglePart('panel', 'more');
  openedToEdit = opened.value.at;
}

/** Closes More again if it was opened only for that. */
export function endOfEditing(): void {
  if (openedToEdit !== null && openedToEdit === opened.value.at) closeParts();
  openedToEdit = null;
}

export function closeParts(): void {
  opened.value = { ...NOTHING, at: null };
}
