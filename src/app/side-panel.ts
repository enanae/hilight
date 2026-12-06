/**
 * The word panel beside the columns of vertical text on a phone (story V1). While it is open, the footline's button
 * reads Close and closes it, where ⋯ was; the panel itself stops above the footline.
 */
import { effect, signal } from '@preact/signals';

/** A word's or a phrase's panel stands beside the columns now. */
export const sidePanelOpen = signal(false);

/**
 * A phone on its side (R18, product owner's pick, 6 Dec): the word card is pinned to one side of the screen, on the
 * reading hand's side, for as long as it is open, and the book's text makes room for it there (reading-screen.css),
 * so that stepping from word to word never moves the card or its buttons. Null while no card is pinned.
 */
export const cardBeside = signal<{ side: 'left' | 'right'; width: number } | null>(null);

/** The CSS properties the book's scroller reads for the room a pinned card takes (reading-screen.css). */
const ROOM_LEFT = '--hl-card-room-left';
const ROOM_RIGHT = '--hl-card-room-right';

effect(() => {
  const beside = cardBeside.value;
  const root = typeof document === 'undefined' ? null : document.documentElement;
  if (!root) return;
  root.style.setProperty(ROOM_LEFT, beside?.side === 'left' ? `${beside.width}px` : '0px');
  root.style.setProperty(ROOM_RIGHT, beside?.side === 'right' ? `${beside.width}px` : '0px');
});
