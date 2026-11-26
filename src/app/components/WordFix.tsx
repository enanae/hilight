import { Fragment } from 'preact';
import { useId, useLayoutEffect, useState } from 'preact/hooks';
import { normalizeWord } from '../../text/tokenizer';
import {
  addName,
  correctionBehind,
  joinWords,
  removeCorrection,
  removeName,
  setDictionaryForm,
  splitWord,
  storedName,
  type Correction,
} from '../corrections';
import { definition, language, type DefinitionPopup, type NeighbourWord, type WordContext } from '../state';

/** What may stand between two words that are joined: nothing, or one space, hyphen or apostrophe. */
const JOINABLE = /^[\s\-‐‑'’]?$/u;

const joinable = (neighbour: NeighbourWord | undefined): neighbour is NeighbourWord =>
  neighbour !== undefined && JOINABLE.test(neighbour.between);

/** The label of the undo button: "骆闻舟 as one word". */
function undoText(correction: Correction): string {
  switch (correction.kind) {
    case 'join':
      return `${correction.text} as one word`;
    case 'split':
      return `${correction.text} split into ${correction.parts.join(' + ')}`;
    case 'form':
      return `${correction.printed} looked up as ${correction.form}`;
    case 'name':
      return `${correction.text} is a name`;
  }
}

/** The characters of a word as a reader sees them, so a cut never falls inside one. */
function characters(word: string): string[] {
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word), (part) => part.segment);
}

/** Do something to the word's corrections, then close the popup. */
function act(change: () => void): void {
  change();
  definition.value = null;
}

/**
 * Whether the popup offers "This is a name" right under "No definition found"
 * (see NameButton): the usual case for a name. The small "Name" beside "Fix
 * this word" then stays away, so the same button is not there twice.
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
 * Set the word aside as a name, or undo that. `large`: the button under "No
 * definition found", shown only for a word that is not a name yet; else the
 * small text button beside "Fix this word": "Name", or "Undo: Albus is a name".
 */
export function NameButton({ popup, large = false }: { popup: DefinitionPopup; large?: boolean }) {
  const context = popup.context;
  if (!context) return null;
  const lang = language.value;
  const { printed } = context;
  const name = storedName(lang, printed, popup.word);
  if (large) {
    return name === null ? (
      <button type="button" class="btn-secondary word-fix-action hl-popup-name" onClick={() => act(() => addName(lang, printed, popup.word))}>
        This is a name
      </button>
    ) : null;
  }
  return name !== null ? (
    <button type="button" class="word-fix-toggle" onClick={() => act(() => removeName(lang, printed, popup.word))}>
      Undo: {name} is a name
    </button>
  ) : (
    <button type="button" class="word-fix-toggle" aria-label="This is a name" title="This is a name" onClick={() => act(() => addName(lang, printed, popup.word))}>
      Name
    </button>
  );
}

/**
 * "Fix this word" and "Name", at the bottom of the definition popup. The fix
 * controls join the word with the word before or after it, split it, give it
 * another dictionary form, or undo the correction it came from. `onResize`
 * re-places the popup when they open.
 */
export function WordFix({ popup, onResize }: { popup: DefinitionPopup; onResize(): void }) {
  const context = popup.context;
  // Open for one word only: defining another word shows the closed button again.
  const [openFor, setOpenFor] = useState<WordContext | null>(null);
  const open = context !== undefined && openFor === context;
  useLayoutEffect(onResize, [open]);
  if (!context) return null;
  const nameButton = !offersNameOnMiss(popup) && <NameButton popup={popup} />;
  if (!open) {
    return (
      <div class="word-fix-buttons">
        <button type="button" class="word-fix-toggle" aria-expanded="false" onClick={() => setOpenFor(context)}>
          Fix this word
        </button>
        {nameButton}
      </div>
    );
  }

  const lang = language.value;
  const { printed, previous, next, afterNext } = context;
  const behind = correctionBehind(lang, context);
  const chars = characters(printed);
  return (
    <div class="word-fix" role="group" aria-label="Fix this word">
      {behind && (
        <button type="button" class="word-fix-action" onClick={() => act(() => removeCorrection(lang, behind))}>
          Undo: {undoText(behind)}
        </button>
      )}
      {joinable(previous) && (
        <JoinButton label="Join with previous" joined={previous.printed + previous.between + printed} language={lang} />
      )}
      {joinable(next) && <JoinButton label="Join with next" joined={printed + next.between + next.printed} language={lang} />}
      {/* A three-part name (骆, 闻, 舟) in one step. */}
      {joinable(next) && joinable(afterNext) && (
        <JoinButton
          label="Join with next two"
          joined={printed + next.between + next.printed + afterNext.between + afterNext.printed}
          language={lang}
        />
      )}
      {chars.length > 1 && <SplitControl chars={chars} onSplit={(parts) => act(() => splitWord(lang, printed, parts))} />}
      <FormControl printed={printed} current={popup.word} language={lang} />
      {nameButton && <div class="word-fix-buttons">{nameButton}</div>}
    </div>
  );
}

function JoinButton({ label, joined, language }: { label: string; joined: string; language: string }) {
  return (
    <button type="button" class="word-fix-action" onClick={() => act(() => joinWords(language, joined))}>
      {label}: {joined}
    </button>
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
      <p class="word-fix-hint">Tap between the characters where the word should be cut.</p>
      <div class="word-fix-chars">
        {chars.map((char, i) => (
          <Fragment key={i}>
            <span class="word-fix-char">
              {char}
            </span>
            {i < chars.length - 1 && (
              <button
                type="button"
                class="word-fix-gap"
                aria-pressed={cuts[i] === true}
                aria-label={`Cut between ${char} and ${chars[i + 1]}`}
                onClick={() => setCuts(cuts.map((cut, j) => (j === i ? !cut : cut)))}
              />
            )}
          </Fragment>
        ))}
      </div>
      <div class="word-fix-row">
        <button type="button" class="word-fix-action" disabled={!cut} aria-describedby={cut ? undefined : hintId} onClick={split}>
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
    if (normalizeWord(form, language) === current) {
      definition.value = null;
      return;
    }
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
