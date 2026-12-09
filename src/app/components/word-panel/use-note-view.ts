import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

export interface NoteView {
  /** Whether the note view is open for the word or phrase shown now. */
  noting: boolean;
  /** Open or close the note view; `discard` (its Back, or Escape) throws away what was written. */
  openNote: (on: boolean, discard?: boolean) => void;
  /** Read by the note editor when it closes: whether to throw away what was written. */
  discardNote: RefObject<boolean>;
}

/**
 * The note view of the word panel, open for one word or phrase (its anchor) at a time. Escape while it is open goes
 * back, captured before the shortcuts (shortcuts.ts), which would close the panel.
 */
export function useNoteView(anchor: DOMRect | null): NoteView {
  const [noteFor, setNoteFor] = useState<DOMRect | null>(null);
  const discardNote = useRef(false);
  const noting = anchor !== null && noteFor === anchor;
  const openNote = (on: boolean, discard = false) => {
    if (!anchor) return;
    discardNote.current = discard;
    setNoteFor(on ? anchor : null);
  };
  useEffect(() => {
    if (!noting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return;
      event.stopPropagation();
      event.preventDefault();
      openNote(false, true);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [noting]);
  return { noting, openNote, discardNote };
}
