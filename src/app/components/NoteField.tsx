/**
 * A note on a word or a phrase. In the scrolling part of the popup or the
 * phrase's sheet: the note, if there is one (NoteShown), with "Edit note" or
 * "Add a note" where the popup offers them. Writing happens in a view of its
 * own that replaces the popup's body, as the Fix tab does (NoteEditor,
 * placed by DefinitionPopup.tsx): the field, growing with the text, with Save
 * and Cancel, and nothing else, so that a phone's keyboard leaves room for all
 * of it. Keys typed into the field reach only the field (shortcuts.ts leaves
 * text fields alone; Escape is taken here so that it cancels instead of
 * closing the popup). On a phone Enter starts a new line (Save is the button);
 * with a keyboard and mouse Enter saves and Shift+Enter starts a new line.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { NOTE_MAX } from '../../notes/store';
import { PHONE_MAX_WIDTH } from '../../screen-size';
import { OWN_WORDS } from '../typing-help';
import { visibleHeight } from '../visible-area';

/** The note under a definition or a translation; `onEdit`, when given, offers "Edit note", or "Add a note" when there is none. */
export function NoteShown({ text, onEdit }: { text: string | null; onEdit?: () => void }) {
  if (text) {
    return (
      <div class="hl-note">
        <div class="hl-popup-phonetic hl-note-label">Note</div>
        <p class="hl-note-text" dir="auto">
          {text}
        </p>
        {onEdit && (
          <button type="button" class="btn btn-secondary btn-small hl-note-edit" onClick={onEdit}>
            Edit note
          </button>
        )}
      </div>
    );
  }
  if (!onEdit) return null;
  return (
    <button type="button" class="btn btn-secondary btn-small hl-note-add" onClick={onEdit}>
      Add a note
    </button>
  );
}

/** Whether Enter starts a new line: on a phone or another touch screen, where Save is the button. */
function enterIsNewLine(): boolean {
  return window.innerWidth <= PHONE_MAX_WIDTH || window.matchMedia?.('(pointer: coarse)').matches === true;
}

/** The lines the field shows at first, and the least it keeps when the screen is short. */
const FIRST_LINES = 4;
/** What the note view needs besides the field: its header, the field's label, Save and Cancel, the sheet's padding. */
const AROUND_FIELD = 190;

/** The field's greatest height: what the visible area leaves beside the rest of the view, at least four lines. */
function fieldLimit(least: number): number {
  const visible = visibleHeight();
  return Math.max(least, Math.min(visible - AROUND_FIELD, 0.6 * visible));
}

/**
 * The note being written: `text` the note so far, `onSave` stores the text
 * (empty removes the note), `onDone` leaves the view. Save keeps, Cancel and
 * `discard.current` (the view's Back) throw the draft away; a view closed with
 * the popup keeps what was written.
 */
export function NoteEditor({
  text,
  onSave,
  onDone,
  onResize,
  discard,
}: {
  text: string | null;
  onSave(text: string): void;
  onDone(): void;
  onResize?(): void;
  discard: { current: boolean };
}) {
  const id = useId();
  const [draft, setDraft] = useState(text ?? '');
  const field = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);
  const latest = useRef({ draft, text, onSave });
  latest.current = { draft, text, onSave };

  useEffect(
    () => () => {
      if (finished.current || discard.current) return;
      const { draft: left, text: before, onSave: save } = latest.current;
      if (left.trim() !== '' && left.trim() !== (before ?? '').trim()) save(left);
    },
    [],
  );

  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  // The field grows with the text, up to what the screen leaves; beyond that it scrolls inside.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const line = parseFloat(getComputedStyle(el).lineHeight) || 22;
    el.style.height = 'auto';
    const limit = fieldLimit(FIRST_LINES * line + 16);
    const wanted = el.scrollHeight + 2;
    el.style.height = `${Math.min(wanted, limit)}px`;
    el.style.overflowY = wanted > limit ? 'auto' : 'hidden';
    onResize?.();
  }, [draft]);

  const save = () => {
    finished.current = true;
    const value = field.current?.value ?? draft;
    if (value.trim() !== (text ?? '').trim()) onSave(value);
    onDone();
  };
  const cancel = () => {
    finished.current = true;
    onDone();
  };

  return (
    <form
      class="hl-note-form"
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
        rows={FIRST_LINES}
        maxLength={NOTE_MAX}
        {...OWN_WORDS}
        enterkeyhint={enterIsNewLine() ? 'enter' : 'done'}
        placeholder="Write a note…"
        value={draft}
        onInput={(event) => setDraft(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            // Not passed on: Escape here cancels the note, not the popup.
            event.preventDefault();
            event.stopPropagation();
            cancel();
          } else if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !enterIsNewLine()) {
            event.preventDefault();
            save();
          }
        }}
      />
      <div class="hl-note-actions">
        <button type="submit" class="btn-secondary hl-note-save">
          Save
        </button>
        <button type="button" class="btn btn-secondary btn-small hl-note-cancel" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
