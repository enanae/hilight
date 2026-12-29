/**
 * A phrase's panel (story R12): the low panel's layout, as a word's (DefinitionPopup.tsx draws the sheet or card around
 * it). The phrase, Listen and its definition on one line, the row of buttons under it, then the level buttons and the
 * moves. Its words, other shapes, note and history are on its page in Vocabulary (Ane, 10 Dec).
 *
 * - A new phrase opens with no level picked; picking any level saves it, Unknown included. Closed, or left with Next,
 *   without a level, it is not saved (Ane, 4 Dec, in place of story M4): only a level the reader picks saves it.
 * - A Learning phrase opens with its translation covered when the test on Learning words is on.
 */
import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { displayLevel } from '../../levels/config';
import { phraseId, phraseStore, phrasesVersion, type SavedPhrase } from '../../phrases/store';
import { phraseText, type Phrase, type PhraseLimit } from '../phrase-selection';
import { usePhrasePlaces } from './use-phrase-places';
import { type Level } from '../../types';
import { PopupLayout } from './PopupLayout';
import { openPhraseInVocabulary } from '../word-in-vocabulary';
import { reader } from '../book-reader';
import { sentenceAround } from '../sentence';
import { coverLearning, language, levels } from '../state';
import { offerUndo } from '../popup-undo';
import { say } from '../announce';
import { phraseCard } from '../phrase-card';
import { coversLevel, showHeaderNote, clearHeaderNote } from '../panel-state';
import { levelWord } from './LevelMark';
import { definitionOf, NOTHING_FOUND, ownDefinition, shownOf, withFound, type Found } from '../../phrases/definition';
import type { PhraseDefinition } from '../../phrases/db';
import { useDictionaryEntry } from './word-panel/PhraseDefinition';
import { PhraseLowLine } from './word-panel/LowLine';
import { MarkedPhrasePanel } from './word-panel/MarkedPhrase';
import { OwnPhrasePanel } from './word-panel/own/OwnPhrasePanel';
import { definitionWaits, ownPanel } from '../own-word-panel';
import { markedPhraseHere, type MarkedPhrase } from '../marked-phrase';
import { marksMoveOn, namePhrase, rememberLevel, stepWord } from '../word-mode';
import { fillInJustSaved } from '../../phrases/fill-in';
import { PanelBand } from './word-panel/PanelControls';
import { levelSet, phraseSaved } from '../sound-feedback';
import { patternDefinition, patternNamed, patternWords, type GrammarPattern } from '../../phrases/grammar-patterns';
import { chunkWordsAround, isSavedPattern } from '../../phrases/chunks';
import { keepApartFromPatterns } from '../fold-patterns';
import { patternPiecesBetween, patternSlotWords, slotWordOf } from '../expression-here';

/** What the panel says when the phrase was cut short. */
export function limitText(limit: PhraseLimit): string {
  return limit === 'words' ? 'A phrase can be up to 12 words long.' : 'A phrase cannot go past the end of a paragraph.';
}

/** The reader's own definitions of phrases not saved yet (`language|id`), until a level is picked (promise A-004). */
const drafts = new Map<string, PhraseDefinition>();

export function PhraseSheet({
  phrase,
  onResize,
  onHold,
  bodyRef,
  width,
  children,
}: {
  phrase: Phrase;
  onResize(): void;
  /** Just before the sentence's translation opens (see LowActions). */
  onHold?: () => void;
  bodyRef: Ref<HTMLDivElement>;
  width: number;
  /** What stands under the foot of a panel of the reader's own. */
  children?: ComponentChildren;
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
  useLayoutEffect(onResize, [ready]);
  // A sentence of one word is not a phrase to save (a phrase has two words or more): it has no level.
  const single = !phrase.saved && phrase.words.length < 2;
  const id = statusId(phrase, lang);
  const row = phraseStore.get(lang, id) ?? phrase.saved ?? null;
  // A grammar pattern is named as the dictionary writes it (〜なければならない), whatever its words on the page.
  const pattern = grammarOf(phrase, lang);
  // The words the pattern is built around, with their own definitions under the pattern's (Ane, 13 Dec: "tratar de +
  // infinitive, try to" did not say what "mantener" in "tratando de mantener" means).
  const slots = pattern ? patternSlotWords(phrase.words, pattern, lang).map(slotWordOf) : [];
  // A phrase picked by hand inside a pattern is saved as picked; the pattern is said under it (walks of 21 Dec 2026).
  const partOf = !pattern && phrase.inPattern ? patternNamed(lang, phrase.inPattern) : null;
  const inPattern = partOf ? { name: partOf.shown, definition: (patternDefinition(partOf).text.split(';')[0] ?? '').trim() } : null;
  // Named as printed where it was opened: a saved phrase met again in another wording ("no mostraban señales" for a
  // saved "no mostraba señales") shows the words on the page. Opened from the word list, it has none: its saved words.
  const text = pattern ? pattern.shown : phrase.words.length > 0 ? phrase.text : (row?.text ?? phrase.text);
  const savedWords = phrase.words.length > 0 ? phrase.words.map((w) => w.dataset.word ?? '').filter(Boolean) : (row?.words ?? []);
  const foundFor = useRef(id);
  if (foundFor.current !== id) {
    foundFor.current = id;
    found.current = NOTHING_FOUND;
  }
  // The phrase's own dictionary entry comes first (PD2); a saved phrase without one gets it when one is found.
  const dictionary = useDictionaryEntry(lang, text, savedWords, ready && !single && !phrase.sentence && !row?.definition && !pattern);
  useEffect(() => {
    if (dictionary === null || dictionary === 'looking') return;
    found.current = { ...found.current, definition: found.current.definition ?? dictionary };
    keepFound(lang, id, { translation: null, definition: dictionary });
  }, [dictionary]);
  // The reader's own definition, written before the phrase is saved: kept with it when a level is picked (PD4).
  // Kept for this visit to the app, not only while the panel is open: closing the panel, Next or a tap elsewhere does
  // not throw it away, and the phrase shows it again when chosen again (promise A-004).
  const draftKey = `${lang}|${id}`;
  const [, redrawDraft] = useState(0);
  const own = drafts.get(draftKey) ?? null;
  const setDraft = (definition: PhraseDefinition) => {
    drafts.set(draftKey, definition);
    redrawDraft((n) => n + 1);
  };
  const shownDefinition = row
    ? definitionOf(row)
    : own
      ? shownOf(own)
      : pattern
        ? shownOf(patternDefinition(pattern))
        : dictionary && dictionary !== 'looking'
          ? shownOf(dictionary)
          : null;
  /** The pattern as read on the page, for its card (pattern panel round, 17 Dec); null for a phrase, or one opened from Vocabulary. */
  const shownPatternOf = () => {
    const first = phrase.words[0];
    const last = phrase.words.at(-1);
    const pieces = pattern && first && last ? patternPiecesBetween(first, last, pattern, lang) : [];
    return pattern && pieces.length > 0 ? { name: pattern.shown, pieces, definition: shownDefinition?.shown ?? pattern.definition, level: row?.level ?? null } : null;
  };
  /** Keep the reader's own definition: on the saved phrase, or until a level is picked. */
  const keepOwn = (written: string) => {
    const definition = ownDefinition(written);
    if (!definition) return;
    found.current = { ...found.current, definition };
    if (row) void phraseStore.put({ ...row, definition });
    else setDraft(definition);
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

  // Ignore beside the levels (R18 Q7): a phrase of several words not saved yet, such as a name, is set aside whole.
  const ignorable = phrase.words.length > 1 && !phrase.saved && !phrase.savedId && !phrase.sentence && !pattern;
  const onIgnore = ignorable && !row ? namePhrase : null;
  // The keys do here what the buttons do (popup-keys.ts).
  useEffect(() => () => void (phraseCard.current = null), []);
  phraseCard.current = { giveLevel: single || !ready ? null : give, ignore: onIgnore };

  /** A level given with a button or a key; with `move`, then the next word at once, as after a word's (Ane, 3 Dec). */
  function give(level: Level, move = false): void {
    const saving = choose(level);
    if (!move) return;
    stepWord(1);
    // The card is gone, and with it what it was still looking up for the phrase (a pattern has its definition already).
    if (!pattern) void saving.then(() => fillInJustSaved(lang, id)).catch(() => {});
  }

  async function choose(level: Level): Promise<void> {
    rememberLevel(level);
    const before = phraseStore.get(lang, id) ?? null;
    if (before?.level === level) return;
    // The reader's own definition, written on an earlier visit to this phrase, is kept with it too (promise A-004).
    const seen = own && !before ? { ...found.current, definition: own } : found.current;
    const next = before ? withFound({ ...before, level }, seen) : rowFor(phrase, seen, level);
    if (!next) return;
    await phraseStore.put(next);
    if (!before && phrase.inPattern) keepApartFromPatterns(lang, next.id);
    drafts.delete(draftKey);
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
    offerUndo('The phrase is no longer saved.', () => phraseStore.put(removed), { quiet: true });
  }

  // "Show the definition: When I tap" (Settings, Opening a word) covers a phrase's translation in the low line too, until it is shown.
  const [tappedFor, setTappedFor] = useState<string | null>(null);
  // How many times it is in the book, on the low panel's button row: not for a sentence chosen whole. A grammar
  // pattern's too, saved or only suggested (Ane, 14 Dec: "-을 만하다" showed none): its places are found by its own
  // rules (also-seen.ts placesInBook).
  const places = usePhrasePlaces(reader.book.value, lang, phrase.sentence || single ? null : (row ?? (pattern ? patternRow(pattern, lang) : pageRow(phrase, lang))));
  const marked = useMarkedPhrase(phrase, pattern !== null || shownDefinition?.source === 'Dictionary', lang);
  const cover = {
    covered: covered || (definitionWaits(lang) && tappedFor !== key),
    onShow: () => {
      setTappedFor(key);
      if (covered) uncover();
    },
  };
  // Also before it is saved (Ane, 10 Dec: "i want the open vocab button for phrases too!"): its page opens, unsaved.
  const unsaved = !row && !phrase.sentence && !single ? () => rowFor(phrase, found.current, 0) : null;
  const onVocabulary = row
    ? () => openPhraseInVocabulary(row.text, row.id)
    : unsaved &&
      (() => {
        const page = unsaved();
        if (page) openPhraseInVocabulary(page.text, page.id, page);
      });
  // A sentence chosen whole is its own translation.
  const sentence = phrase.sentence ? null : phrase.words[0] ? (sentenceAround(phrase.words[0], lang)?.text ?? null) : (row?.sentence ?? null);
  const level = {
    marks: !single && ready,
    onChoose: (chosen: Level) => give(chosen, marksMoveOn(chosen, row?.level ?? null)),
    ignore: { onIgnore, forget: row && ready ? () => void forget() : undefined },
  };
  const shown = {
    text,
    lang,
    row,
    definition: shownDefinition,
    looking: dictionary === 'looking' || !ready,
    ...cover,
    places,
    onTranslated: heard,
    onOwn: keepOwn,
    onVocabulary,
    onResize,
    ...(onHold && { onHold }),
  };
  const ownPanelHere = ownPanel(lang);
  if (ownPanelHere) {
    const grammar = inPattern ?? (marked && pattern ? { name: pattern.shown, definition: '' } : null);
    return (
      <OwnPhrasePanel key={key} panel={ownPanelHere} width={width} bodyRef={bodyRef} phrase={{ ...shown, marked, sentence, pattern: marked ? null : shownPatternOf(), grammar, slots, level }}>
        {children}
      </OwnPhrasePanel>
    );
  }
  return (
    <PopupLayout
      head={null}
      corner={null}
      bodyRef={bodyRef}
      controls={
        <PanelBand level={row?.level ?? null} label="Phrase level" {...level} />
      }
    >
      {marked ? (
        <MarkedPhrasePanel key={key} phrase={marked} {...shown} />
      ) : (
        <PhraseLowLine {...shown} slots={slots} pattern={shownPatternOf()} inPattern={inPattern} saved={row !== null} sentence={sentence} times={places?.length ?? null} />
      )}
    </PopupLayout>
  );
}

/** A level's name as the reader wrote it, as on its button. */
function levelName(level: Level): string {
  return levels.value.find((l) => l.id === displayLevel(levels.value, level))?.name ?? levelWord(levels.value, level);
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
  const pattern = grammarOf(phrase, lang);
  const words = pattern ? patternWords(pattern) : phrase.words.map((w) => w.dataset.word ?? '').filter(Boolean);
  if (words.length < 2) return null;
  const book = reader.book.value?.title ?? null;
  const definition = pattern ? patternDefinition(pattern) : found.definition;
  return {
    language: lang,
    id: phraseId(words),
    text: pattern ? pattern.shown : phrase.text,
    words,
    translation: found.translation,
    ...(definition && { definition }),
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
  const pattern = grammarOf(phrase, lang);
  if (pattern) return phraseId(patternWords(pattern));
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
 * The phrase as marked on the page, when it was opened there as one the reader had marked: read once as it opens, so
 * that giving it another level, or forgetting it, does not change the panel under the finger.
 */
function useMarkedPhrase(phrase: Phrase, leadsOn: boolean, lang: string): MarkedPhrase | null {
  const read = useMemo(() => {
    const chunk = phrase.savedId !== undefined && phrase.pressed ? chunkWordsAround(phrase.pressed) : null;
    return chunk && { words: chunk.words, extent: phrase.words };
  }, [phrase]);
  return useMemo(() => read && markedPhraseHere(read.words, read.extent, leadsOn, lang), [read, leadsOn, lang]);
}

/** The row a phrase of the page would be saved as, for counting its places before it is saved. */
function pageRow(phrase: Phrase, lang: string): SavedPhrase | null {
  const words = phrase.words.map((w) => w.dataset.word ?? '').filter(Boolean);
  if (words.length < 2) return null;
  return { language: lang, id: phraseId(words), text: phraseText(phrase.words), words, translation: null, sentence: null, book: null, level: 0, saved: '' };
}

/** The row a grammar pattern would be saved as, for counting its places before it is saved. */
function patternRow(pattern: GrammarPattern, lang: string): SavedPhrase {
  const words = patternWords(pattern);
  return { language: lang, id: phraseId(words), text: pattern.shown, words, translation: null, sentence: null, book: null, level: 0, saved: '' };
}

/**
 * The grammar pattern a phrase of the page is the words of (grammar-patterns.ts), once its language's patterns have
 * arrived: the one asked for, or the one saved that a chunk on the page shows (chunks.ts).
 */
function grammarOf(phrase: Phrase, lang: string): GrammarPattern | null {
  if (phrase.grammar) return patternNamed(lang, phrase.grammar);
  const saved = phrase.saved ?? (phrase.savedId ? phraseStore.get(lang, phrase.savedId) : undefined);
  return saved && isSavedPattern(saved) ? patternNamed(lang, saved.text) : null;
}

