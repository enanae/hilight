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
import type { Ref } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { displayLevel } from '../../levels/config';
import { phraseId, phraseStore, phrasesVersion, setPhraseNote, type SavedPhrase } from '../../phrases/store';
import { phraseText, type Phrase, type PhraseLimit } from '../../phrases/selection';
import { forms } from '../../phrases/forms';
import { countedBefore, timesInBook } from '../../phrases/also-seen';
import { type Level } from '../../types';
import { PopupLayout } from './PopupLayout';
import { openPhraseInVocabulary, reader } from '../actions';
import { sentenceAround } from '../sentence';
import { coverLearning, language, levels } from '../state';
import { offerUndo } from '../popup-undo';
import { say } from '../announce';
import { phraseLevelChooser } from '../popup-keys';
import { coversLevel, showHeaderNote, clearHeaderNote } from '../panel-state';
import { levelWord } from './LevelMark';
import { definitionOf, NOTHING_FOUND, ownDefinition, shownOf, withFound, type Found } from '../../phrases/definition';
import type { PhraseDefinition } from '../../phrases/db';
import { useDictionaryEntry } from './word-panel/PhraseDefinition';
import { PhraseLowLine } from './word-panel/LowLine';
import { namePhrase } from '../word-mode';
import { definitionShown } from '../word-sheet';
import { PanelBand } from './word-panel/PanelControls';
import { levelSet, phraseSaved } from '../../sound/feedback';

/** What the panel says when the phrase was cut short. */
export function limitText(limit: PhraseLimit): string {
  return limit === 'words' ? 'A phrase can be up to 12 words long.' : 'A phrase cannot go past the end of a paragraph.';
}

export function PhraseSheet({
  phrase,
  onResize,
  bodyRef,
}: {
  phrase: Phrase;
  onResize(): void;
  bodyRef: Ref<HTMLDivElement>;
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
  const times = useTimesInBook(phrase.sentence || single ? null : (row ?? pageRow(phrase, lang)), lang, true);
  return (
    <PopupLayout
      head={null}
      corner={null}
      bodyRef={bodyRef}
      controls={
        <PanelBand
          level={row?.level ?? null}
          marks={!single && ready}
          label="Phrase level"
          onChoose={(level) => void choose(level)}
          ignore={{ onIgnore: ignorable ? namePhrase : null, forget: row && ready ? () => void forget() : undefined }}
        />
      }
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
        // A sentence chosen whole is its own translation: no Translate the sentence under it.
        sentence={phrase.sentence ? null : phrase.words[0] ? (sentenceAround(phrase.words[0], lang)?.text ?? null) : (row?.sentence ?? null)}
        onVocabulary={row ? () => openPhraseInVocabulary(row.text, row.id) : null}
        times={times}
        onResize={onResize}
      />
    </PopupLayout>
  );
}

/** A level's name as the reader wrote it, as on its button. */
function levelName(level: Level): string {
  return levels.value.find((l) => l.id === displayLevel(levels.value, level))?.name ?? levelWord(levels.value, level);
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
