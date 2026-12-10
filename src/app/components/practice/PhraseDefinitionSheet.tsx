/**
 * Check or fix a saved phrase's definition from its Practice card, as a word's (DefinitionsSheet.tsx): the low sheet
 * shows the definition in use and where it is from, and Write your own puts the reader's definition in its place.
 * "negó con la cabeza" was practised as "Snagged his", a translation cut short, and there was no way to put it right
 * from the card (Ane, 10 Dec 2026).
 */
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { definitionOf, ownDefinition } from '../../../phrases/definition';
import { phraseStore, type SavedPhrase } from '../../../phrases/store';
import { DefinitionBox, SourceLabel } from '../word-panel/PhraseDefinition';

/** The phrase being checked now, or null: one sheet for the Practice place, opened from its card's button. */
const checking = signal<SavedPhrase | null>(null);

/** Open the sheet for a phrase card's definition. */
export function openPhraseDefinitionCheck(row: SavedPhrase): void {
  checking.value = row;
}

export function closePhraseDefinitionCheck(): void {
  checking.value = null;
}

/** Keep the reader's own definition with the phrase, in place of the one it had. */
export async function keepOwnDefinition(row: SavedPhrase, text: string): Promise<void> {
  const definition = ownDefinition(text);
  if (!definition) return;
  const now = phraseStore.get(row.language, row.id) ?? row;
  await phraseStore.put({ ...now, definition });
}

/** The sheet, in the Practice place over its card while a phrase's definition is being checked; closed with the place. */
export function PhraseDefinitionSheet(): JSX.Element | null {
  useEffect(() => closePhraseDefinitionCheck, []);
  const row = checking.value;
  return row ? <OpenSheet key={row.id} row={row} onClose={closePhraseDefinitionCheck} /> : null;
}

function OpenSheet({ row, onClose }: { row: SavedPhrase; onClose(): void }): JSX.Element {
  const [writing, setWriting] = useState(false);
  const shown = definitionOf(row);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      event.preventDefault();
      if (writing) setWriting(false);
      else onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [writing]);
  return (
    <div class="practice-sheet-scrim" onClick={onClose}>
      <div
        class="practice-definitions-sheet"
        role="dialog"
        aria-modal="false"
        aria-labelledby="practice-phrase-definition-title"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key !== 'Escape' && event.stopPropagation()}
      >
        <span class="practice-sheet-handle" aria-hidden="true" />
        <div class="practice-sheet-head">
          <h3 id="practice-phrase-definition-title" class="practice-sheet-title">
            Definition of <span lang={row.language}>{row.text}</span>
          </h3>
        </div>
        {writing ? (
          <DefinitionBox
            class="practice-sheet-box"
            initial={shown?.text ?? ''}
            onDone={(text) => {
              void keepOwnDefinition(row, text);
              onClose();
            }}
            onLeave={() => setWriting(false)}
          />
        ) : (
          <>
            {shown && (
              <p class="practice-phrase-definition" dir="auto">
                {shown.shown}
                <SourceLabel source={shown.source} />
              </p>
            )}
            <div class="practice-sheet-actions">
              <button type="button" class="btn btn-secondary" onClick={() => setWriting(true)}>
                Write your own
              </button>
            </div>
          </>
        )}
        <button type="button" class="btn btn-secondary practice-sheet-close" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
