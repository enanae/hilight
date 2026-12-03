import { Fragment } from 'preact';
import { useId, useState } from 'preact/hooks';
import { normalizeWord } from '../../text/tokenizer';
import {
  correctionBehind,
  describeCorrection,
  joinWords,
  removeCorrection,
  setDictionaryForm,
  splitWord,
  storedName,
  type Correction,
} from '../corrections';
import { language, type DefinitionPopup, type NeighbourWord } from '../state';
import { keepWordAfter, toggleName } from '../word-mode';

/** What may stand between two words that are joined: nothing, or one space, hyphen or apostrophe. */
const JOINABLE = /^[\s\-‐‑'’]?$/u;

const joinable = (neighbour: NeighbourWord | undefined): neighbour is NeighbourWord =>
  neighbour !== undefined && JOINABLE.test(neighbour.between);

/** The characters of a word as a reader sees them, so a cut never falls inside one. */
function characters(word: string): string[] {
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word), (part) => part.segment);
}

/** Do something to the word's corrections; the word-by-word mode stays on, at the same place in the text. */
function act(change: () => void): void {
  keepWordAfter(change);
}

/**
 * Whether the popup offers "This is a name" right under "No definition found"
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
 * What the menu's name row says: "This is a name", or, for a word that is a
 * name already, "Undo: Albus is a name". Null for a word without a place in the text.
 */
export function nameLabel(popup: DefinitionPopup): string | null {
  const context = popup.context;
  if (!context) return null;
  const name = storedName(language.value, context.printed, popup.word);
  return name === null ? 'This is a name' : `Undo: ${name} is a name`;
}

/** "This is a name" under "No definition found": a plain link with its key, one tap from the miss. */
export function NameLink({ look = 'btn btn-secondary btn-small' }: { look?: string }) {
  return (
    <button type="button" class={`${look} hl-popup-name`} aria-keyshortcuts="I" title="Mark as a person or place name, so it is not counted or saved (I), then go to the next word" onClick={toggleName}>
      This is a name
      <kbd class="key-chip" aria-hidden="true">
        I
      </kbd>
    </button>
  );
}

/**
 * A join that would only put a split of this word back together: the undo of
 * the split (shown above the fixes) says the same, so it is not offered.
 */
function undoesSplit(behind: Correction | null, joined: string, lang: string): boolean {
  return behind?.kind === 'split' && normalizeWord(joined, lang) === behind.text;
}

/**
 * "Fix this word", in place of the popup's body (DefinitionPopup.tsx draws
 * its header with the way back): undo the correction the word came from, join
 * it with the word before or after it, split it, or give it another
 * dictionary form. Each fix opens the word again, with its undo in the
 * popup's state line.
 */
export function FixView({ popup }: { popup: DefinitionPopup }) {
  const context = popup.context;
  if (!context) return null;
  const lang = language.value;
  const { printed, previous, next, afterNext } = context;
  const behind = correctionBehind(lang, context);
  const chars = characters(printed);
  const joins: { label: string; joined: string }[] = [];
  if (joinable(previous)) joins.push({ label: 'Join with previous word', joined: previous.printed + previous.between + printed });
  if (joinable(next)) joins.push({ label: 'Join with next word', joined: printed + next.between + next.printed });
  // A three-part name (骆, 闻, 舟) in one step.
  if (joinable(next) && joinable(afterNext)) {
    joins.push({ label: 'Join with next two words', joined: printed + next.between + next.printed + afterNext.between + afterNext.printed });
  }
  const offered = joins.filter((join) => !undoesSplit(behind, join.joined, lang));
  return (
    <div class="word-fix" role="group" aria-label="Fix this word">
      {(behind || offered.length > 0) && (
        <div class="word-fix-rows">
          {behind && (
            <button type="button" class="word-fix-action" onClick={() => act(() => removeCorrection(lang, behind))}>
              {/* Worded as Settings lists the correction: "Undo: 骆闻舟 is treated as one word". */}
              Undo: {describeCorrection(behind)}
            </button>
          )}
          {offered.map((join) => (
            <button key={join.label} type="button" class="word-fix-action" onClick={() => act(() => joinWords(lang, join.joined))}>
              {join.label}: <span lang={lang}>{join.joined}</span>
            </button>
          ))}
        </div>
      )}
      {chars.length > 1 && <SplitControl chars={chars} onSplit={(parts) => act(() => splitWord(lang, printed, parts))} />}
      <FormControl printed={printed} current={popup.word} language={lang} />
    </div>
  );
}

/** The word's characters with a button in each gap between them; the pressed gaps are where it is cut. */
function SplitControl({ chars, onSplit }: { chars: string[]; onSplit(parts: string[]): void }) {
  const labelId = useId();
  const hintId = useId();
  // cuts[i]: cut between chars[i] and chars[i + 1]
  const [cuts, setCuts] = useState<boolean[]>(() => chars.slice(1).map(() => false));

  const cut = cuts.includes(true);

  function split(): void {
    const parts: string[] = [];
    let part = '';
    chars.forEach((char, i) => {
      part += char;
      if (cuts[i]) {
        parts.push(part);
        part = '';
      }
    });
    parts.push(part);
    onSplit(parts);
  }

  return (
    <div class="word-fix-part" role="group" aria-labelledby={labelId}>
      <div class="word-fix-label" id={labelId}>
        Split
      </div>
      <p class="word-fix-hint">Tap the gap between letters or characters where this word should be split.</p>
      <div class="word-fix-chars">
        {chars.map((char, i) => (
          <Fragment key={i}>
            <span class="word-fix-char">{char}</span>
            {i < chars.length - 1 && (
              <button
                type="button"
                class="word-fix-gap"
                aria-pressed={cuts[i] === true}
                aria-label={`Split between ${char} and ${chars[i + 1]}`}
                onClick={() => setCuts(cuts.map((cut, j) => (j === i ? !cut : cut)))}
              />
            )}
          </Fragment>
        ))}
      </div>
      <div class="word-fix-row">
        <button type="button" class="btn-secondary word-fix-split" disabled={!cut} aria-describedby={cut ? undefined : hintId} onClick={split}>
          Split here
        </button>
        {!cut && (
          <span class="word-fix-hint" id={hintId}>
            Tap a gap first
          </span>
        )}
      </div>
    </div>
  );
}

/** A field holding the form the word is saved and looked up under. */
function FormControl({ printed, current, language }: { printed: string; current: string; language: string }) {
  const inputId = useId();
  const [form, setForm] = useState(current);

  function save(event: Event): void {
    event.preventDefault();
    // The same form again changes nothing.
    if (normalizeWord(form, language) === current) return;
    act(() => setDictionaryForm(language, printed, form));
  }

  return (
    <form class="word-fix-part" onSubmit={save}>
      <label class="word-fix-label" for={inputId}>
        Dictionary form
      </label>
      <div class="word-fix-form">
        <input
          id={inputId}
          type="text"
          class="word-fix-input"
          lang={language}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          value={form}
          onInput={(event) => setForm(event.currentTarget.value)}
        />
        <button type="submit" class="btn-secondary word-fix-save">
          Save
        </button>
      </div>
    </form>
  );
}
