/**
 * The word panel's Fix tab (stories FX1 to FX4), two short rows with an icon each (Ane, 10 Dec: "fix - definition -
 * word splits"; Ignore is on the panel already, and two rows that both read as "the definition is wrong" sent her to
 * the wrong one):
 *
 * - Definition: the word's definitions, to pick the one that fits. Under them, "If no definition fits, look it up as another word"
 *   opens the dictionary form tool: the forms the app knows as a pick-one row, a field for another, and whether that
 *   holds only here or for every time the word is printed.
 * - Word splits: cut the word between its letters, or take in the word next to it, with the text around it shown as
 *   it will be.
 *
 */
import { Fragment } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { useRowsFromKeys } from '../../focus';
import { normalizeWord } from '../../../text/tokenizer';
import type { DictionaryEntry } from '../../../types';
import { correctionBehind, describeCorrection, joinWords, moveDictionaryForm, removeCorrection, setDictionaryForm, splitWord, type Correction } from '../../corrections';
import { definitionsFromFix, fixOpensOn, panelStepBack, wordTab } from '../../panel-state';
import { useBackCloses } from '../../back-closes';
import { ReasonLine } from '../ReasonLine';
import { pressWord } from '../../input-modality';
import { language, type DefinitionPopup, type NeighbourWord } from '../../state';
import { pressedFirst } from '../../while-working';
import { keepWordAfter } from '../../word-mode';
import { formChoices } from './form-choices';
import { PickOne } from '../PickOne';
import { BookWord, NamingText } from '../BookPieces';
import { Icon, type IconName } from '../Icon';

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
const TOOL_TITLES = { edge: 'Where the word starts and ends', form: 'Look it up as another word' } as const;

export function FixTab({ popup, entry }: { popup: DefinitionPopup; entry: DictionaryEntry | null }) {
  // Opened from "Look it up as another word" under the definitions: on that tool, with ‹ Fix back to the list.
  const [view, setView] = useState<View>(() => {
    const on = fixOpensOn.peek();
    fixOpensOn.value = null;
    return on ?? 'list';
  });
  // Opened from the definitions, the step back goes back to them, not on to the Fix list two steps back (red team
  // 21 Dec, L9: Escape there skipped the definitions).
  const [fromDefinitions] = useState(() => view === 'form');
  const back = () => {
    if (!fromDefinitions) return setView('list');
    definitionsFromFix.value = true;
    wordTab.value = 'meanings';
  };
  // A tool is one step in: the panel's last row says "‹ Fix" beside Close, and the phone's back goes there too (CF3, CF8).
  useEffect(() => {
    if (view === 'list') return;
    const step = fromDefinitions ? { label: 'Definitions', name: 'Back to the definitions', onBack: back } : { label: 'Fix', name: 'Back to the Fix list', onBack: back };
    const before = panelStepBack.peek();
    panelStepBack.value = step;
    return () => {
      if (panelStepBack.value === step) panelStepBack.value = before;
    };
  }, [view]);
  useBackCloses(view !== 'list', back);
  // Escape inside a tool goes back a step (to the list, or to the definitions it was opened from); on the list it closes the panel, as anywhere else.
  useEffect(() => {
    if (view === 'list') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return;
      event.stopPropagation();
      event.preventDefault();
      back();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [view]);
  const context = popup.context;
  if (!context) return <p class="fix-tab-none">Could not find where this word stands in the text, so it cannot be fixed here.</p>;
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
  return <FixList popup={popup} onOpen={setView} />;
}

function FixList({ popup, onOpen }: { popup: DefinitionPopup; onOpen(view: View): void }) {
  const lang = language.value;
  const behind = correctionBehind(lang, popup.context!);
  const list = useRef<HTMLDivElement>(null);
  useRowsFromKeys(list);
  return (
    <div ref={list} class="fix-tab" role="group" aria-label="Fix" data-sheet-whole="">
      {behind && (
        <button type="button" class="fix-row fix-row-undo" data-panel-row="" onClick={() => act(() => removeCorrection(lang, behind))}>
          {/* Worded as Settings lists the correction: "Undo: 骆闻舟 is treated as one word". */}
          <span class="fix-row-title">Undo: {describeCorrection(behind)}</span>
        </button>
      )}
      <Row
        icon="tab-definitions"
        title="Definition"
        onClick={() => {
          definitionsFromFix.value = true;
          wordTab.value = 'meanings';
        }}
      />
      <Row icon="fix-split" title="Word splits" onClick={() => onOpen('edge')} />
    </div>
  );
}

/** One of Fix's rows: an icon, a few words, and › for the step it opens. */
/** `lineWords`: the book's words the line names ("Now looked up as casa"), drawn in the book's face. */
export function Row({ icon, title, line, lineWords = [], onClick }: { icon: IconName; title: string; line?: string; lineWords?: readonly string[]; onClick(): void }) {
  return (
    <button type="button" class="fix-row" data-panel-row="" onClick={onClick} title={line}>
      <Icon name={icon} size={24} class="fix-row-icon" />
      <span class="fix-row-text">
        <span class="fix-row-title">{title}</span>
        {line && (
          <span class="fix-row-line">
            <NamingText text={line} words={lineWords} lang={language.value} />
          </span>
        )}
      </span>
      <Icon name="chevron-right" size={18} class="fix-row-chevron" />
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
  // An arrow stands on the side of the word taken in, one for each word.
  const joins: { joined: string; before: number; after: number }[] = [];
  if (joinable(previous)) joins.push({ joined: previous.printed + previous.between + printed, before: 1, after: 0 });
  if (joinable(next)) joins.push({ joined: printed + next.between + next.printed, before: 0, after: 1 });
  // A three-part name (骆, 闻, 舟) in one step.
  if (joinable(next) && joinable(afterNext)) {
    const joined = printed + next.between + next.printed + afterNext.between + afterNext.printed;
    joins.push({ joined, before: 0, after: 2 });
  }
  const offered = joins.filter((join) => !undoesSplit(behind, join.joined, lang));
  const before = tail(context.before);
  const after = head(context.after);
  return (
    <div class="fix-tool">
      {chars.length > 1 && (
        <div class="fix-part" role="group" aria-label="Split it">
          <p class="fix-label">{`Split it: ${pressWord().toLowerCase()} between the letters`}</p>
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
          <ReasonLine id={hintId} reason={cut ? null : `${pressWord()} between two letters first`} />
          <div class="fix-actions">
            <button type="button" class="btn btn-primary fix-split" disabled={!cut} aria-describedby={cut ? undefined : hintId} onClick={pressedFirst(() => act(() => splitWord(lang, printed, parts)))}>
              Split
            </button>
          </div>
        </div>
      )}
      {offered.length > 0 && (
        <div class="fix-part" role="group" aria-label="Join with the word next to it">
          <p class="fix-label">{chars.length > 1 ? 'Or join it with the word next to it' : 'Join it with the word next to it'}</p>
          <div class="fix-joins">
            {offered.map((join) => (
              <button key={`${join.before}${join.joined}`} type="button" class="panel-button fix-join" data-takes={join.before ? 'before' : 'after'} lang={lang} onClick={() => act(() => joinWords(lang, join.joined))}>
                {join.before > 0 && <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />}
                {join.joined}
                {Array.from({ length: join.after }, (_, i) => (
                  <Icon key={i} name="chevron-right" class="btn-arrow" />
                ))}
              </button>
            ))}
          </div>
        </div>
      )}
      {chars.length <= 1 && offered.length === 0 && <p class="fix-hint">This word is one letter, and there is no word next to it to join it with.</p>}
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
  // The form picked in this tool, if any: a later change of "Change it in" moves it (promise A-012).
  const [picked, setPicked] = useState<string | null>(null);
  const placeOf = (reach: 'here' | 'every') => (reach === 'here' ? ([context.previous?.printed ?? '', context.next?.printed ?? ''] as const) : undefined);
  const at = placeOf(where);
  const use = (form: string) => {
    setPicked(normalizeWord(form, lang) === plain ? null : form);
    act(() => setDictionaryForm(lang, printed, form, { itself: normalizeWord(form, lang) === plain, at }));
  };
  const reach = (next: 'here' | 'every') => {
    if (next === where) return;
    setWhere(next);
    if (picked !== null) act(() => moveDictionaryForm(lang, printed, picked, placeOf(where), placeOf(next)));
  };
  return (
    <div class="fix-tool">
      <div class="fix-part">
        <p class="fix-label" id={`${inputId}-where`}>
          Change it in
        </p>
        <PickOne
          labelledBy={`${inputId}-where`}
          class="fix-where"
          value={where}
          onChange={reach}
          options={[
            { value: 'here' as const, label: 'This sentence' },
            {
              value: 'every' as const,
              label: (
                <>
                  Every “<BookWord word={printed} lang={lang} />”
                </>
              ),
            },
          ]}
        />
      </div>
      {choices && (
        <div class="fix-part">
          <p class="fix-label" id={`${inputId}-as`}>
            Look it up as
          </p>
          <PickOne
            labelledBy={`${inputId}-as`}
            class="fix-choices"
            lang={lang}
            value={choices.current}
            onChange={(form) => form !== choices.current && use(form)}
            options={choices.offered.map((form) => ({ value: form, label: form }))}
          />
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
          {choices ? 'Or another word' : 'Dictionary form'}
        </label>
        <div class="word-fix-form">
          <input
            id={inputId}
            type="text"
            class="word-fix-input"
            lang={lang}
            dir="auto"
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
