/**
 * The low sheet's one line (stories LP2, LP4 and LP6): the word in the book's face, the language's fact about it in
 * muted text (its reading, its dictionary form), then the definition Here shows, cut with an ellipsis on one line.
 * A covered definition (Recall, or "Show the definition: When I tap") is a Show definition button in its place.
 * While the word is looked up, or when there is no definition, the line says so in the same space.
 */
import type { LookupResult } from '../../../types';
import { POPUP_NAME_ID } from '../popup-ids';
import { meaningParts, type Sense } from './senses';

export function LowLine(props: {
  /** The word as printed, in the book's language `lang`. */
  word: string;
  lang: string;
  /** The reading and the dictionary form, when the language has them: shown before the definition. */
  facts: readonly string[];
  result: LookupResult | null;
  sense: Sense | null;
  /** For a word with no entry: its part of the sentence's machine translation, when this device made one. */
  machine: string | null;
  covered: boolean;
  onShow(): void;
  /** A tap on the line opens the full panel (LP2); the handle does the same from the keyboard. */
  onOpen(): void;
}) {
  const { word, lang, facts, result, sense, machine, covered, onShow, onOpen } = props;
  return (
    <div class="word-panel-low" onClick={onOpen}>
      <div class="word-panel-low-row">
        {/* It names the sheet, as the heading of the full panel does. */}
        <span id={POPUP_NAME_ID} class="word-panel-low-word book-lang" lang={lang} dir="auto">
          {word}
        </span>
        {covered ? (
          <button
            type="button"
            class="panel-button word-panel-low-show"
            onClick={(event) => {
              // The line under the button opens the full panel; the button only uncovers the definition.
              event.stopPropagation();
              onShow();
            }}
          >
            Show definition
          </button>
        ) : (
          <span class="word-panel-low-gloss">
            {facts.length > 0 && (
              <span class="word-panel-low-fact" lang={lang}>
                {facts.join(' · ')} ·
              </span>
            )}{' '}
            {lineText(result, sense, machine)}
          </span>
        )}
      </div>
    </div>
  );
}

/** The definition, or what stands in its place. Placeholder text, for the writer. */
function lineText(result: LookupResult | null, sense: Sense | null, machine: string | null): string {
  if (sense) return meaningParts(sense.text).gloss;
  if (!result) return 'Looking up…';
  if (!result.ok && result.reason === 'offline') return 'Could not reach the dictionary';
  if (!result.ok && result.reason === 'timeout') return 'The dictionary took too long';
  return machine ?? 'No definition found';
}
