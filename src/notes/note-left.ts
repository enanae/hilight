/**
 * A note typed in the very moment the page is left. Safari drops a save into a database that only begins then: on an
 * iPhone, a note was lost when HiLight was left less than 0.4 s after its last key (26 Dec 2026). localStorage is written
 * at once, so the note is put there too, and the next page that reads the notes of its language stores it: only if the
 * note is still what it was before, so that nothing written or removed since is undone.
 */
import { readStored, writeStored } from '../storage';

const NOTE_LEFT_KEY = 'hilight-note-left';

export interface NoteLeft {
  about: 'word' | 'phrase';
  language: string;
  /** The word the note is kept under, or the phrase's id. */
  key: string;
  /** The note as typed and as it was before; null for none. */
  text: string | null;
  before: string | null;
}

let isPageLeft = false;
if (typeof window !== 'undefined') {
  // Heard before the listeners that save what was typed (save-when-leaving.ts).
  window.addEventListener('pagehide', () => (isPageLeft = true), { capture: true });
  window.addEventListener('pageshow', () => (isPageLeft = false));
}

/**
 * Keep a note for the next page, if this one is being left. Returns it as kept, or null. Written while the page is on
 * screen, the note takes the place of one left before (the reader went Back to this page).
 */
export function leaveNote(note: NoteLeft): string | null {
  if (!isPageLeft) {
    if (noteLeft(note.about, note.language)?.key === note.key) settleNoteLeft();
    return null;
  }
  const kept = JSON.stringify(note);
  writeStored(NOTE_LEFT_KEY, kept);
  return kept;
}

/** What a page's note was left about, if one is not stored yet. */
export function whereNoteWasLeft(): Pick<NoteLeft, 'about' | 'language'> | null {
  const left = readNoteLeft();
  return left && !left.settled ? { about: left.about, language: left.language } : null;
}

/** The note a page left about a word or a phrase of this language, unless it is settled. */
export function noteLeft(about: NoteLeft['about'], language: string): NoteLeft | null {
  const left = readNoteLeft();
  return left && left.about === about && left.language === language && !left.settled ? left : null;
}

/** The note left is stored, or out of date: it is not looked at again. With `kept`, only if no other was left since. */
export function settleNoteLeft(kept?: string): void {
  if (kept !== undefined && readStored(NOTE_LEFT_KEY) !== kept) return;
  const left = readNoteLeft();
  if (left) writeStored(NOTE_LEFT_KEY, JSON.stringify({ ...left, settled: true }));
}

function readNoteLeft(): (NoteLeft & { settled?: true }) | null {
  try {
    const left = JSON.parse(readStored(NOTE_LEFT_KEY) ?? 'null') as NoteLeft | null;
    return left && typeof left.key === 'string' ? left : null;
  } catch {
    return null;
  }
}
