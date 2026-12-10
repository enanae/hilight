/**
 * A phrase's panel (story R12), the word panel's layout (DefinitionPopup.tsx draws the sheet or card around it):
 * the phrase with ▶ and "phrase" in the header, the view of the tab picked, and the bottom band with the four tabs
 * (Here or Recall, Words, Also seen, Note), the level buttons and ‹ Close ›.
 *
 * - A new phrase opens with no level picked; picking any level saves it, Unknown included. Closed, or left with Next,
 *   without a level, it is not saved (Ane, 4 Dec, in place of story M4): only a level the reader picks saves it.
 * - Here shows the phrase's translation as its definition, the few words of its sentence with the phrase marked, and
 *   "Translate the sentence" just above the tabs. A Learning phrase opens on Recall, its translation covered.
 * - Words lists its words, each with its own mark and first definition; tapping one opens it. A saved phrase can be
 *   forgotten at the foot of this tab.
 * - Also seen lists other shapes of the phrase met in the book, each with "Same expression?"; pressed, the shape
 *   counts as this phrase wherever it is met.
 * - Note is the phrase's note; a phrase not saved yet is saved by its first note, as Unknown.
 */
import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { displayLevel } from '../../levels/config';
import { peekDefinition } from '../../dictionary/definition-memory';
import { limiter } from '../../dictionary/limit';
import { lookupWord } from '../../dictionary/lookup';
import { phraseId, phraseStore, phrasesVersion, setPhraseNote, type SavedPhrase } from '../../phrases/store';
import { backToPhrase, phrase as phraseSignal, phraseText, piecesOf, viewPhraseWord, type Phrase, type PhraseLimit } from '../../phrases/selection';
import { forms } from '../../phrases/forms';
import { countedBefore, isKept, shapesInBook, timesInBook, type SeenShape } from '../../phrases/also-seen';
import { withVariant, withoutVariant } from '../../phrases/variants';
import { isVocabularySpan } from '../../reader/highlighter';
import { normalizeWord } from '../../text/tokenizer';
import { type DictionaryEntry, type Level, type LookupResult } from '../../types';
import { PopupLayout } from './PopupLayout';
import { vocabulary } from '../../vocab/vocabulary';
import { defineWord, openPhraseInVocabulary, pressedWordSpan, reader } from '../actions';
import { partialAround } from '../../phrases/chunks';
import { chunksDrawn } from '../../phrases/recognise';
import { LikePhrase, selectionPartial } from './LikePhrase';
import { sentenceAround } from '../sentence';
import { coverLearning, language, levels } from '../state';
import { offerUndo } from '../popup-undo';
import { say } from '../announce';
import { phraseLevelChooser } from '../popup-keys';
import { coversLevel, showHeaderNote, clearHeaderNote, wordTab } from '../panel-state';
import { labelOf } from '../warm-up';
import { LevelMark, levelWord } from './LevelMark';
import { Icon } from './Icon';
import { PhraseTranslation } from './PhraseTranslation';
import { FromSentence } from './FromSentence';
import { sentenceParts } from './word-panel/sentence-window';
import { fittingSense, type SentenceTranslations } from '../sense-fit';
import { entryFittingSentence, useSentenceTranslations, wordFromSentence } from '../sentence-help';
import { pickedSense } from '../sense-picks';
import { definitionOf, NOTHING_FOUND, ownDefinition, shownOf, translationUnder, withFound, type Found, type ShownDefinition } from '../../phrases/definition';
import type { PhraseDefinition } from '../../phrases/db';
import { targetLanguage } from '../../translate/translator';
import { DefinitionBox, SourceLabel, useBackFromLink, useDictionaryEntry, useLineTranslation } from './word-panel/PhraseDefinition';
import { POPUP_NAME_ID } from './popup-ids';
import { PanelHead } from './word-panel/PanelHead';
import { PhraseLowLine } from './word-panel/LowLine';
import { joinPhrase, namePhrase, phraseJoinable } from '../word-mode';
import { definitionShown } from '../word-sheet';
import { PanelBand } from './word-panel/PanelControls';
import { HereSentence } from './word-panel/HereView';
import { NoteBox } from './word-panel/NoteTab';
import { hintOver, phraseWindow, windowInText, type SentenceWindow } from './word-panel/sentence-window';
import { levelSet, phraseSaved } from '../../sound/feedback';

/** At most two lookups at once for the word lines, as fetch-ahead does: the dictionary refuses bursts. */
const lineLookups = limiter(2);

/** What the panel says when the phrase was cut short. */
export function limitText(limit: PhraseLimit): string {
  return limit === 'words' ? 'A phrase can be up to 12 words long.' : 'A phrase cannot go past the end of a paragraph.';
}

export function PhraseSheet({
  corner,
  phrase,
  onResize,
  bodyRef,
  low = null,
}: {
  /** The sheet's handle (DefinitionPopup.tsx): placed after the header in the accessibility tree. */
  corner: ComponentChildren;
  phrase: Phrase;
  onResize(): void;
  bodyRef: Ref<HTMLDivElement>;
  /** On a phone, the low sheet (as a word's, stories LP1 to LP7): the one line, the levels and ‹ Close ›; a tap on the line opens the whole panel. */
  low?: { onOpen(): void } | null;
}) {
  useLayoutEffect(onResize, [phrase.limit, phrase.words]);
  phrasesVersion.value;
  // What was found while the panel is open (a translation, a dictionary entry, the reader's own), kept with the phrase
  // when it is saved (PD2, PD4).
  const found = useRef<Found>(NOTHING_FOUND);
  const lang = phrase.saved?.language ?? language.value;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void phraseStore.load(lang).then(() => setReady(true));
  }, [lang]);
  useLayoutEffect(onResize, [ready, wordTab.value]);
  // A sentence of one word is not a phrase to save (a phrase has two words or more): it has no level.
  const single = !phrase.saved && phrase.words.length < 2;
  const id = statusId(phrase, lang);
  const row = phraseStore.get(lang, id) ?? phrase.saved ?? null;
  // Named as printed where it was opened: a saved phrase met again in another wording ("no mostraban señales" for a
  // saved "no mostraba señales") shows the words on the page. Opened from the word list, it has none: its saved words.
  const text = phrase.words.length > 0 ? phrase.text : (row?.text ?? phrase.text);
  const savedWords = phrase.words.length > 0 ? phrase.words.map((w) => w.dataset.word ?? '').filter(Boolean) : (row?.words ?? []);
  const foundFor = useRef(id);
  if (foundFor.current !== id) {
    foundFor.current = id;
    found.current = NOTHING_FOUND;
  }
  // The phrase's own dictionary entry comes first (PD2); a saved phrase without one gets it when one is found.
  const dictionary = useDictionaryEntry(lang, text, savedWords, ready && !single && !phrase.sentence && !row?.definition);
  useEffect(() => {
    if (dictionary === null || dictionary === 'looking') return;
    found.current = { ...found.current, definition: found.current.definition ?? dictionary };
    keepFound(lang, id, { translation: null, definition: dictionary });
  }, [dictionary]);
  // The reader's own definition, written before the phrase is saved: kept with it when a level is picked (PD4).
  const [draft, setDraft] = useState<{ id: string; definition: PhraseDefinition } | null>(null);
  const own = draft?.id === id ? draft.definition : null;
  const shownDefinition = row ? definitionOf(row) : own ? shownOf(own) : dictionary && dictionary !== 'looking' ? shownOf(dictionary) : null;
  /** Keep the reader's own definition: on the saved phrase, or until a level is picked. */
  const keepOwn = (written: string) => {
    const definition = ownDefinition(written);
    if (!definition) return;
    found.current = { ...found.current, definition };
    if (row) void phraseStore.put({ ...row, definition });
    else setDraft({ id, definition });
  };
  const heard = (text: string) => {
    found.current = { ...found.current, translation: text };
    // A phrase of the page already saved without a translation gets this one.
    keepFound(lang, id, { translation: text, definition: null });
  };

  // Recall: a Learning phrase opens with its translation covered, decided once as it opens (story R7's rule).
  const recall = useRef<{ key: string; covered: boolean } | null>(null);
  const [, redraw] = useState(0);
  const key = `${id}|${phrase.anchorRect.left},${phrase.anchorRect.top}`;
  if (recall.current?.key !== key) recall.current = { key, covered: row !== null && coverLearning.peek() && coversLevel(row.level) };
  const covered = recall.current.covered;
  const uncover = () => {
    recall.current = { key, covered: false };
    redraw((n) => n + 1);
  };

  // The number keys choose a level here as in a word's panel (popup-keys.ts).
  useEffect(() => () => void (phraseLevelChooser.current = null), []);
  phraseLevelChooser.current = single || !ready ? null : (level) => void choose(level);

  async function choose(level: Level): Promise<void> {
    const before = phraseStore.get(lang, id) ?? null;
    if (before?.level === level) return;
    const next = before ? withFound({ ...before, level }, found.current) : rowFor(phrase, found.current, level);
    if (!next) return;
    await phraseStore.put(next);
    if (before) levelSet(level);
    else phraseSaved();
    const name = levelName(level);
    // Said by the page's live region only: setting a level shows no message (Ane, 9 Dec), the phrase's mark shows it.
    say(`${next.text}: ${name}`);
  }

  async function forget(): Promise<void> {
    const removed = await phraseStore.remove(lang, id);
    if (!removed) return;
    say(`${removed.text} was forgotten.`);
    offerUndo('Phrase forgotten', () => phraseStore.put(removed), { quiet: true });
  }

  // "Show the definition: When I tap" (Study page) covers a phrase's translation in the low line too, until it is shown.
  const [tappedFor, setTappedFor] = useState<string | null>(null);
  // Ignore beside the levels (R18 Q7): a phrase of several words not saved yet, such as a name, is set aside whole.
  const ignorable = phrase.words.length > 1 && !phrase.saved && !phrase.savedId && !phrase.stop && !phrase.sentence;
  // How many times it is in the book, on the low panel's button row: not for a sentence chosen whole.
  const times = useTimesInBook(phrase.sentence || single ? null : (row ?? pageRow(phrase, lang)), lang, low !== null);
  const band = (tabs: readonly string[] | null, before: ComponentChildren) => (
    <PanelBand
      before={before}
      tabs={tabs}
      level={row?.level ?? null}
      marks={!single && ready}
      label="Phrase level"
      onChoose={(level) => void choose(level)}
      ignore={{ onIgnore: ignorable ? namePhrase : null, forget: row && ready ? () => void forget() : undefined }}
    />
  );
  if (low) {
    return (
      <PopupLayout
        head={null}
        corner={corner}
        bodyRef={bodyRef}
        controls={band(null, null)}
      >
        <PhraseLowLine
          text={text}
          lang={lang}
          definition={shownDefinition}
          looking={dictionary === 'looking' || !ready}
          saved={row !== null}
          covered={covered || (definitionShown.value === 'tap' && tappedFor !== key)}
          onShow={() => {
            setTappedFor(key);
            if (covered) uncover();
          }}
          onTranslated={heard}
          onOwn={keepOwn}
          onOpen={low.onOpen}
          // A sentence chosen whole is its own translation: no Translate the sentence under it.
          sentence={phrase.sentence ? null : phrase.words[0] ? (sentenceAround(phrase.words[0], lang)?.text ?? null) : (row?.sentence ?? null)}
          onVocabulary={row ? () => openPhraseInVocabulary(row.text, row.id) : null}
          times={times}
          onResize={onResize}
        />
      </PopupLayout>
    );
  }

  const tab = wordTab.value;
  return (
    <PopupLayout
      head={
        <PanelHead
          heading={
            <div class="hl-popup-word book-lang phrase-text" lang={lang} dir="auto">
              <span id={POPUP_NAME_ID}>{text}</span>
            </div>
          }
          say={text}
          lang={lang}
          wordClass={single ? 'sentence' : phrase.sentence ? 'sentence' : 'phrase'}
        />
      }
      corner={corner}
      bodyRef={bodyRef}
      controls={band([covered ? 'Test' : 'Context', 'Words', 'Forms', 'Note'], null)}
    >
      {tab === 'meanings' ? (
        <PhraseWordsTab phrase={phrase} row={row} onResize={onResize} />
      ) : tab === 'forms' ? (
        <AlsoSeen phrase={phrase} row={row} lang={lang} onResize={onResize} saveFirst={() => saveUnknown(phrase, found.current, lang, id)} />
      ) : tab === 'note' ? (
        <NoteBox
          key={id}
          stored={row?.note ?? ''}
          printed={text}
          line="Saved with the phrase as you type."
          save={(note, before) => void keepNote(phrase, found.current, lang, id, note, before)}
        />
      ) : covered ? (
        <PhraseRecall row={row!} lang={lang} onShow={uncover} />
      ) : (
        <PhraseHere
          phrase={phrase}
          row={row}
          lang={lang}
          single={single}
          definition={shownDefinition}
          looking={dictionary === 'looking'}
          onResize={onResize}
          onTranslated={heard}
          onOwn={keepOwn}
        />
      )}
    </PopupLayout>
  );
}

/** A level's name as the reader wrote it, as on its button. */
function levelName(level: Level): string {
  return levels.value.find((l) => l.id === displayLevel(levels.value, level))?.name ?? levelWord(levels.value, level);
}

/**
 * Here (story R12): the phrase's translation as its definition, in large type; why the phrase was cut short, or that
 * the words are another shape of a saved phrase, under it; then the words of its sentence with the phrase marked, and
 * "Translate the sentence". A sentence (the S key) is its own translation, with no window under it.
 */
function PhraseHere(props: {
  phrase: Phrase;
  row: SavedPhrase | null;
  lang: string;
  single: boolean;
  definition: ShownDefinition | null;
  looking: boolean;
  onResize(): void;
  onTranslated(text: string): void;
  onOwn(text: string): void;
}) {
  const { phrase, row, lang, single, definition, looking, onResize, onTranslated, onOwn } = props;
  // The words selected are a partial match of a saved phrase: said here, as in a word's Here.
  chunksDrawn.value;
  const like = row || single ? null : selectionPartial(phrase.words, partialAround);
  const shown = phrase.sentence ? null : phrase.words.length > 0 ? phraseWindow(phrase.words, lang) : row?.sentence ? windowInText(row.sentence, row.text, lang) : null;
  return (
    <div class="here-view phrase-here" data-sheet-whole="">
      <div class="here-meaning phrase-meaning">
        <PhraseDefinitionPart
          key={row?.id ?? phrase.text}
          text={row?.text ?? phrase.text}
          noun={phrase.sentence ? 'sentence' : 'phrase'}
          definition={definition}
          under={row ? translationUnder(row) : null}
          looking={looking}
          saved={row !== null}
          onResize={onResize}
          onTranslated={onTranslated}
          onOwn={onOwn}
        />
      </div>
      {phrase.limit && <p class="here-where">{limitText(phrase.limit)}</p>}
      {like && <LikePhrase match={like} />}
      {shown && <HereSentence key={shown.sentence} window={shown} onResize={onResize} />}
    </div>
  );
}

/**
 * Recall for a Learning phrase (stories R7 and R12): a few words of the sentence it was saved from, the phrase
 * marked, that it is saved and at which level, and "Show translation" just above the tabs.
 */
function PhraseRecall({ row, lang, onShow }: { row: SavedPhrase; lang: string; onShow(): void }) {
  const hint: SentenceWindow | { before: string; word: string; after: string } | null = row.sentence ? (windowInText(row.sentence, row.text, lang) ?? hintOver(row.sentence, [row.text.split(/\s+/)[0] ?? ''], lang)) : null;
  return (
    <div class="here-view recall-view" data-sheet-whole="">
      {hint && (
        <p class="recall-hint book-lang" lang={lang} dir="auto">
          {hint.before}
          <mark class="here-word">{hint.word}</mark>
          {hint.after}
        </p>
      )}
      <p class="here-where">Saved as {levelName(row.level)}</p>
      <button type="button" class="panel-button recall-show" onClick={onShow}>
        Show translation
      </button>
    </div>
  );
}

/**
 * The phrase's definition in Here (PD1 to PD4): the definition with its source label (a translation under a dictionary
 * entry, labelled Translation), and Change; with none yet, the translation as today (asking about a download, or why
 * there is none), with Add a definition beside its buttons. Change and Add a definition open the one-line box.
 */
function PhraseDefinitionPart(props: {
  text: string;
  noun: 'phrase' | 'sentence';
  definition: ShownDefinition | null;
  /** A saved translation to show under a dictionary entry. */
  under: string | null;
  looking: boolean;
  saved: boolean;
  onResize(): void;
  onTranslated(text: string): void;
  onOwn(text: string): void;
}) {
  const { text, noun, definition, under, looking, saved, onResize, onTranslated, onOwn } = props;
  const lang = language.value;
  // Under a dictionary entry, a translation this device makes without a download (PD2).
  const made = useLineTranslation(definition?.source === 'Dictionary' && !under ? text : null, lang);
  useEffect(() => {
    if (made.kind === 'done') onTranslated(made.text);
  }, [made]);
  const translationBelow = under ?? (made.kind === 'done' ? made.text : null);
  const [box, setBox] = useState<string | null>(null);
  useLayoutEffect(onResize, [box !== null, definition?.shown, translationBelow]);
  const wentAway = useBackFromLink(() => setBox(''));
  const done = (written: string) => {
    setBox(null);
    onOwn(written);
  };
  const boxView = box !== null && <DefinitionBox initial={box} buttonClass="panel-button" onDone={done} onLeave={() => setBox(null)} />;
  if (definition) {
    return (
      <div class="phrase-definition">
        <p class="phrase-definition-text">
          <span>{definition.shown}</span>
          <SourceLabel source={definition.source} />
        </p>
        {translationBelow && (
          <p class="phrase-definition-under" lang={targetLanguage(lang)} dir="auto">
            <span class="definition-source-word">Translation</span>
            {translationBelow}
          </p>
        )}
        {boxView || (
          <div class="phrase-translation-actions">
            <button type="button" class="panel-button" onClick={() => setBox(definition.text)}>
              Change
            </button>
          </div>
        )}
      </div>
    );
  }
  if (looking) return <p class="hint">Looking up…</p>;
  return (
    <>
      <PhraseTranslation
        text={text}
        noun={noun}
        saved={saved}
        labelled
        onResize={onResize}
        onTranslated={onTranslated}
        onLink={wentAway}
        extra={(kind) =>
          box === null &&
          (kind === 'done' ? (
            <button type="button" class="panel-button" onClick={() => setBox('')}>
              Change
            </button>
          ) : (
            <button type="button" class="panel-button" onClick={() => setBox('')}>
              Add a definition
            </button>
          ))
        }
      />
      {boxView}
    </>
  );
}

/**
 * The note of a phrase that is saved (a phrase not saved has none): its text,
 * and how to store a new one; a note removed offers its undo.
 * Null for a phrase not saved.
 */
export function phraseNote(phrase: Phrase): { text: string | null; save(text: string): void } | null {
  phrasesVersion.value;
  const lang = phrase.saved?.language ?? language.value;
  const id = statusId(phrase, lang);
  const row = phraseStore.get(lang, id);
  if (!row) return null;
  return {
    text: row.note ?? null,
    save: (text) =>
      void setPhraseNote(phraseStore, lang, id, text).then((before) => {
        if (before && !text.trim()) offerUndo('Note removed', () => setPhraseNote(phraseStore, lang, id, before));
      }),
  };
}

/** Keep a note typed in the Note tab: a phrase not saved yet is saved first, as Unknown. */
async function keepNote(phrase: Phrase, found: Found, lang: string, id: string, note: string, before: string): Promise<void> {
  if (!phraseStore.get(lang, id)) {
    if (!note.trim()) return;
    if (!(await saveUnknown(phrase, found, lang, id))) return;
  }
  await setPhraseNote(phraseStore, lang, id, note);
  if (before.trim() && !note.trim()) offerUndo('Note removed', () => setPhraseNote(phraseStore, lang, id, before));
}

/** Save a phrase of the page not saved yet, as Unknown (a note or a shape kept with it saves it). Returns whether it is saved now. */
async function saveUnknown(phrase: Phrase, found: Found, lang: string, id: string): Promise<boolean> {
  if (phraseStore.get(lang, id)) return true;
  const row = rowFor(phrase, found, 0);
  if (!row) return false;
  await phraseStore.put(row);
  phraseSaved();
  return true;
}

/**
 * Store what was found on a saved phrase where it has nothing (it was saved while nothing could be found): a
 * dictionary entry where it has no definition, a translation where it has none (PD1). A phrase not saved is left alone.
 */
function keepFound(lang: string, id: string, found: Found): void {
  const row = phraseStore.get(lang, id);
  if (!row) return;
  const next = withFound(row, found);
  if (next !== row) void phraseStore.put(next);
}

/** The saved row for a phrase of the page: its words' saved forms, what was found for it, the sentence and the book. */
export function rowFor(phrase: Phrase, found: Found, level: Level): SavedPhrase | null {
  const lang = language.value;
  const words = phrase.words.map((w) => w.dataset.word ?? '').filter(Boolean);
  if (words.length < 2) return null;
  const book = reader.book.value?.title ?? null;
  return {
    language: lang,
    id: phraseId(words),
    text: phrase.text,
    words,
    translation: found.translation,
    ...(found.definition && { definition: found.definition }),
    sentence: phrase.words[0] ? (sentenceAround(phrase.words[0], lang)?.text ?? null) : null,
    book: book || null,
    level,
    saved: new Date().toISOString(),
  };
}

/**
 * The id whose level and note the panel shows. A chunk shows a saved phrase
 * whose words may be another inflection of the ones on the page; once that is
 * forgotten, the level is the page's words' own.
 */
export function statusId(phrase: Phrase, lang: string): string {
  const pageId = phraseId(phrase.words.map((w) => w.dataset.word ?? '').filter(Boolean));
  return phrase.saved?.id ?? (phrase.savedId && phraseStore.get(lang, phrase.savedId) ? phrase.savedId : pageId);
}

/**
 * Story RT2: a saved phrase whose ends were dragged becomes the new phrase. The new one takes over its level and
 * note, so its mark stays in the text, and the old one is forgotten, so it is not left behind as a second phrase.
 * A phrase already saved under the new words keeps its own. The header says the level kept, with Undo.
 */
export async function takeOverSavedPhrase(from: SavedPhrase, to: Phrase): Promise<void> {
  const lang = from.language;
  const next = rowFor(to, NOTHING_FOUND, from.level);
  if (!next || next.id === from.id || phraseStore.get(lang, next.id)) return;
  await phraseStore.put(from.note ? { ...next, note: from.note } : next);
  await phraseStore.remove(lang, from.id);
  say(`${next.text}: ${levelName(from.level)}`);
  showHeaderNote({
    text: `${next.text}: ${levelName(from.level)}`,
    undo: () => {
      clearHeaderNote();
      void phraseStore.remove(lang, next.id).then(() => phraseStore.put(from));
    },
  });
}

/**
 * The step back to the phrase, in the header of the definition of a word opened from the phrase's panel: "‹ " and the
 * phrase itself, cut short with … when it is long, as every step back names where it goes (round E).
 */
export function PhraseBack() {
  const p = phraseSignal.value;
  const span = pressedWordSpan();
  if (!p?.viewing || !span || !p.words.includes(span)) return null;
  return (
    <button type="button" class="btn btn-secondary btn-small phrase-back" aria-label={`Back to the phrase ${p.text}`} onClick={backToPhrase}>
      <Icon name="chevron-left" size={16} />
      <span class="phrase-back-label" lang={language.value} dir="auto">
        {p.text}
      </span>
    </button>
  );
}

/** One word's line: the entry once looked up, or the analyser's gloss; null while waiting. */
type Line = { entry: DictionaryEntry | null; gloss?: string; missing?: boolean };

/**
 * Words (story R12): one line per word of the phrase, each with its own mark and first definition, opening that word;
 * names and grammar words (Japanese particles) have no line. A saved phrase opened away from its page lists its saved
 * words with their marks, not to be opened. A saved phrase can be forgotten here.
 */
function PhraseWordsTab({ phrase, row, onResize }: { phrase: Phrase; row: SavedPhrase | null; onResize(): void }) {
  const lang = language.value;
  const spans = phrase.words.filter(isVocabularySpan);
  const [lines, setLines] = useState<Map<HTMLElement, Line>>(() => new Map());
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  useLayoutEffect(onResize, [lines]);
  useEffect(() => lookUpLines(spans, (span, line) => setLines((old) => new Map(old).set(span, line))), [spans.map((s) => s.dataset.word).join(' ')]);
  return (
    <div class="phrase-words-part">
      {spans.length > 0 ? (
        <ul class="phrase-words">
          {spans.map((span, i) => (
            <li key={i}>
              <WordLine span={span} line={lines.get(span) ?? null} />
            </li>
          ))}
        </ul>
      ) : (
        row && (
          <ul class="phrase-words">
            {row.words.map((word, i) => (
              <li key={i}>
                <span class="phrase-word">
                  <span class="phrase-word-head" lang={lang} dir="auto">
                    <LevelMark level={vocabulary.level(lang, word)}>{word}</LevelMark>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )
      )}
      {spans.length > 0 && <p class="panel-small-line">Tap a word to open it on its own.</p>}
      {phraseJoinable() && (
        // Story FX6: these words are one word, not a phrase. Placeholder text, for the writer.
        <div class="phrase-one-word">
          <button type="button" class="btn btn-secondary btn-small" onClick={joinPhrase}>
            Make it one word
          </button>
          <p class="panel-small-line">Then it is looked up and counted as one word.</p>
        </div>
      )}
    </div>
  );
}

/**
 * Also seen (story R12): the other shapes of the phrase met in the book, each with where, and "Same expression?";
 * pressed, the shape is kept as a variant of the phrase (saving a phrase not saved yet, as Unknown), and pressed
 * again, it is let go.
 */
function AlsoSeen({ phrase, row, lang, onResize, saveFirst }: { phrase: Phrase; row: SavedPhrase | null; lang: string; onResize(): void; saveFirst(): Promise<boolean> }) {
  const book = reader.book.value;
  const [shapes, setShapes] = useState<SeenShape[] | null>(null);
  const source = row ?? pageRow(phrase, lang);
  const sourceKey = source ? `${source.language}|${source.id}` : '';
  useEffect(() => {
    setShapes(null);
    if (!book || !source) return void setShapes([]);
    const controller = new AbortController();
    void forms
      .load(lang)
      .then(() => shapesInBook(book, lang, source, (word) => forms.formOf(lang, word), controller.signal))
      .then((found) => {
        if (!controller.signal.aborted) setShapes(found);
      })
      .catch(() => setShapes([]));
    return () => controller.abort();
  }, [book, sourceKey]);
  useLayoutEffect(onResize, [shapes]);

  async function toggle(shape: SeenShape): Promise<void> {
    const id = source?.id;
    if (!id || !(await saveFirst())) return;
    const before = phraseStore.get(lang, id);
    if (!before) return;
    const variant = { text: shape.text, words: shape.words, forms: shape.key.split(' '), sentence: shape.sentence, added: new Date().toISOString() };
    const kept = isKept(before, shape);
    // The button is its own undo: pressed again, it lets the shape go.
    await phraseStore.put(kept ? withoutVariant(before, variant) : withVariant(before, variant));
  }

  if (shapes === null) return <p class="panel-empty-line">Looking through the book…</p>;
  if (shapes.length === 0) return <p class="panel-empty-line">No other forms of this phrase in this book.</p>;
  return (
    <div class="also-seen">
      <ul class="also-seen-list">
        {shapes.map((shape) => {
          const kept = isKept(row, shape);
          const where = book ? labelOf(book, shape.sectionIndex) : null;
          return (
            <li key={shape.key} class="also-seen-row">
              <span class="also-seen-shape">
                <span class="also-seen-text book-lang" lang={lang} dir="auto">
                  {shape.text}
                </span>
                {where && <span class="also-seen-where">{where}</span>}
              </span>
              <button type="button" class="btn btn-secondary btn-small also-seen-same" aria-pressed={kept} onClick={() => void toggle(shape)}>
                {kept ? 'Same phrase' : 'Same phrase?'}
              </button>
            </li>
          );
        })}
      </ul>
      <p class="panel-small-line">Marked as the same phrase, so it counts as this phrase everywhere.</p>
    </div>
  );
}

/** The row a phrase of the page would be saved as, for looking for its shapes before it is saved. */
/**
 * How many times the phrase is in the open book (Ane, 10 Dec), counted after the panel has drawn and in slices, so
 * that it never holds the panel up; null until counted. A phrase counted before shows its count at once.
 */
function useTimesInBook(source: SavedPhrase | null, lang: string, wanted: boolean): number | null {
  const book = reader.book.value;
  const key = source ? `${source.language}|${source.id}|${source.variants?.length ?? 0}` : '';
  const known = wanted && book && source ? countedBefore(book, lang, source) : null;
  const [times, setTimes] = useState<{ key: string; n: number } | null>(null);
  useEffect(() => {
    if (!wanted || !book || !source || known !== null) return;
    const controller = new AbortController();
    void forms
      .load(lang)
      .then(() => timesInBook(book, lang, source, (word) => forms.formOf(lang, word), controller.signal))
      .then((n) => {
        if (n !== null && !controller.signal.aborted) setTimes({ key, n });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [book, key, wanted]);
  return known ?? (times?.key === key ? times.n : null);
}

function pageRow(phrase: Phrase, lang: string): SavedPhrase | null {
  const words = phrase.words.map((w) => w.dataset.word ?? '').filter(Boolean);
  if (words.length < 2) return null;
  return { language: lang, id: phraseId(words), text: phraseText(phrase.words), words, translation: null, sentence: null, book: null, level: 0, saved: '' };
}

/**
 * Look up the words' first definitions, two at a time, and hand each line over
 * as it comes. The analyser's gloss (Chinese, Japanese) and an entry this
 * session has read come at once. Returns a function that stops the lookups.
 */
function lookUpLines(spans: HTMLElement[], set: (span: HTMLElement, line: Line) => void): () => void {
  const lang = language.value;
  const controller = new AbortController();
  const give = (span: HTMLElement, line: Line) => {
    if (!controller.signal.aborted) set(span, line);
  };
  for (const span of spans) {
    const gloss = piecesOf([span]).find((piece) => piece.dataset.gloss)?.dataset.gloss;
    const key = lookupKey(span);
    const read = peekDefinition(lang, key);
    if (gloss || read) {
      give(span, { entry: read, ...(gloss && { gloss }) });
      continue;
    }
    void lineLookups(async () => {
      if (controller.signal.aborted) return;
      const result: LookupResult = await lookupWord(lang, key, { signal: controller.signal });
      give(span, result.ok ? { entry: result.entry } : { entry: null, missing: result.reason === 'not-found' });
    });
  }
  return () => controller.abort();
}

/** What the dictionary is asked for: the analyser's lookup form where it gives one, else the saved word. */
function lookupKey(span: HTMLElement): string {
  return piecesOf([span]).find((piece) => piece.dataset.lookup)?.dataset.lookup ?? span.dataset.word ?? '';
}

/**
 * The first definition of an entry: its own, else its dictionary form's, else the form it is ("plural of casa").
 * A dictionary form's own form-of lines are skipped too: Моя is мой "my", not "feminine nominative singular of мой".
 */
function firstDefinition(entry: DictionaryEntry): string | null {
  return (
    entry.definitions.find((d) => !d.formOf)?.text ??
    entry.lemmaDefinitions?.find((d) => !d.formOf)?.text ??
    entry.definitions[0]?.text ??
    null
  );
}

/** A word as printed on the page, from all its pieces. */
function printedOf(span: HTMLElement): string {
  return piecesOf([span]).map((piece) => piece.textContent ?? '').join('');
}

/**
 * What a word's line says after the word: the definition that fits the word in this sentence (sentence-help.ts), the
 * word's part of the sentence translation when the dictionary has none, why there is none, or a placeholder while it
 * is looked up.
 */
function lineDefinition(line: Line | null, translations: SentenceTranslations | null, wordClass?: string, picked: string | null = null): ComponentChildren {
  const shown =
    pickedIn(line, picked) ??
    (line?.gloss ? glossFitting(line.gloss, translations) : null) ??
    (line?.entry ? firstDefinition(entryFittingSentence(line.entry, translations, wordClass)) : null);
  if (shown) return shown;
  if (line === null) return <span class="hl-ph-line" aria-hidden="true" />;
  const fromSentence = wordFromSentence(translations);
  if (fromSentence) return <FromSentence text={fromSentence} short />;
  return line.missing ? 'No definition found' : 'Could not look up this word';
}

/** The meaning the reader picked for the word in its panel, where the word's entry or gloss still has it: the panel and the phrase say the same. */
export function pickedIn(line: Line | null, picked: string | null): string | null {
  if (!line || !picked) return null;
  const texts = [...(line.entry?.definitions ?? []), ...(line.entry?.lemmaDefinitions ?? [])].map((d) => d.text);
  const glossed = line.gloss?.split('\n').flatMap((reading) => (reading.split('\t').at(-1) ?? '').split(/[;；]/).map((text) => text.trim())) ?? [];
  return [...texts, ...glossed].includes(picked) ? picked : null;
}

/** Of the analyser's gloss (one line per reading, "reading\tsense; sense"), the sense the sentence fits, else the first. */
function glossFitting(gloss: string, translations: SentenceTranslations | null): string | null {
  const senses = gloss.split('\n').flatMap((reading) => (reading.split('\t').at(-1) ?? '').split(/[;；]/).map((text) => ({ text: text.trim(), partOfSpeech: '' })));
  const fitted = translations ? fittingSense(senses, translations) : -1;
  return fitted >= 0 ? senses[fitted]!.text : (gloss.split('\n')[0]?.split('\t').at(-1) ?? null);
}

/** A word's line, on one line: the word as printed, then its dictionary form where that differs and its first definition, cut at the edge. */
function WordLine({ span, line }: { span: HTMLElement; line: Line | null }) {
  const lang = language.value;
  const word = span.dataset.word ?? '';
  const printed = printedOf(span);
  // The dictionary form: the analyser's saved form (Japanese 食べる for 食べた), else the entry's lemma.
  const lemma = normalizeWord(printed, lang) !== word ? word : (line?.entry?.lemma ?? null);
  const showLemma = lemma !== null && lemma.toLowerCase() !== printed.toLowerCase();
  const around = sentenceParts(span, lang);
  const translations = useSentenceTranslations(around, lang);
  return (
    <button type="button" class="phrase-word" onClick={() => viewPhraseWord(span, defineWord)}>
      <span class="phrase-word-head" lang={lang} dir="auto">
        <LevelMark level={vocabulary.level(lang, word)}>{printed}</LevelMark>
      </span>
      {/* "vivir: to live": the dictionary form, where it is not the word as printed, then the definition. */}
      <span class={line === null ? 'phrase-word-meaning hl-placeholder' : 'phrase-word-meaning'}>
        {showLemma && (
          <span class="phrase-word-lemma" lang={lang} dir="auto">
            {lemma}:{' '}
          </span>
        )}
        {lineDefinition(line, translations, around?.wordClass, pickedSense(lang, word))}
      </span>
    </button>
  );
}
