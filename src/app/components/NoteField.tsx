/**
 * A note on a word or a phrase, in the scrolling part of the popup or the
 * phrase's sheet, under the definition or the translation: one quiet "Add a
 * note" link when there is none, the note with "Edit note" when there is one,
 * and in their place, while writing, a field with Save and Cancel. Keys typed
 * into the field reach only the field (shortcuts.ts leaves text fields alone;
 * Escape is taken here so that it cancels instead of closing the popup). The
 * field is in a form, which the popup scrolls into view when a phone's
 * keyboard takes part of the screen (DefinitionPopup.tsx, revealFocus).
 * Placeholder text throughout, for the writer.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { NOTE_MAX } from '../../notes/store';

export function NoteField({
  text,
  resetKey,
  onSave,
  onResize,
}: {
  /** The note shown, or null. */
  text: string | null;
  /** The word or phrase written about: another one closes the field. */
  resetKey: unknown;
  /** Store the text (empty removes the note). */
  onSave(text: string): void;
  /** The popup places itself again when the note's room changes. */
  onResize?(): void;
}) {
  const id = useId();
  const [editingFor, setEditingFor] = useState<unknown>(null);
  const editing = editingFor !== null && editingFor === resetKey;
  const [draft, setDraft] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const link = useRef<HTMLButtonElement>(null);
  /** Set when the field closes while it has the focus: the focus goes to the link in its place, not to the popup. */
  const refocus = useRef(false);
  const awaitingText = useRef(false);
  /** The draft not saved yet, kept when the reader leaves the word while writing. */
  const pending = useRef<{ draft: string; save(text: string): void } | null>(null);

  const open = () => {
    setDraft(text ?? '');
    setEditingFor(resetKey);
  };
  const close = () => {
    pending.current = null;
    refocus.current = field.current !== null && document.activeElement === field.current;
    setEditingFor(null);
  };
  const save = () => {
    const value = field.current?.value ?? draft;
    close();
    if (value.trim() !== (text ?? '').trim()) onSave(value);
  };

  useEffect(() => {
    pending.current = editing ? { draft, save: onSave } : null;
  });
  // Moving on to another word (Next, a tap on the page) while writing keeps what was written.
  useEffect(
    () => () => {
      const left = pending.current;
      pending.current = null;
      if (left && left.draft.trim() !== '') left.save(left.draft);
    },
    [resetKey],
  );

  useLayoutEffect(() => {
    onResize?.();
    if (!editing) {
      if (refocus.current) link.current?.focus({ preventScroll: true });
      // The text saved arrives a moment later and puts "Edit note" in the place of "Add a note": the focus follows it there.
      awaitingText.current = refocus.current;
      refocus.current = false;
      return;
    }
    field.current?.focus({ preventScroll: true });
    // At the end of the text, and in view inside the scrolling part.
    const length = field.current?.value.length ?? 0;
    field.current?.setSelectionRange(length, length);
    form.current?.scrollIntoView?.({ block: 'nearest' });
  }, [editing]);
  useLayoutEffect(() => {
    if (awaitingText.current && !editing) {
      link.current?.focus({ preventScroll: true });
      link.current?.scrollIntoView?.({ block: 'nearest' });
    }
    awaitingText.current = false;
    onResize?.();
  }, [text]);

  if (editing) {
    return (
      <form
        ref={form}
        class="hl-note hl-note-form"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <label class="hl-popup-phonetic hl-note-label" for={id}>
          Note
        </label>
        <textarea
          ref={field}
          id={id}
          class="hl-note-input"
          rows={2}
          maxLength={NOTE_MAX}
          dir="auto"
          enterkeyhint="done"
          placeholder="Your note"
          value={draft}
          onInput={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              // Not passed on: Escape here cancels the note, not the popup.
              event.preventDefault();
              event.stopPropagation();
              close();
            } else if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
              event.preventDefault();
              save();
            }
          }}
        />
        <div class="hl-note-actions">
          <button type="submit" class="btn-secondary hl-note-save">
            Save
          </button>
          <button type="button" class="popup-link hl-note-cancel" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    );
  }
  if (text) {
    return (
      <div class="hl-note">
        <div class="hl-popup-phonetic hl-note-label">Note</div>
        <p class="hl-note-text" dir="auto">
          {text}
        </p>
        <button ref={link} type="button" class="popup-link hl-note-edit" onClick={open}>
          Edit note
        </button>
      </div>
    );
  }
  return (
    <button ref={link} type="button" class="popup-link hl-note-add" onClick={open}>
      Add a note
    </button>
  );
}
