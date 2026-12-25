/**
 * The low sheet's one line (stories LP2, LP4 and LP6): the word in the book's face, the language's fact about it in
 * muted text (its reading, its dictionary form), then the definition Here shows, cut with an ellipsis on one line.
 * A covered definition (Recall, or "Show the definition: After I tap Show definition") is a Show definition button in its place.
 * While the word is looked up, or when there is no definition, the line says so in the same space.
 */
import { HanjaQuestion } from './HanjaQuestion';
import { PackOffer, packWouldHelp } from './PackOffer';
import { ACTION_KEYS } from '../../action-keys';
import { listen, voiceWorking } from '../../listen';
import { pressedFirst } from '../../while-working';
import { isRightToLeft } from '../../../text/script';
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { percentText } from '../../../percent';
import type { LookupResult } from '../../../types';
import { targetLanguage, translationLink } from '../../../translate/translator';
import { translationShown, type ShownDefinition } from '../../../phrases/definition';
import { noTranslationLine, shortLine } from '../../../phrases/why-none';
import { fontSize, languageName } from '../../state';
import { formatCount } from '../../format';
import { DefinitionText } from '../BookPieces';
import { Icon } from '../Icon';
import { FromSentence } from '../FromSentence';
import { DefinitionBox, useBackFromLink, useLineTranslation, useNoTranslation } from './PhraseDefinition';
import { POPUP_NAME_ID } from '../popup-ids';
import { retryDefinition } from '../../open-word';
import { glossSenses, meaningParts, type Sense } from './senses';
import { PhraseTranslation } from '../PhraseTranslation';
import { WordPartsLine } from './WordPartsLine';
import type { ShownParts } from './use-word-parts';
import { useArrivesAfterWait } from '../../use-arrives-after-wait';
import { ListsPicker } from '../ListsPicker';
import { shortGloss, useLookup } from '../vocab/meaning';
import type { PatternPiece, SlotWord } from '../../expression-here';
import { PatternCard } from './PatternCard';
import type { Level } from '../../../types';
import { WordReading } from '../WordReading';
import { NO_DEFINITION } from './LookupFailed';

/**
 * What the low line says about the word next to it, set as printed books and dictionaries set it, in ink (word panel
 * round, WP4): the reading over the word (Japanese and Chinese), and the dictionary form after it with that form's
 * reading, when the word as printed is an inflected form.
 */
export interface LowFacts {
  reading?: string;
  base?: string;
  baseReading?: string;
  /** The noun's article, set before its dictionary form ("la casa", "die Ausnahme"). */
  article?: string | null;
  /** A German noun's plural, after it: "· plural Ausnahmen". */
  plural?: string | null;
  /** A Korean word's hanja, in brackets after it, as Korean print sets them: 후회(後悔). */
  hanja?: string | null;
  /** What a dictionary prints after the word: a Polish noun's gender, a Polish verb's aspect partner, an Arabic root. */
  after?: string | null;
}

/**
 * Listen beside the word, and the row of buttons under the line (WP2): Translate the sentence and Fix. The chosen
 * level's name no longer ends the row: the level row shows it (Ane, 10 Dec).
 */
export interface LowActions {
  /** What Listen says: the word as printed. */
  say: string;
  /** The sentence around the word, for Translate the sentence; null when there is none. */
  sentence: string | null;
  /** Fix, for a word; a phrase has none (its words are fixed one by one). */
  onFix?: (() => void) | undefined;
  onResize(): void;
  /** Just before the translation opens: a laptop card keeps its box, so that it grows upwards and the button stays under the pointer. */
  onHold?: (() => void) | undefined;
  /** Lists (TP2): what goes on the reader's lists from here, a word's key, in the book's language. */
  lists?: { lang: string; item: string } | undefined;
}

/**
 * What the line offers about names (stories NM2, NM3 and NM5): Name for a word that looks like one, the whole name of
 * several words when the text shows one ("All of it is a name"), or Not a name on a word that is a name.
 */
export type LowName =
  | { kind: 'word'; onName(): void }
  | { kind: 'run'; text: string; onName(): void }
  | { kind: 'name'; onTakeBack(): void };

export function LowLine(props: {
  /** The word as printed, in the book's language `lang`. */
  word: string;
  lang: string;
  /** The reading and the dictionary form, when the language has them (WP4). */
  facts: LowFacts;
  result: LookupResult | null;
  sense: Sense | null;
  /** Inside a grammar pattern or fixed expression, which its card shows: the word's own sense, for the line (Ane, 18 Dec
   *  2026: 念 in 念給誰聽 showed the card for 念給 but not that 念 means read aloud). */
  ownSense?: Sense | null;
  /** For a word with no entry: its part of the sentence's machine translation, when this device made one. */
  machine: string | null;
  covered: boolean;
  onShow(): void;
  /** The line's Open in Vocabulary button: the word's page in Vocabulary, with its definitions, forms, family,
   *  history, every sentence and note, which the low panel has no room for (Ane, 10 Dec). */
  onVocabulary(): void;
  name: LowName | null;
  /** The row of small buttons under the line (WP2). */
  actions?: LowActions | null;
  /** The word's parts, for the parts row above the buttons (word parts round, WP1). */
  parts?: ShownParts;
  /** The fixed expression the word is read inside here, whose meaning the line shows, and the way to its phrase sheet. */
  expression?: {
    text: string;
    /** Its words as printed here ("De repente"), and its definition: the card shows a fixed expression as it shows a pattern. */
    printed?: string;
    definition?: string;
    onShow(): void;
    slots?: readonly SlotWord[];
    pattern?: ShownPattern | null;
  } | null;
  /** The word's hanja, at a word that asks whether to show them. */
  asksHanja?: { word: string; hanja: string } | null;
}) {
  const { asksHanja = null, word, lang, facts, result, sense, ownSense = null, machine, covered, onShow, onVocabulary, name, actions = null, parts = null, expression = null } = props;
  // A guessed name of several words takes the word's place: the whole name, and what the line thinks of it (NM3). Not
  // when the word has a definition of its own: the guess never hides it, and the whole name's Ignore stays under the
  // line. "Terrenos" in "Guardián de las Llaves y Terrenos de Hogwarts" showed only "Terrenos de Hogwarts, a name?",
  // and Ane could not see that it means grounds (10 Dec 2026).
  const ownDefinition = sense !== null || machine !== null || result?.ok === true;
  const run = name?.kind === 'run' && !ownDefinition ? name.text : null;
  const looking = result === null && sense === null;
  const arrived = useArrivesAfterWait(looking);
  // A grammar pattern is shown as one card under the word, filled in with this sentence (pattern panel round, 17 Dec):
  // the card names the pattern and says what it means here. The line keeps the word's own definition beside the word:
  // the card alone left 念 and 聽 in 念給誰聽 without theirs (Ane, 18 Dec 2026: "where's the translation for nian??").
  // A fixed expression ("de repente") takes the same card (word panel family round, 17 Dec: 1B, 1.71 average of 17
  // readers, none last; a line and a separate "Show the whole phrase" button came last for 8): one look for "this word
  // is part of something bigger, which means this; press to open it".
  const card = !covered && !name && expression ? (expression.pattern ?? expressionCard(expression, sense)) : null;
  return (
    // The book's size, which the word and its definition follow at the larger text sizes (focus group, 9 Dec).
    <div class="word-panel-low" style={{ '--panel-book-size': `${fontSize.value}px` }}>
      <div class="word-panel-low-line">
        {/* A right-to-left language's line runs right to left as a whole, as the mockup sets it (WP4): the word at the right. */}
        {/* A new row for each word (key): Safari kept the height a two-line definition had given the clamped definition
            (display: -webkit-box) when the next word's fitted on one line beside the word, and the panel stayed tall with
            an empty band under the line (Ane, 10 Dec, "la tía" then "el recibidor" on an iPhone). */}
        <div key={word} class="word-panel-low-row" dir={isRightToLeft(lang) ? 'rtl' : undefined}>
          {/* It names the sheet, as the heading of the full panel does. */}
          {/* A noun as printed in its dictionary form takes its article before it; an inflected one has it before its form. */}
          {run === null && facts.article && !facts.base && <span class="word-panel-low-article book-lang" lang={lang}>{facts.article}</span>}
          <span id={POPUP_NAME_ID} class={`word-panel-low-word book-lang${name?.kind === 'name' ? ' word-panel-low-name' : ''}`} lang={lang} dir="auto">
            {run === null ? <WordReading word={word} reading={facts.reading} lang={lang} /> : run}
            {run === null && facts.hanja && !facts.base && <span class="word-panel-low-hanja">({facts.hanja})</span>}
          </span>
          {/* Listen beside the word it says, as on the computer's word card (word panel focus group, 9 Dec). */}
          {actions && run === null && <ListenButton say={actions.say} lang={lang} />}
          {run === null && facts.base && !card && (
            <span class="word-panel-low-base book-lang" lang={lang} dir="auto">
              {facts.article && <span class="word-panel-low-article-inline">{facts.article} </span>}
              <WordReading word={facts.base} reading={facts.baseReading} lang={lang} />
              {facts.hanja && <span class="word-panel-low-hanja">({facts.hanja})</span>}
            </span>
          )}
          {run === null && facts.plural && (
            <span class="word-panel-low-plural book-lang" lang={lang}>
              · plural {facts.plural}
            </span>
          )}
          {run === null && facts.after && (
            <span class="word-panel-low-plural book-lang" lang={lang} dir="auto">
              · {facts.after}
            </span>
          )}
          {run !== null ? (
            // Short, so that the whole name and Ignore all of it fit beside it on a phone.
            <span class="word-panel-low-gloss word-panel-low-fact">Is it a name?</span>
          ) : name?.kind === 'name' ? (
            <span class="word-panel-low-gloss word-panel-low-fact">ignored</span>
          ) : covered ? (
            <button
              type="button"
              class="panel-button word-panel-low-show"
              onClick={(event) => {
                event.stopPropagation();
                onShow();
              }}
            >
              Show definition
            </button>
          ) : card ? (
            ownSense && (
              <span class="word-panel-low-gloss" dir="auto">
                {lineText(result, ownSense, null, word, lang)}
              </span>
            )
          ) : (
            // "Looking up…" only after a wait worth showing; the definition fades in if it was seen (motion round 8).
            <span class={`word-panel-low-gloss${looking ? ' hl-wait-words' : arrived ? ' hl-arrived' : ''}`} dir="auto">
              {lineText(result, sense, machine, word, lang, name?.kind === 'word')}
            </span>
          )}
          {/* The dictionary could not be reached or was too slow: the way to ask again, on the line that says so. */}
          {run === null && !covered && !sense && !machine && result !== null && !result.ok && result.reason !== 'not-found' && (
            <button
              type="button"
              class="panel-button word-panel-low-retry"
              onClick={(event) => {
                event.stopPropagation();
                retryDefinition();
              }}
            >
              Try again
            </button>
          )}
        </div>
        {/* With a row of buttons under the line, Open in Vocabulary ends that row and the line keeps its whole width for the
            definition (Ane, 10 Dec). */}
        {!actions && <OpenInVocabulary onPress={onVocabulary} />}
      </div>
      {/* A single word's Ignore and Stop ignoring are beside the levels (R18 Q7); the line keeps the whole name's Ignore. */}
      {name?.kind === 'run' && <NameButton name={name} />}
      {/* A grammar pattern's words it is built around, each with its definition, as on the pattern's own sheet: the
          meaning of "empujar" in "comenzó a empujar" is needed to read it (Ane, 13 Dec). */}
      {card && expression && <PatternCard name={card.name} pieces={card.pieces} definition={card.definition} lang={lang} level={card.level} tapped={word} onOpen={expression.onShow} />}
      {!card && !covered && !name && expression?.slots && expression.slots.length > 0 && <SlotWordLines slots={expression.slots} lang={lang} />}
      {/* The expression is offered as a phrase is when its words are selected: its sheet, where a level saves it. */}
      {!card && !name && !covered && expression && (
        <button
          type="button"
          class="panel-button word-panel-low-phrase-button"
          title={`Show the whole phrase (${ACTION_KEYS.wholePhrase})`}
          aria-keyshortcuts={ACTION_KEYS.wholePhrase}
          onClick={(event) => {
            event.stopPropagation();
            expression.onShow();
          }}
        >
          Show the whole phrase
        </button>
      )}
      {/* One row under the line at most: the name comes first, as its choice is asked of the reader. The word's other
          dictionary form is chosen on the Fix screen only ("Looked up as", Ane, 10 Dec). */}
      {/* A word with no definition (asked "Is it a name?" on the line) keeps it: its grammar is all the help it has. */}
      {parts && (!name || name.kind === 'word') && !expression && <WordPartsLine parts={parts} lang={lang} />}
      {/* Above the buttons, as a translation is: either can come after the panel has opened. */}
      {!covered && !sense && !machine && result !== null && !result.ok && result.reason === 'not-found' && packWouldHelp(lang) && <PackOffer lang={lang} />}
      {asksHanja && actions && <HanjaQuestion {...asksHanja} onResize={actions.onResize} />}
      {/* Last, right above the levels: what comes late stands above it, so that its buttons stay where they are. */}
      {actions && <ActionRow actions={actions} onVocabulary={onVocabulary} />}
    </div>
  );
}

/** A fixed expression as a card: its words as printed, and the definition the line would show for it. */
function expressionCard(expression: { text: string; printed?: string; definition?: string }, sense: Sense | null): ShownPattern | null {
  const printed = expression.printed ?? expression.text;
  const definition = sense?.expression ? meaningParts(sense.text).gloss : (expression.definition ?? '');
  return printed && definition ? { name: expression.text, pieces: [{ own: printed }], definition, level: null } : null;
}

/** A grammar pattern where it is read: its pieces on the page, its definition, and its saved level (null: not saved). */
export interface ShownPattern {
  name: string;
  pieces: readonly PatternPiece[];
  definition: string;
  level: Level | null;
}

/** Listen, a round button beside the word: its own press, which does not open the page. */
function ListenButton({ say, lang }: { say: string; lang: string }) {
  // While HiLight's voice downloads or speaks for the first time, the button shows it is working, its download filling it
  // as Translate the sentence's does.
  const working = voiceWorking.value?.lang === lang ? voiceWorking.value : null;
  return (
    <button
      type="button"
      class={working ? 'panel-button word-panel-low-listen word-panel-low-working' : 'panel-button word-panel-low-listen'}
      aria-busy={working !== null}
      style={working?.fraction ? { '--done': `${Math.round(working.fraction * 100)}%` } : undefined}
      aria-label="Listen"
      title={working?.fraction ? `Downloading the voice: ${Math.round(working.fraction * 100)}%` : `Listen (${ACTION_KEYS.listen})`}
      aria-keyshortcuts={ACTION_KEYS.listen}
      onClick={(event) => {
        event.stopPropagation();
        void listen(say, lang);
      }}
    >
      <Icon name="play" />
    </button>
  );
}

/**
 * Translate the sentence and Fix under the line (WP2), right above the levels. Each button is its own press, which does not open the page. Translate the sentence shows the translation above the row,
 * which stays put; pressed again, it hides it.
 */
function ActionRow({ actions, onVocabulary, times = null, lead = null }: { actions: LowActions; onVocabulary: (() => void) | null; times?: number | null; lead?: ComponentChildren }) {
  const [translating, setTranslating] = useState(false);
  // Add to your lists (TP2), open above the row as the translation is, so the buttons stay under the finger.
  const [picking, setPicking] = useState(false);
  // The translation's progress, drawn inside its button: -1 translating, 0 to 1 downloading, null not working.
  const [working, setWorking] = useState<number | null>(null);
  const { say, sentence, onFix, onResize, onHold, lists } = actions;
  useEffect(() => {
    setTranslating(false);
    setPicking(false);
    setWorking(null);
  }, [say, sentence, lists?.item]);
  useEffect(onResize, [translating, picking]);
  const busy = translating && working !== null;
  return (
    <div class="word-panel-low-actions-wrap" onClick={(event) => event.stopPropagation()}>
      {/* Above the row, so that the sheet grows upwards for it and the buttons stay under the finger (press in place). */}
      {translating && sentence !== null && (
        <div class="word-panel-low-translation">
          <PhraseTranslation text={sentence} noun="sentence" onResize={onResize} compact onWorking={setWorking} />
        </div>
      )}
      {picking && lists && <ListsPicker lang={lists.lang} item={lists.item} onResize={onResize} onClose={() => setPicking(false)} />}
      <div class="word-panel-low-actions">
        {/* What a phrase with no definition needs (Download or Google Translate, and Add a definition), first in the row,
            so that the round buttons stand beside them rather than alone on a row of their own (14 Dec). */}
        {lead}
        {sentence !== null && (
          <button
            type="button"
            class={busy ? 'panel-button word-panel-low-translate word-panel-low-working' : 'panel-button word-panel-low-translate'}
            aria-pressed={translating}
            aria-busy={busy}
            aria-label="Translate the sentence"
            title={`Translate the sentence (${ACTION_KEYS.translate})`}
            aria-keyshortcuts={ACTION_KEYS.translate}
            style={busy && working > 0 ? { '--done': `${Math.round(working * 100)}%` } : undefined}
            onClick={() => {
              if (!translating) onHold?.();
              setTranslating(!translating);
              setPicking(false);
            }}
          >
            {/* Its progress fills the button from its start, so that no line comes and goes above it and the button keeps its
                width (word panel check, 8 Dec). While it works it says so in the words the large panel's line uses,
                "Translating…": a tinted button alone read as pressed, with nothing coming (R23 tomas-2). Both
                labels stand in one place, so the button keeps the longer one's width. The sheet's live region says
                the progress aloud. */}
            <span class="word-panel-low-translate-words" aria-hidden="true">
              <span class={busy ? 'word-panel-low-translate-off' : undefined}>Translate the sentence</span>
              <span class={busy ? undefined : 'word-panel-low-translate-off'}>Translating…</span>
            </span>
          </button>
        )}
        {/* The round buttons, one group at the row's end: where Translate the sentence leaves no room beside them, they
            go on the next line together. */}
        <span class="word-panel-low-round">
          {/* A phrase's count in the book: the book's icon and a number, at the row's end beside Open in Vocabulary (Ane,
              10 Dec: words beside Translate the sentence read as "translate it once"). On the line, not raised: no
              superscript counts. It fades in once counted, in room the row keeps free, so nothing moves under the finger. */}
          {times !== null && (
            <span class="word-panel-low-times hl-arrived" role="img" aria-label={times === 1 ? 'Once in this book' : `${formatCount(times)} times in this book`} title={times === 1 ? 'Once in this book' : `${formatCount(times)} times in this book`}>
              {/* A repeat sign and "×4" (walkthrough, 10 Dec: two readers took the book's icon and "4" for a page number;
                  four simulated readers all read this as "comes 4 times"). */}
              <Icon name="repeat" />
              <span aria-hidden="true">×{formatCount(times)}</span>
            </span>
          )}
          {/* Fix is drawn, as on the full panel's Fix tab: a marked word and a pencil (Ane, 10 Dec). */}
          {onFix && (
            <button type="button" class="panel-button word-panel-low-fix" aria-label="Fix" title={`Fix (${ACTION_KEYS.fix})`} aria-keyshortcuts={ACTION_KEYS.fix} onClick={onFix}>
              <Icon name="tab-fix" />
            </button>
          )}
          {/* Lists (TP2): lines with a plus, a round button with no word, as Fix and Open in Vocabulary are (Ane, 13 Dec). */}
          {lists && (
            <button
              type="button"
              class="panel-button word-panel-low-lists"
              aria-label="Add to your lists"
              title={`Add to your lists (${ACTION_KEYS.lists})`}
              aria-keyshortcuts={ACTION_KEYS.lists}
              aria-pressed={picking}
              onClick={() => {
                if (!picking) onHold?.();
                setPicking(!picking);
                setTranslating(false);
              }}
            >
              <Icon name="lists" />
            </button>
          )}
          {onVocabulary && <OpenInVocabulary onPress={onVocabulary} />}
        </span>
      </div>
    </div>
  );
}

/**
 * Open in Vocabulary (WP3): what a tap on the line does, as a button of its own. It wears Vocabulary's icon, so it is not
 * taken for the next-word › near it.
 */
function OpenInVocabulary({ onPress }: { onPress: () => void }) {
  return (
    <button
      type="button"
      class="panel-button word-panel-low-open"
      aria-label="Open in Vocabulary"
      title={`Open in Vocabulary (${ACTION_KEYS.vocabulary})`}
      aria-keyshortcuts={ACTION_KEYS.vocabulary}
      onClick={(event) => {
        event.stopPropagation();
        pressedFirst(onPress)(event);
      }}
    >
      <Icon name="vocabulary" />
    </button>
  );
}

/** The line's name button, at its right end (NM2): its own press, which does not open the full panel. */
function NameButton({ name }: { name: LowName }) {
  const label = name.kind === 'name' ? 'Stop ignoring' : 'Ignore all of it';
  return (
    <button
      type="button"
      class="panel-button word-panel-low-name-button"
      aria-keyshortcuts={ACTION_KEYS.ignore}
      onClick={(event) => {
        event.stopPropagation();
        if (name.kind === 'name') name.onTakeBack();
        else name.onName();
      }}
    >
      {label}
    </button>
  );
}

/** The definition, or what stands in its place. */
function lineText(result: LookupResult | null, sense: Sense | null, machine: string | null, word: string, lang: string, nameOffered = false): string | JSX.Element {
  // A compound's parts or an expression's name in the book's face, the English in the line's ("voks wax + barn child").
  if (sense) return <DefinitionText text={meaningParts(sense.text).gloss} word={word} lang={lang} />;
  if (!result) return 'Looking up…';
  // Read off the sentence translation: one line has room for its icon only, which says where it came from.
  if (machine) return <FromSentence text={machine} short />;
  // The dictionary has the word, but none of its senses is meant here: the line offers it as a name (round 9).
  if (result.ok && nameOffered) return 'Is it a name?';
  if (!result.ok && result.reason === 'offline') return 'Could not reach the dictionary';
  if (!result.ok && result.reason === 'timeout') return 'The dictionary took too long';
  return NO_DEFINITION;
}

/**
 * What a phrase's line says while the download its Download button started runs: how much has arrived, then that it
 * translates. Before the first progress comes, the download is said to be starting, not "Translating…".
 */
function downloadingLine(progress: number, arrived: boolean): string {
  if (progress >= 0) return `Downloading: ${percentText(progress)}`;
  return arrived ? 'Translating…' : 'Downloading…';
}

/**
 * A phrase's low line (as a word's, stories LP1 to LP7): the phrase in the book's face on its first line, its
 * definition under it with its source (PD1), each cut with an ellipsis. With no definition, the second line says
 * "No translation yet:" and why (PD3), and a row of buttons under it offers what can fix it: Download (which starts
 * it at once, the line having named it: A-009), Google Translate, and Add a definition, which opens a one-line box in its place (PD4).
 */
export function PhraseLowLine(props: {
  text: string;
  lang: string;
  /** The definition to show: saved, written by the reader, or found in the dictionary; null when none. */
  definition: ShownDefinition | null;
  /** A grammar pattern's words it is built around on the page, by dictionary form ("mantener"): each with its own definition under the line. */
  slots?: readonly SlotWord[];
  /** The dictionary is still being asked. */
  looking: boolean;
  /** The phrase is saved: the line adds what happens next (PD3). */
  saved: boolean;
  covered: boolean;
  onShow(): void;
  /** Hears a translation made here, which the sheet keeps with the phrase. */
  onTranslated(text: string): void;
  /** Keeps the reader's own definition (an empty box keeps nothing). */
  onOwn(text: string): void;
  /** The sentence around the phrase, for Translate the sentence; null when there is none. */
  sentence: string | null;
  /** Opens a saved phrase in Vocabulary's Phrases; null while the phrase is not saved. */
  onVocabulary: (() => void) | null;
  onResize(): void;
  /** Just before the sentence's translation opens (see LowActions). */
  onHold?: () => void;
  /** How many times the phrase is in the book; null until counted, or for none. */
  times?: number | null;
  /** A grammar pattern on the page, shown as its card in the line's place (pattern panel round, 17 Dec). */
  pattern?: ShownPattern | null;
  /** The grammar pattern a phrase picked by hand is an instance of, said under its line: the phrase is saved as picked. */
  inPattern?: { name: string; definition: string } | null;
}) {
  const { text, lang, definition, slots = [], looking, saved, covered, onShow, onTranslated, onOwn, sentence, onVocabulary, onResize, onHold, times = null } = props;
  const card = !covered && props.pattern ? props.pattern : null;
  const made = useLineTranslation(definition?.source === 'Translation' ? null : text, lang, sentence);
  useEffect(() => {
    if (made.kind === 'done') onTranslated(made.text);
  }, [made]);
  // Download pressed: the download starts at once and the translation follows, in the line itself (A-009).
  const [fetching, setFetching] = useState(false);
  // The download's progress, said in the line where "Download needed" stood: 0 to 1 downloading, -1 translating
  // (or not yet started), null not working. No second line comes and goes under it, so the panel keeps its height.
  const [progress, setProgress] = useState<number | null>(null);
  const downloaded = useRef(false);
  // The translation made after that download: the line shows it at once, saved or not (Ane, 18 Dec: the line still
  // said "Download needed" with the translation under it).
  const [fetched, setFetched] = useState<string | null>(null);
  // Why the download or its translation stopped: the line says it failed, the whole reason is its title, and Download
  // is offered again (it went back to "Download needed", as if nothing had been tried).
  const [failure, setFailure] = useState<string | null>(null);
  const shown = definition ?? (made.kind === 'done' ? translationShown(made.text) : fetched !== null ? translationShown(fetched) : null);
  const reason = useNoTranslation(lang, shown === null && !looking && made.kind === 'none');
  const [box, setBox] = useState<string | null>(null);
  useEffect(() => {
    setBox(null);
    setFetching(false);
    setProgress(null);
    setFetched(null);
    setFailure(null);
    downloaded.current = false;
  }, [text]);
  const wentAway = useBackFromLink(() => setBox(''));
  const working = fetching && progress !== null;
  const standIn = working
    ? downloadingLine(progress, downloaded.current)
    : looking || made.kind === 'working'
      ? 'Looking up…'
      : failure !== null && reason?.kind === 'download'
        ? 'Download failed. Try again.'
        : reason
          ? shortLine(reason, languageName(lang), saved)
          : '';
  // The whole line, with what happens next once saved, for the line's title and screen readers.
  const whole =
    failure !== null && !working && reason?.kind === 'download'
      ? failure
      : reason && !working && !looking && made.kind !== 'working'
        ? noTranslationLine(reason, languageName(lang), saved)
        : standIn;
  const missing = shown === null && reason !== null;
  // What a missing definition needs (PD3, PD4), unless the reader writes their own. While the download runs, its
  // button stays where it was pressed, greyed out, so that the row and the panel keep their place; the line says how far it is.
  const needs =
    !covered && missing && box === null ? (
      <span class="phrase-low-actions">
        {reason.kind === 'download' && (
          <button type="button" class="panel-button" aria-disabled={fetching} aria-busy={fetching} onClick={() => setFetching(true)}>
            Download
          </button>
        )}
        {reason.kind === 'none' && (
          <a class="panel-button" href={translationLink(text, lang, targetLanguage(lang))} target="_blank" rel="noopener noreferrer" onClick={wentAway}>
            Google Translate
            <Icon name="out" class="btn-arrow" />
          </a>
        )}
        <button type="button" class="panel-button" onClick={() => setBox('')}>
          Add a definition
        </button>
      </span>
    ) : null;
  return (
    <>
      {/* The word's line and button row (Ane, 10 Dec: the phrase's panel looked like another app's): the phrase, Listen and
          its definition on one line, Translate the sentence and Open in Vocabulary under it. Only what a phrase lacks
          differs: no Fix, and Open in Vocabulary once it is saved. */}
      <div class="word-panel-low word-panel-low-phrase" style={{ '--panel-book-size': `${fontSize.value}px` }}>
        <div class="word-panel-low-line">
        {/* A new row for each phrase, as for each word (see LowLine). */}
        {card ? (
          // The pattern as read here, filled in with this sentence, heads its panel; the level row marks the pattern.
          <div key={text} class="word-panel-low-row pattern-card-row" dir={isRightToLeft(lang) ? 'rtl' : undefined}>
            <PatternCard name={card.name} pieces={card.pieces} definition={card.definition} lang={lang} level={card.level} nameId={POPUP_NAME_ID} />
            <ListenButton say={card.pieces.map((piece) => ('own' in piece ? piece.own : piece.gap)).join('')} lang={lang} />
          </div>
        ) : (
        <div key={text} class="word-panel-low-row" dir={isRightToLeft(lang) ? 'rtl' : undefined}>
          <span id={POPUP_NAME_ID} class="word-panel-low-word book-lang" lang={lang} dir="auto">
            {text}
          </span>
          <ListenButton say={text} lang={lang} />
          {covered ? (
            <button
              type="button"
              class="panel-button word-panel-low-show"
              onClick={(event) => {
                event.stopPropagation();
                onShow();
              }}
            >
              Show definition
            </button>
          ) : shown ? (
            // Where it comes from is said on the full panel, as for a word: the line holds the definition only.
            <span class="word-panel-low-gloss word-panel-low-definition" dir="auto">
              {shown.shown}
            </span>
          ) : (
            <span class="word-panel-low-gloss word-panel-low-fact" title={whole || undefined} aria-label={whole || undefined}>
              {working && reason ? (
                // As wide as the line it replaces, so that the line stays beside the phrase or under it as it was.
                <span class="phrase-low-progress" data-room={shortLine(reason, languageName(lang), saved)}>
                  <span>{standIn}</span>
                </span>
              ) : (
                standIn
              )}
            </span>
          )}
        </div>
        )}
        </div>
      </div>
      {!card && !covered && props.inPattern && (
        <p class="word-panel-low-pattern">
          Grammar pattern <span class="book-lang" lang={lang}>{props.inPattern.name}</span>
          {props.inPattern.definition && `: ${props.inPattern.definition}`}
        </p>
      )}
      {!card && !covered && slots.length > 0 && <SlotWordLines slots={slots} lang={lang} />}
      {!covered && box !== null ? (
        <DefinitionBox
          class="phrase-low-box"
          buttonClass="panel-button"
          initial={box}
          // A phrase is saved only when a level is picked: the box says so before the reader writes (promise A-004).
          placeholder={saved ? 'Your definition' : 'Your definition, saved when you pick a level'}
          onDone={(own) => {
            setBox(null);
            onOwn(own);
          }}
          onLeave={() => setBox(null)}
        />
      ) : null}
      {/* What a missing definition needs comes first, right under the line, in the row every word has. */}
      {/* Translating the sentence needs the same download as the phrase: Download, right above, says so once. */}
      {(needs !== null || (sentence !== null && !(missing && reason?.kind === 'download')) || onVocabulary || times !== null) && (
        <ActionRow actions={{ say: text, sentence: missing && reason?.kind === 'download' ? null : sentence, onResize, onHold }} onVocabulary={onVocabulary} times={times} lead={needs} />
      )}
      {/* Drawn while the download runs, though it shows nothing: the progress is said in the line.
          Last, so that it parts nothing that stands 8 px under the line. */}
      {!covered && fetching && missing && (
        <div class="word-panel-low-translation phrase-low-download">
          <PhraseTranslation
            text={text}
            sentence={sentence}
            noun="phrase"
            saved={saved}
            language={lang}
            compact
            startDownload
            onResize={onResize}
            onWorking={(now) => {
              if (now !== null) setFailure(null);
              if (now !== null && now >= 0) downloaded.current = true;
              setProgress(now);
            }}
            onTranslated={(translated) => {
              setFetched(translated);
              onTranslated(translated);
            }}
            onNone={(why) => {
              setFailure(why ?? null);
              setFetching(false);
            }}
          />
        </div>
      )}
    </>
  );
}

/**
 * A word a grammar pattern is built around, under the pattern's line: its dictionary form in the book's face and its
 * definition, as the word's own panel gives it ("mantener  to keep, to maintain"), so the phrase as read can be put together.
 */
/**
 * The words a pattern is built around, one row each. A long pattern has many (趁河馬從水裡出來吃草的時候: seven), so the
 * rows scroll in a box of their own: the panel stays low enough for the whole phrase to show above it, and Show the
 * whole phrase and the buttons under the rows stay in place (Ane, 17 Dec 2026).
 */
function SlotWordLines({ slots, lang }: { slots: readonly SlotWord[]; lang: string }) {
  return (
    <div class="word-panel-low-slots">
      {slots.map((slot) => (
        <SlotWordLine key={slot.word} slot={slot} lang={lang} />
      ))}
    </div>
  );
}

function SlotWordLine({ slot, lang }: { slot: SlotWord; lang: string }) {
  const { word } = slot;
  // Looked up as the word's own panel looks it up: by the form the analyser gives, where it gives one (see SlotWord).
  const result = useLookup(lang, slot.lookup ?? word, 0);
  // The analyser's own definition comes first, as on the word's own line (wordSenses); then the dictionary's.
  const own = glossSenses(slot.gloss)[0];
  const definition = own ? meaningParts(own.text).gloss : result?.ok ? shortGloss(result.entry) : '';
  const gloss = definition || (result === null ? 'Looking up…' : NO_DEFINITION);
  const found = definition !== '';
  return (
    <div class="word-panel-low word-panel-low-slot" style={{ '--panel-book-size': `${fontSize.value}px` }}>
      <div class="word-panel-low-row" dir={isRightToLeft(lang) ? 'rtl' : undefined}>
        <span class="word-panel-low-word word-panel-low-slot-word book-lang" lang={lang} dir="auto">
          {word}
        </span>
        <span class={`word-panel-low-gloss ${found ? 'word-panel-low-definition' : 'word-panel-low-fact'}`} dir="auto">
          {gloss}
        </span>
      </div>
    </div>
  );
}
