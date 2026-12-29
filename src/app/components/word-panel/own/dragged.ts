/** What the reader is dragging on the word panel now, or down to it from the list under Add. Drawn by Dragging.tsx. */
import { signal } from '@preact/signals';
import type { Box, Finger, Meant } from '../../../../word-panel/places';
import type { Look, PartId } from '../../../../word-panel/parts';

export interface Dragged {
  id: PartId;
  look: Look;
  /** A copy of it as it stood on the panel or in the list. */
  picture: HTMLElement;
  /** px. As large as it was, and where in it the finger holds it. */
  width: number;
  height: number;
  grip: Finger;
  finger: Finger;
  /** A thumb covers what is under it, and a mouse does not. */
  byMouse: boolean;
  /** The lines that have no room for it, as far as they are in sight. */
  full: readonly Box[];
  meant: Meant;
  /** Where the line for that place is now. */
  line: Box | null;
}

export const dragged = signal<Dragged | null>(null);

/** The finger has something loose on the panel, so what it does moves neither the panel nor the page. */
export const isGrasped = signal(false);
