/**
 * The low sheet's one line (stories LP2, LP4 and LP6): the word in the book's face, the language's fact about it in
 * muted text (its reading, its dictionary form), then the definition Here shows, cut with an ellipsis on one line.
 * A covered definition (Recall, or "Show the definition: When I tap") is a Show definition button in its place.
 * While the word is looked up, or when there is no definition, the line says so in the same space.
 */
import { useEffect, useState } from 'preact/hooks';
import type { LookupResult } from '../../../types';
import { targetLanguage, translate, translationSupport } from '../../../translate/translator';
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

/**
 * A phrase's low line (as a word's, stories LP1 to LP7): the phrase in the book's face on its first line, its
 * translation under it, each cut with an ellipsis. A saved phrase shows the translation saved with it; another is
 * translated here when this device can do it without a download. Otherwise the line says that a tap gives the
 * translation: the whole panel asks about the download, or offers a translation site.
 */
export function PhraseLowLine(props: {
  text: string;
  lang: string;
  /** The translation saved with the phrase, or null. */
  saved: string | null;
  covered: boolean;
  onShow(): void;
  /** Hears a translation made here, which the sheet keeps when the phrase is saved. */
  onTranslated(text: string): void;
  onOpen(): void;
}) {
  const { text, lang, saved, covered, onShow, onTranslated, onOpen } = props;
  const made = useLineTranslation(saved === null ? text : null, lang);
  useEffect(() => {
    if (made.kind === 'done') onTranslated(made.text);
  }, [made]);
  const shown = saved ?? (made.kind === 'done' ? made.text : null);
  // Placeholder text, for the writer.
  const standIn = made.kind === 'working' ? 'Translating…' : 'Tap for the translation';
  return (
    <div class="word-panel-low word-panel-low-phrase" onClick={onOpen}>
      <span id={POPUP_NAME_ID} class="word-panel-low-word book-lang" lang={lang} dir="auto">
        {text}
      </span>
      {covered ? (
        <button
          type="button"
          class="panel-button word-panel-low-show"
          onClick={(event) => {
            event.stopPropagation();
            onShow();
          }}
        >
          Show translation
        </button>
      ) : (
        <span class="word-panel-low-gloss">{shown ?? <span class="word-panel-low-fact">{standIn}</span>}</span>
      )}
    </div>
  );
}

type LineTranslation = { kind: 'working' } | { kind: 'done'; text: string } | { kind: 'none' };

/** The phrase's translation for the low line, when this device has what it needs; null text: none wanted. */
function useLineTranslation(text: string | null, lang: string): LineTranslation {
  const [state, setState] = useState<LineTranslation>({ kind: text === null ? 'none' : 'working' });
  useEffect(() => {
    if (text === null) return setState({ kind: 'none' });
    let current = true;
    setState({ kind: 'working' });
    const to = targetLanguage(lang);
    void (async () => {
      try {
        const support = await translationSupport(lang, to);
        if (support !== 'ready') {
          if (current) setState({ kind: 'none' });
          return;
        }
        const done = await translate(text, lang, to);
        if (current) setState({ kind: 'done', text: done });
      } catch {
        if (current) setState({ kind: 'none' });
      }
    })();
    return () => void (current = false);
  }, [text, lang]);
  return state;
}
