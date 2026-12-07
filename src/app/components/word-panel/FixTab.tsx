/**
 * The word panel's Fix tab (stories FX1 to FX4): what can look wrong with a word, in the reader's words, each row
 * saying what it does; two of them open a tool in the tab, with ‹ and the tool's title to come back.
 *
 * - The outline takes too much or too little: cut the word between its letters, or take in the word next to it, with
 *   the text around it shown as it will be.
 * - It is looked up as the wrong word: the dictionary forms the app knows as a pick-one row, a field for another, and
 *   whether that holds only here or for every time the word is printed.
 * - The definition does not fit: to Definitions (or, with only one, to Note for the reader's own).
 * - Ignore: a name, or a word not in the book's language; Stop ignoring takes it back.
 *
 * Placeholder text, for the writer.
 */
import { Fragment } from 'preact';
import { useEffect, useId, useState } from 'preact/hooks';
import { normalizeWord } from '../../../text/tokenizer';
import type { DictionaryEntry } from '../../../types';
import { isNotForMe, notForMeVersion } from '../../../vocab/not-for-me';
import { correctionBehind, describeCorrection, joinWords, removeCorrection, setDictionaryForm, splitWord, type Correction } from '../../corrections';
import { panelStepBack, wordTab } from '../../panel-state';
import { useBackCloses } from '../../back-closes';
import { language, type DefinitionPopup, type NeighbourWord } from '../../state';
import { keepWordAfter, toggleName } from '../../word-mode';
import { nameLabel } from '../WordFix';
import { formChoices } from './form-choices';

/** What may stand between two words that are joined: nothing, or one space, hyphen or apostrophe. */
const JOINABLE = /^[\s\-‐‑'’]?$/u;

const joinable = (neighbour: NeighbourWord | undefined): neighbour is NeighbourWord => neighbour !== undefined && JOINABLE.test(neighbour.between);

/** The characters of a word as a reader sees them, so a cut never falls inside one. */
function characters(word: string): string[] {
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word), (part) => part.segment);
}

/** Do something to the word's corrections; the word-by-word mode stays on, at the same place in the text. */
const act = (change: () => void) => keepWordAfter(change);

/** A join that would only put a split of this word back together: the undo of the split says the same. */
function undoesSplit(behind: Correction | null, joined: string, lang: string): boolean {
  return behind?.kind === 'split' && normalizeWord(joined, lang) === behind.text;
}


type View = 'list' | 'edge' | 'form';

/** Each tool's title, beside the way back to the list (as the locked mockup draws it). */
const TOOL_TITLES = { edge: 'Where the word starts and ends', form: 'Looked up as' } as const;

export function FixTab({ popup, entry, senseCount }: { popup: DefinitionPopup; entry: DictionaryEntry | null; senseCount: number }) {
  const [view, setView] = useState<View>('list');
  // A tool is one step in: the panel's last row says "‹ Fix" beside Close, and the phone's back goes there too (CF3, CF8).
  useEffect(() => {
    if (view === 'list') return;
    const step = { label: 'Fix', name: 'Back to the Fix list', onBack: () => setView('list') };
    panelStepBack.value = step;
    return () => {
      if (panelStepBack.value === step) panelStepBack.value = null;
    };
  }, [view]);
  useBackCloses(view !== 'list', () => setView('list'));
  // Escape inside a tool goes back to the list; on the list it closes the panel, as anywhere else.
  useEffect(() => {
    if (view === 'list') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return;
      event.stopPropagation();
      event.preventDefault();
      setView('list');
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [view]);
  const context = popup.context;
  if (!context) return <p class="fix-tab-none">This word cannot be fixed here.</p>;
  // Shown whole: a phone's sheet grows to the rows (up to its grow share), rather than to its large height (Ane, 6 Dec).
  if (view !== 'list') {
    return (
      <div class="fix-tab" role="group" aria-label="Fix" data-sheet-whole="">
        <div class="fix-tool-head">
          <b class="fix-tool-title">{TOOL_TITLES[view]}</b>
        </div>
        {view === 'edge' ? <EdgeTool popup={popup} /> : <FormTool popup={popup} entry={entry} />}
      </div>
    );
  }
  return <FixList popup={popup} senseCount={senseCount} onOpen={setView} />;
}

function FixList({ popup, senseCount, onOpen }: { popup: DefinitionPopup; senseCount: number; onOpen(view: View): void }) {
  void notForMeVersion.value;
  const lang = language.value;
  const context = popup.context!;
  const behind = correctionBehind(lang, context);
  const looked = popup.word;
  const named = nameLabel(popup);
  const aside = isNotForMe(lang, popup.word);
  const printed = context.printed.trim();
  return (
    <div class="fix-tab" role="group" aria-label="Fix" data-sheet-whole="">
      {behind && (
        <button type="button" class="fix-row fix-row-undo" onClick={() => act(() => removeCorrection(lang, behind))}>
          {/* Worded as Settings lists the correction: "Undo: 骆闻舟 is treated as one word". */}
          <span class="fix-row-title">Undo: {describeCorrection(behind)}</span>
        </button>
      )}
      <Row title="The word is split in the wrong place" line="Split it, or join it with the word next to it" onClick={() => onOpen('edge')} opens />
      <Row
        title="It is looked up as the wrong word"
        line={normalizeWord(printed, lang) !== looked ? `Now looked up as ${looked}` : 'Give the dictionary form'}
        onClick={() => onOpen('form')}
        opens
      />
      <Row
        title="The definition does not fit this sentence"
        line={senseCount > 1 ? 'Pick another definition' : 'Write your own in a note'}
        onClick={() => (wordTab.value = senseCount > 1 ? 'meanings' : 'note')}
        opens
      />
      {/* One Ignore for a name and a word from another language: both are not counted and skipped when you step. */}
      {named && (
        <Row
          title={named === 'Ignore' && !aside ? 'Ignore' : 'Stop ignoring'}
          line={named === 'Ignore' && !aside ? 'Such as a name or a word in another language: not counted, skipped when you step' : 'It goes back to being a word'}
          onClick={toggleName}
          keys="I"
        />
      )}
    </div>
  );
}

function Row({ title, line, onClick, opens = false, keys }: { title: string; line: string; onClick(): void; opens?: boolean; keys?: string }) {
  return (
    <button type="button" class="fix-row" onClick={onClick} aria-keyshortcuts={keys} title={line}>
      <span class="fix-row-text">
        <span class="fix-row-title">{title}</span>
        <span class="fix-row-line">{line}</span>
      </span>
      {opens && (
        <span class="fix-row-chevron" aria-hidden="true">
          ›
        </span>
      )}
    </button>
  );
}

/** Cut the word, or take in a word next to it (FX3), with the text around it as it will be. */
function EdgeTool({ popup }: { popup: DefinitionPopup }) {
  const lang = language.value;
  const context = popup.context!;
  const { printed, previous, next, afterNext } = context;
  const behind = correctionBehind(lang, context);
  const chars = characters(printed);
  const [cuts, setCuts] = useState<boolean[]>(() => chars.slice(1).map(() => false));
  const hintId = useId();
  const cut = cuts.includes(true);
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
  const joins: { label: string; joined: string }[] = [];
  if (joinable(previous)) joins.push({ label: `‹ ${previous.printed + previous.between + printed}`, joined: previous.printed + previous.between + printed });
  if (joinable(next)) joins.push({ label: `${printed + next.between + next.printed} ›`, joined: printed + next.between + next.printed });
  // A three-part name (骆, 闻, 舟) in one step.
  if (joinable(next) && joinable(afterNext)) {
    const joined = printed + next.between + next.printed + afterNext.between + afterNext.printed;
    joins.push({ label: `${joined} ››`, joined });
  }
  const offered = joins.filter((join) => !undoesSplit(behind, join.joined, lang));
  const before = tail(context.before);
  const after = head(context.after);
  return (
    <div class="fix-tool">
      {chars.length > 1 && (
        <div class="fix-part" role="group" aria-label="Split it">
          <p class="fix-label">Split it: tap between the letters</p>
          <div class="fix-chars book-lang" lang={lang}>
            {chars.map((char, i) => (
              <Fragment key={i}>
                <span class="fix-char">{char}</span>
                {i < chars.length - 1 && (
                  <button
                    type="button"
                    class="fix-gap"
                    aria-pressed={cuts[i] === true}
                    aria-label={`Split between ${char} and ${chars[i + 1]}`}
                    onClick={() => setCuts(cuts.map((c, j) => (j === i ? !c : c)))}
                  />
                )}
              </Fragment>
            ))}
          </div>
          <p class="fix-preview book-lang" lang={lang} aria-live="polite">
            <span class="fix-preview-around">{before}</span>
            {parts.map((p, i) => (
              <Fragment key={i}>
                {i > 0 && (
                  <span class="fix-preview-cut" aria-label=" cut ">
                    |
                  </span>
                )}
                <b>{p}</b>
              </Fragment>
            ))}
            <span class="fix-preview-around">{after}</span>
            <span class="fix-preview-says">{cut ? 'After the change' : 'As it is now'}</span>
          </p>
          <div class="fix-actions">
            <button type="button" class="btn btn-primary fix-split" disabled={!cut} aria-describedby={cut ? undefined : hintId} onClick={() => act(() => splitWord(lang, printed, parts))}>
              Split
            </button>
            {!cut && (
              <span class="fix-hint" id={hintId}>
                Tap a gap first
              </span>
            )}
          </div>
        </div>
      )}
      {offered.length > 0 && (
        <div class="fix-part" role="group" aria-label="Join with the word next to it">
          <p class="fix-label">{chars.length > 1 ? 'Or join it with the word next to it' : 'Join it with the word next to it'}</p>
          <div class="fix-joins">
            {offered.map((join) => (
              <button key={join.label} type="button" class="panel-button fix-join" lang={lang} onClick={() => act(() => joinWords(lang, join.joined))}>
                {join.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {chars.length <= 1 && offered.length === 0 && <p class="fix-hint">One letter, and nothing next to it to join.</p>}
    </div>
  );
}

/** The last few words of the text before the word, cut at a word. */
function tail(text: string): string {
  if (text.length <= 14) return text;
  const cut = text.slice(-14);
  const space = cut.indexOf(' ');
  return '…' + (space >= 0 && space < cut.length - 1 ? cut.slice(space) : cut);
}

/** The first few words of the text after the word, cut at a word. */
function head(text: string): string {
  if (text.length <= 14) return text;
  const cut = text.slice(0, 14);
  const space = cut.lastIndexOf(' ');
  return (space > 0 ? cut.slice(0, space) : cut) + '…';
}

/** Which word it is looked up as, and whether only here or every time (FX4). */
function FormTool({ popup, entry }: { popup: DefinitionPopup; entry: DictionaryEntry | null }) {
  const lang = language.value;
  const context = popup.context!;
  const printed = context.printed.trim();
  const plain = normalizeWord(printed, lang);
  const choices = formChoices(lang, popup.word, printed, entry);
  const [where, setWhere] = useState<'here' | 'every'>('here');
  const [typed, setTyped] = useState('');
  const inputId = useId();
  const at = where === 'here' ? ([context.previous?.printed ?? '', context.next?.printed ?? ''] as const) : undefined;
  const use = (form: string) => act(() => setDictionaryForm(lang, printed, form, { itself: form === plain, at }));
  return (
    <div class="fix-tool">
      <div class="fix-part">
        <p class="fix-label" id={`${inputId}-where`}>
          Where
        </p>
        <div class="joined-row fix-where" role="group" aria-labelledby={`${inputId}-where`}>
          <button type="button" aria-pressed={where === 'here'} onClick={() => setWhere('here')}>
            <span class="cell-label">Only here</span>
          </button>
          <button type="button" aria-pressed={where === 'every'} onClick={() => setWhere('every')}>
            <span class="cell-label">
              Every “<span lang={lang}>{printed}</span>”
            </span>
          </button>
        </div>
      </div>
      {choices && (
        <div class="fix-part">
          <p class="fix-label" id={`${inputId}-as`}>
            Look it up as
          </p>
          <div class="joined-row fix-choices" role="group" aria-labelledby={`${inputId}-as`} lang={lang}>
            {choices.offered.map((form) => (
              <button key={form} type="button" aria-pressed={form === choices.current} onClick={() => form !== choices.current && use(form)}>
                <span class="cell-label">{form}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        class="fix-part"
        onSubmit={(event) => {
          event.preventDefault();
          const form = typed.trim();
          if (form && normalizeWord(form, lang) !== popup.word) use(form);
        }}
      >
        <label class="fix-label fix-field-label" for={inputId}>
          {choices ? 'Or another word' : 'Look it up as'}
        </label>
        <div class="word-fix-form">
          <input
            id={inputId}
            type="text"
            class="word-fix-input"
            lang={lang}
            placeholder={choices ? 'Type another word' : 'Type the dictionary form'}
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            enterKeyHint="done"
            value={typed}
            onInput={(event) => setTyped(event.currentTarget.value)}
          />
          <button type="submit" class="btn-secondary word-fix-save">
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
