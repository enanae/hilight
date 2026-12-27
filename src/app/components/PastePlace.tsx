/**
 * "Paste a text" (thread "Help readers find their next book", round 3): a message, a song or an article the reader
 * copied is opened as a book. It is for a reader who has finished the free book and has no file to open.
 */
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { deviceNoun } from '../../device-kind';
import { hasWords, pastedFile } from '../../import/pasted-text';
import { SHELF_MAX } from '../../vocab/db';
import { canPaste, copiedText } from '../clipboard';
import { pointsWithMouse } from '../input-modality';
import { openBookFile } from '../later-actions';
import { openFailure } from '../open-failure';
import { PASTE_PLACE_NAME } from '../place-names';
import { shelf } from '../shelf';
import { modal } from '../state';
import { LEARNED_WORD } from '../typing-help';
import { whileWorking } from '../while-working';
import { Modal } from './Modal';

/** What is in the box. Kept while the app is open, so that closing the place by mistake loses nothing. */
const draft = signal('');

async function openDraft(): Promise<void> {
  const text = draft.peek();
  await openBookFile(pastedFile(text, shelf.peek().map((book) => book.title)), undefined, 'pasted');
  if (openFailure.peek() === null && draft.peek() === text) draft.value = '';
}

export function PastePlace(): JSX.Element {
  const field = useRef<HTMLTextAreaElement>(null);
  const text = draft.value;
  // With a mouse there are keys to paste with. On a phone the keyboard would cover half the place, so it waits for a tap.
  useEffect(() => {
    if (pointsWithMouse()) field.current?.focus({ preventScroll: true });
  }, []);
  const paste = async () => {
    const copied = await copiedText();
    if (copied) draft.value = copied;
  };
  return (
    <Modal
      title={PASTE_PLACE_NAME}
      class="paste-place"
      onClose={() => (modal.value = null)}
      footer={
        <div class="paste-actions">
          {canPaste() && (
            <button type="button" class="btn btn-secondary" disabled={text !== ''} onClick={whileWorking(paste)}>
              Paste
            </button>
          )}
          <button type="button" class="btn btn-primary" disabled={!hasWords(text)} onClick={whileWorking(openDraft)}>
            Start reading
          </button>
        </div>
      }
    >
      <textarea
        ref={field}
        class="paste-field"
        value={text}
        {...LEARNED_WORD}
        aria-label="Your text"
        placeholder="Paste a message, an article or song lyrics here"
        onInput={(event) => (draft.value = event.currentTarget.value)}
      />
      <p class="paste-note">
        The text is saved on this {deviceNoun()}, under Recent books. Only the {SHELF_MAX} books and texts you opened last are kept there.
      </p>
    </Modal>
  );
}
