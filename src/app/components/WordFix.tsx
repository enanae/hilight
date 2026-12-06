/**
 * Ignore where the panel offers it outside the Fix tab (FixTab.tsx): under "No definition found", and the
 * name row's label. Placeholder text, for the writer.
 */
import { storedName } from '../corrections';
import { language, type DefinitionPopup } from '../state';
import { toggleName } from '../word-mode';

/**
 * Whether the popup offers Ignore right under "No definition found"
 * (see NameLink): the usual case for a name, where it is needed most.
 */
export function offersNameOnMiss(popup: DefinitionPopup): boolean {
  const { context, result } = popup;
  return (
    context !== undefined &&
    !!result &&
    !result.ok &&
    result.reason === 'not-found' &&
    popup.gloss === undefined &&
    storedName(language.value, context.printed, popup.word) === null
  );
}

/**
 * What the menu's name row says: "Ignore", or, for a word that is
 * ignored already, "Stop ignoring". Null for a word without a place in the text.
 */
export function nameLabel(popup: DefinitionPopup): string | null {
  const context = popup.context;
  if (!context) return null;
  const name = storedName(language.value, context.printed, popup.word);
  return name === null ? 'Ignore' : 'Stop ignoring';
}

/** Ignore under "No definition found": a plain link with its key, one tap from the miss. */
export function NameLink({ look = 'btn btn-secondary btn-small' }: { look?: string }) {
  return (
    <button type="button" class={`${look} hl-popup-name`} aria-keyshortcuts="I" title="Ignore this word, such as a name: it is not counted or saved (I), then go to the next word" onClick={toggleName}>
      Ignore
      <kbd class="key-chip" aria-hidden="true">
        I
      </kbd>
    </button>
  );
}
