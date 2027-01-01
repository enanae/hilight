/**
 * Escape closes one thing at a time, the last one opened. Everything that lies over another thing and closes on Escape
 * joins the one list here, so that a press never reaches what is under it as well: before, each place listened by
 * itself, and two of them open at once both closed. The places that fill the screen (Modal.tsx, the side panels, the
 * word panel) take Escape in the shortcuts (shortcuts.ts), once nothing here is open.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';

interface Layer {
  close(): void;
}

/** What is open, oldest first. */
const layers: Layer[] = [];

function onKeyDown(event: KeyboardEvent): void {
  const top = layers.at(-1);
  if (event.key !== 'Escape' || !top) return;
  event.preventDefault();
  event.stopPropagation();
  // Held down, Escape would close one layer after another.
  if (!event.repeat) top.close();
}

function openLayer(layer: Layer): void {
  // Captured before the shortcut handler and before what has the focus.
  if (layers.length === 0) window.addEventListener('keydown', onKeyDown, true);
  layers.push(layer);
}

function closeLayer(layer: Layer): void {
  layers.splice(layers.indexOf(layer), 1);
  if (layers.length === 0) window.removeEventListener('keydown', onKeyDown, true);
}

/** Whether something open takes the next Escape: for a listener that would otherwise take it first (use-list-keys.ts). */
export const escapeIsTaken = (): boolean => layers.length > 0;

/** While `open`, Escape calls `close`, unless something opened later takes it first (`close` is read at each press). */
export function useEscapeCloses(open: boolean, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  // From when it is there to be seen: listening only after the browser had drawn it, a press in between did nothing.
  useLayoutEffect(() => {
    if (!open) return;
    const layer: Layer = { close: () => latest.current() };
    openLayer(layer);
    return () => closeLayer(layer);
  }, [open]);
}
