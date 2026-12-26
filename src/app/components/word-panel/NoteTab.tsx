/**
 * A note's field (story R8), on a word's page in Vocabulary: an empty field, one tap and you type. It saves as you
 * type, under the word's dictionary form so every form of the word shows it. Enter (Done on a phone's keyboard) closes
 * the keyboard; Shift+Enter starts a new line.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { type DelayedSave, delayedSave } from '../../save-when-leaving';
import { OWN_WORDS } from '../../typing-help';

/** How long after the last key the note is saved (at once if the page is hidden or left before then). */
const SAVE_AFTER_MS = 400;

/**
 * The note's field, for a word or a phrase: `stored` is the note as kept, `save` keeps a new text (with the text it
 * replaces, for an undo). Key it by what the note is about: what was typed is kept when that changes.
 */
export function NoteBox({ stored, printed, line, save: keep, autoFocus = false }: { stored: string; printed: string; line: string; save(text: string, before: string): void; autoFocus?: boolean }) {
  const [draft, setDraft] = useState(stored);
  const saved = useRef(stored);
  // The latest way to keep it: a phrase not saved yet is saved by its first note.
  const keeper = useRef(keep);
  keeper.current = keep;
  // The stored note arrives after the first draw: shown, unless the reader has started typing.
  useEffect(() => {
    if (draft === saved.current) setDraft(stored);
    saved.current = stored;
  }, [stored]);

  const latest = useRef(draft);
  latest.current = draft;
  // What was typed waits for the keys to stop, and is saved at once if the page is hidden or left first.
  const later = useRef<DelayedSave | null>(null);
  later.current ??= delayedSave(() => save(latest.current), SAVE_AFTER_MS);
  const save = (text: string) => {
    later.current?.cancel();
    if (text === saved.current) return;
    const before = saved.current;
    saved.current = text;
    keeper.current(text, before);
  };
  // Whatever was typed is kept when the tab or the panel closes.
  useEffect(() => () => save(latest.current), []);

  // Shown whole: each tab's sheet fits its own content (Ane, 6 Dec), so the field and its line are not cut at the foot.
  return (
    <div class="note-tab" data-sheet-whole="">
      <textarea
        class="note-tab-field"
        rows={4}
        enterkeyhint="done"
        {...OWN_WORDS}
        aria-label={`Note about ${printed}`}
        // Opened by "Add a note" on the word page: one tap and you type.
        autoFocus={autoFocus}
        placeholder={`Write a note about ${printed}`}
        value={draft}
        onInput={(event) => {
          const text = event.currentTarget.value;
          setDraft(text);
          latest.current = text;
          later.current?.soon();
        }}
        onBlur={() => save(latest.current)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
          event.preventDefault();
          event.currentTarget.blur();
        }}
      />
      <p class="panel-small-line">{line}</p>
    </div>
  );
}
