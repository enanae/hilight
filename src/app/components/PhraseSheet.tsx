/**
 * The phrase's sheet, in the definition popup's place (DefinitionPopup.tsx
 * draws the sheet or card around it), built as a word's popup is: the phrase
 * as printed, its translation, and one line per word in order, each opening
 * that word's definition; under them the status and the one state line.
 * Placeholder text throughout, for the writer.
 */
import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { displayLevel } from '../../levels/config';
import { peekDefinition } from '../../dictionary/definition-memory';
import { limiter } from '../../dictionary/limit';
import { lookupWord } from '../../dictionary/lookup';
import { phraseId, phraseStore, phrasesVersion, setPhraseNote, type SavedPhrase } from '../../phrases/store';
import { backToPhrase, closePopup, moveShownPhraseEnd, phrase as phraseSignal, phraseEndStep, piecesOf, viewPhraseWord, type Phrase, type PhraseEnd, type PhraseLimit } from '../../phrases/selection';
import { isVocabularySpan } from '../../reader/highlighter';
import { normalizeWord } from '../../text/tokenizer';
import { KNOWN, UNKNOWN, type DictionaryEntry, type LookupResult } from '../../types';
import { PopupLayout } from './PopupLayout';
import { vocabulary } from '../../vocab/vocabulary';
import { defineWord, pressedWordSpan, reader } from '../actions';
import { partialAround } from '../../phrases/chunks';
import { chunksDrawn } from '../../phrases/recognise';
import { LikePhrase, selectionPartial } from './LikePhrase';
import { sentenceAround } from '../sentence';
import { language, levels } from '../state';
import { currentTip, endsTipShown } from '../tips';
import { PhraseTip } from './TipLine';
import { offerUndo } from '../popup-undo';
import { say } from '../announce';
import { levelLabel } from '../level-source';
import { phraseLevelChooser } from '../popup-keys';
import type { Level } from '../../types';
import { LevelMark, levelWord } from './LevelMark';
import { Icon } from './Icon';
import { StateLine } from './StateLine';
import { StatusChoice } from './StatusChoice';
import { PhraseTranslation } from './PhraseTranslation';
import { NoteShown } from './NoteField';
import { PopupMenu, type PopupMenuItem } from './PopupMenu';
import { POPUP_NAME_ID } from './popup-ids';
import { levelSet, phraseSaved } from '../../sound/feedback';

/** Lines shown before "N more words". */
const SHOWN_LINES = 8;
/** At most two lookups at once for the lines, as fetch-ahead does: the dictionary refuses bursts. */
const lineLookups = limiter(2);
/** A phrase longer than this many characters is shown at the top of the scrolling part, not in the header, and scrolls with it. */
const HEADER_TEXT_MAX = 60;

/** What the sheet says when the phrase was cut short. */
export function limitText(limit: PhraseLimit): string {
  return limit === 'words' ? 'A phrase can be up to 12 words long.' : 'A phrase cannot go past the end of a paragraph.';
}

/**
 * The sheet, in the layout it shares with a word's popup (PopupLayout): a
 * header (the phrase, unless it is long, with the "⋯" menu); the lead, which
 * does not scroll (the translation, the thing the phrase was chosen for); the
 * part that scrolls (`bodyRef`: the note, then one line per word not known
 * yet, or the controls of the two ends while they are adjusted); and the part
 * under it that stays (the state line, the levels and `moves`: Previous and
 * Next). A long phrase starts the scrolling part instead of the header, with
 * its translation under it. `note`: the mode's step text, newest in the state
 * line. `onNote` opens the note view (DefinitionPopup.tsx), which replaces the
 * sheet's body.
 */
export function PhraseSheet({
  corner,
  phrase,
  onResize,
  bodyRef,
  moves,
  note,
  onNote,
}: {
  /** The sheet's handle and close button (DefinitionPopup.tsx): placed after the phrase in the accessibility tree. */
  corner: ComponentChildren;
  phrase: Phrase;
  onResize(): void;
  bodyRef: Ref<HTMLDivElement>;
  moves?: ComponentChildren;
  note?: string | null;
  onNote(): void;
}) {
  useLayoutEffect(onResize, [phrase.limit, phrase.words]);
  // The translation shown, kept with the phrase when it is saved.
  const translation = useRef<string | null>(null);
  const saved = phrase.saved;
  // A sentence of one word is not a phrase to save (a phrase has two words or more): its word is offered on its own.
  const single = !saved && phrase.words.length < 2;
  const row = saved ? (phrasesVersion.value, phraseStore.get(saved.language, saved.id) ?? saved) : null;
  useLayoutEffect(onResize, [row?.translation, row?.sentence]);
  const lang = row?.language ?? language.value;
  const only = phrase.pressed ?? (single ? phrase.words[0] : undefined);
  // The words selected are a partial match of a saved phrase: said in the state line, as in a word's popup.
  chunksDrawn.value;
  const like = saved || single ? null : selectionPartial(phrase.words, partialAround);
  // "Adjust the ends" (the menu, the keyboard's way; a finger drags the handles on the page), open until closed or until another phrase is shown.
  const [adjusting, setAdjusting] = useState(false);
  const previous = useRef(phrase.words);
  useLayoutEffect(() => {
    const before = new Set(previous.current);
    previous.current = phrase.words;
    if (!phrase.words.some((w) => before.has(w))) setAdjusting(false);
  }, [phrase.words]);
  useLayoutEffect(onResize, [adjusting]);
  const canAdjust = !saved && !single && phrase.words.length > 0;
  // The tip for the handles on the page (tips.ts), in the first phrases of the page a new reader opens.
  const tip = currentTip.value;
  const endsTip = canAdjust && tip?.place === 'phrase' ? tip : null;
  // Counted when that phrase closes, so the last showing stays while its sheet is open.
  useEffect(() => (endsTip ? endsTipShown : undefined), [endsTip !== null, phrase.anchorRect]);
  const noted = single ? null : phraseNote(phrase);
  const items: PopupMenuItem[] = [];
  if (canAdjust) items.push({ id: 'phrase-menu-ends', label: 'Adjust the ends', run: () => setAdjusting(true) });
  if (noted) items.push({ id: 'phrase-menu-note', label: noted.text ? 'Edit note' : 'Add a note', run: onNote });
  const text = row?.text ?? phrase.text;
  const long = text.length > HEADER_TEXT_MAX;
  // While the ends are adjusted, Done takes the menu's place in the header, where it stays in view.
  const menu =
    canAdjust && adjusting ? (
      <button type="button" class="btn btn-small phrase-ends-done" onClick={() => setAdjusting(false)}>
        Done
      </button>
    ) : items.length > 0 ? (
      <PopupMenu resetKey={phrase.anchorRect} items={items} />
    ) : null;
  const printed = (extra = '') => (
    <div id={POPUP_NAME_ID} class={`hl-popup-word book-lang phrase-text${extra}`} lang={lang} dir="auto">
      {text}
    </div>
  );
  const shownTranslation = row ? (
    <SavedTranslation row={row} onResize={onResize} />
  ) : (
    <PhraseTranslation
      key={phrase.text}
      text={phrase.text}
      noun={phrase.sentence ? 'sentence' : 'phrase'}
      onResize={onResize}
      onTranslated={(text) => {
        translation.current = text;
        // A phrase of the page already saved without a translation gets this one.
        keepTranslation(lang, statusId(phrase, lang), text);
      }}
    />
  );
  return (
    <PopupLayout
      head={
        long ? (
          menu && <div class="phrase-menu-corner">{menu}</div>
        ) : (
          <div class="hl-popup-head">
            <div class="hl-popup-head-main">{printed()}</div>
            {menu}
          </div>
        )
      }
      corner={corner}
      cornerAfterBody={long}
      lead={long ? null : shownTranslation}
      bodyRef={bodyRef}
      controls={
        <div class="hl-popup-controls">
          {/* First, so that the level row and Previous / Next keep their place at the bottom whether it is there or not. */}
          {endsTip && <PhraseTip tip={endsTip} />}
          <StateLine first={note} text={phrase.limit ? limitText(phrase.limit) : like ? <LikePhrase match={like} /> : null} />
          {!single && <PhraseStatus phrase={phrase} translation={row ? { current: row.translation } : translation} onResize={onResize} />}
          {moves}
        </div>
      }
    >
      {long && (
        <>
          {printed(menu ? ' phrase-text-menu' : '')}
          <div class="phrase-lead-inline">{shownTranslation}</div>
        </>
      )}
      {row?.sentence && (
        <p class="phrase-sentence" lang={row.language} dir="auto">
          {row.sentence}
        </p>
      )}
      {only && <JustTheWord word={only} />}
      {/* The note on a saved phrase, kept in its row; written and changed from the menu. */}
      {noted?.text && <NoteShown text={noted.text} />}
      {canAdjust && adjusting ? (
        <PhraseEnds words={phrase.words} />
      ) : (
        !saved && !single && <PhraseWords key={phrase.words.map((w) => w.dataset.word).join(' ')} words={phrase.words} onResize={onResize} />
      )}
    </PopupLayout>
  );
}

/** A saved phrase's translation; one saved while none could be made is translated now, and kept with the phrase. */
function SavedTranslation({ row, onResize }: { row: SavedPhrase; onResize(): void }) {
  if (row.translation) return <p class="sentence-translation-text">{row.translation}</p>;
  return <PhraseTranslation key={row.text} text={row.text} noun="phrase" onResize={onResize} onTranslated={(text) => keepTranslation(row.language, row.id, text)} />;
}

/**
 * The note of a phrase that is saved (a phrase not saved has none): its text,
 * and how to store a new one; a note removed offers its undo in the state line.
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

/** Store a translation on a saved phrase that has none (it was saved while none could be made); a phrase not saved, or translated already, is left alone. */
function keepTranslation(lang: string, id: string, text: string): void {
  const row = phraseStore.get(lang, id);
  if (row && !row.translation) void phraseStore.put({ ...row, translation: text });
}

/** The saved row for a phrase of the page: its words' saved forms, the translation, the sentence and the book. */
function rowFor(phrase: Phrase, translation: string | null, level: SavedPhrase['level']): SavedPhrase | null {
  const lang = language.value;
  const words = phrase.words.map((w) => w.dataset.word ?? '').filter(Boolean);
  if (words.length < 2) return null;
  const book = reader.book.value?.title ?? null;
  return {
    language: lang,
    id: phraseId(words),
    text: phrase.text,
    words,
    translation,
    sentence: phrase.words[0] ? (sentenceAround(phrase.words[0], lang)?.text ?? null) : null,
    book: book || null,
    level,
    saved: new Date().toISOString(),
  };
}

/**
 * The id whose status and note the sheet shows. A chunk shows a saved phrase
 * whose words may be another inflection of the ones on the page; once that is
 * forgotten, the status is the page's words' own.
 */
function statusId(phrase: Phrase, lang: string): string {
  const pageId = phraseId(phrase.words.map((w) => w.dataset.word ?? '').filter(Boolean));
  return phrase.saved?.id ?? (phrase.savedId && phraseStore.get(lang, phrase.savedId) ? phrase.savedId : pageId);
}

/**
 * The phrase's status, as a word's in its popup. A level other than Unknown
 * saves the phrase (its words keep their own statuses); Unknown forgets it.
 * The undo shows in the sheet's state line (popup-undo.ts), not as a toast.
 */
function PhraseStatus({ phrase, translation, onResize }: { phrase: Phrase; translation: { current: string | null }; onResize(): void }) {
  phrasesVersion.value;
  const lang = language.value;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void phraseStore.load(lang).then(() => setReady(true));
  }, [lang]);
  useLayoutEffect(onResize, [ready]);
  // The number keys' choice (below) goes with the sheet.
  useEffect(() => () => void (phraseLevelChooser.current = null), []);
  const id = statusId(phrase, lang);
  const current = phraseStore.get(lang, id);
  if (!ready) return null;

  async function choose(level: Level): Promise<void> {
    const before = phraseStore.get(lang, id) ?? null;
    if (level === 0) {
      const removed = await phraseStore.remove(lang, id);
      if (removed) {
        say(`${removed.text}: ${levelLabel(0)}`);
        offerUndo('Phrase forgotten', () => phraseStore.put(removed), { lineOnly: true, quiet: true });
      }
      return;
    }
    if (before?.level === level) return;
    const row = before ? { ...before, level: level as SavedPhrase['level'] } : rowFor(phrase, translation.current, level as SavedPhrase['level']);
    if (!row) return;
    await phraseStore.put(row);
    if (before) levelSet(level);
    else phraseSaved();
    // The level's name as the reader wrote it, as on its button.
    const name = levels.value.find((l) => l.id === displayLevel(levels.value, level))?.name ?? levelWord(levels.value, level);
    // Said by the page's live region, as a word's level is ("el gato: Learning"); the state line's offer is not said again.
    say(`${row.text}: ${name}`);
    offerUndo(`Phrase saved as ${name}`, () => (before ? phraseStore.put(before) : phraseStore.remove(lang, id)), { lineOnly: true, quiet: true });
  }

  // The number keys choose a level here as in a word's popup (popup-keys.ts).
  phraseLevelChooser.current = (level) => void choose(level);

  // Not saved yet: a level other than Unknown saves it at that level.
  return <StatusChoice class="hl-popup-status" label="Phrase level" current={current?.level ?? UNKNOWN} keys onChoose={(level) => void choose(level)} />;
}

/**
 * The two ends of a phrase of the page, each with a control to take in the
 * word beyond it (+) or let go of its last word (−), within the phrase's
 * block and 12 words, and two words at least. In a right-to-left book the
 * start is at the right. Placeholder text, for the writer.
 */
function PhraseEnds({ words }: { words: HTMLElement[] }) {
  const end = (which: PhraseEnd, label: string, more: string, fewer: string) => {
    const add = (
      <button type="button" class="popup-link phrase-end-btn" aria-label={more} title={more} disabled={!phraseEndStep(words, which, 1)} onClick={() => moveShownPhraseEnd(which, 1)}>
        +
      </button>
    );
    const drop = (
      <button type="button" class="popup-link phrase-end-btn" aria-label={fewer} title={fewer} disabled={!phraseEndStep(words, which, -1)} onClick={() => moveShownPhraseEnd(which, -1)}>
        −
      </button>
    );
    return (
      <div class={`phrase-end phrase-end-${which}`} role="group" aria-label={label}>
        {which === 'start' ? <>{add}{drop}<span class="phrase-end-label" aria-hidden="true">{label}</span></> : <><span class="phrase-end-label" aria-hidden="true">{label}</span>{drop}{add}</>}
      </div>
    );
  };
  return (
    <div class="phrase-ends-view">
      <div class="phrase-ends" dir={reader.rtl.value ? 'rtl' : undefined}>
        {end('start', 'Start', 'Add the word before', 'Remove the first word')}
        {end('end', 'End', 'Add the word after', 'Remove the last word')}
      </div>
    </div>
  );
}

/**
 * A saved phrase opened by a long press on one of its words (a chunk on the
 * page): the word pressed, on its own; its definition has "Back to the
 * phrase". Placeholder text, for the writer.
 */
function JustTheWord({ word }: { word: HTMLElement }) {
  const printed = piecesOf([word]).map((piece) => piece.textContent ?? '').join('');
  return (
    <button type="button" class="btn btn-small phrase-just-word" onClick={() => viewPhraseWord(word, defineWord)}>
      Only “{printed}”
      <Icon name="chevron-right" class="btn-arrow" />
    </button>
  );
}

/** "Back to the phrase", in the header of the definition of a word opened from the phrase's sheet. */
export function PhraseBack() {
  const p = phraseSignal.value;
  const span = pressedWordSpan();
  if (!p?.viewing || !span || !p.words.includes(span)) return null;
  return (
    <button type="button" class="btn btn-small phrase-back" onClick={backToPhrase}>
      <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />
      Back to the phrase
    </button>
  );
}

/** One word's line: the entry once looked up, or the analyser's gloss; null while waiting. */
type Line = { entry: DictionaryEntry | null; gloss?: string; missing?: boolean };

/** Whether the reader knows a word of the page already: its line is left out, and counted. */
function isKnown(span: HTMLElement): boolean {
  return vocabulary.level(language.value, span.dataset.word ?? '') === KNOWN;
}

/**
 * One line per word of the phrase that the reader does not know yet, each
 * opening that word's definition, and how many known words are left out.
 * Names and grammar words (Japanese particles) have no line and are not
 * counted; they are in the phrase above.
 */
function PhraseWords({ words, onResize }: { words: HTMLElement[]; onResize(): void }) {
  const vocabularyWords = words.filter(isVocabularySpan);
  const [all, setAll] = useState(false);
  const [lines, setLines] = useState<Map<HTMLElement, Line>>(() => new Map());
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  const shown = vocabularyWords.filter((span) => !isKnown(span));
  const known = vocabularyWords.length - shown.length;
  useLayoutEffect(onResize, [all, lines, known]);
  useEffect(() => lookUpLines(shown, (span, line) => setLines((old) => new Map(old).set(span, line))), []);

  const visible = all ? shown : shown.slice(0, SHOWN_LINES);
  const hidden = shown.length - visible.length;
  return (
    <div class="phrase-words-part">
      {visible.length > 0 && (
        <ul class="phrase-words">
          {visible.map((span, i) => (
            <li key={i}>
              <WordLine span={span} line={lines.get(span) ?? null} />
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <button type="button" class="btn btn-small phrase-words-more" onClick={() => setAll(true)}>
          {hidden} more {hidden === 1 ? 'word' : 'words'}
        </button>
      )}
      {known > 0 && (
        <p class="phrase-words-known">
          {known} known {known === 1 ? 'word' : 'words'} not listed
        </p>
      )}
    </div>
  );
}

/**
 * Look up the words' first meanings, two at a time, and hand each line over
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

/** The first meaning of an entry: its own, else its dictionary form's, else the form it is ("plural of casa"). */
function firstMeaning(entry: DictionaryEntry): string | null {
  return (
    entry.definitions.find((d) => !d.formOf)?.text ??
    entry.lemmaDefinitions?.[0]?.text ??
    entry.definitions[0]?.text ??
    null
  );
}

/** A word as printed on the page, from all its pieces. */
function printedOf(span: HTMLElement): string {
  return piecesOf([span]).map((piece) => piece.textContent ?? '').join('');
}

/** What a word's line says after the word: its first meaning, why there is none, or a placeholder while it is looked up. */
function lineMeaning(line: Line | null): ComponentChildren {
  const meaning = line?.gloss?.split('\n')[0]?.split('\t').at(-1) ?? (line?.entry ? firstMeaning(line.entry) : null);
  if (meaning) return meaning;
  if (line === null) return <span class="hl-ph-line" aria-hidden="true" />;
  return line.missing ? 'No definition found' : 'Could not look up this word';
}

/** A word's line, on one line: the word as printed, then its dictionary form where that differs and its first meaning, cut at the edge. */
function WordLine({ span, line }: { span: HTMLElement; line: Line | null }) {
  const lang = language.value;
  const word = span.dataset.word ?? '';
  const printed = printedOf(span);
  // The dictionary form: the analyser's saved form (Japanese 食べる for 食べた), else the entry's lemma.
  const lemma = normalizeWord(printed, lang) !== word ? word : (line?.entry?.lemma ?? null);
  const showLemma = lemma !== null && lemma.toLowerCase() !== printed.toLowerCase();
  return (
    <button type="button" class="phrase-word" onClick={() => viewPhraseWord(span, defineWord)}>
      <span class="phrase-word-head" lang={lang} dir="auto">
        <LevelMark level={vocabulary.level(lang, word)}>{printed}</LevelMark>
      </span>
      {/* "vivir: to live": the dictionary form, where it is not the word as printed, then the meaning. */}
      <span class={line === null ? 'phrase-word-meaning hl-placeholder' : 'phrase-word-meaning'}>
        {showLemma && (
          <span class="phrase-word-lemma" lang={lang} dir="auto">
            {lemma}:{' '}
          </span>
        )}
        {lineMeaning(line)}
      </span>
    </button>
  );
}

/** The bottom row of a phrase with no words to step through (a saved phrase): Close where the word panel has it. */
export function PhraseClose() {
  return (
    <div class="hl-popup-moves panel-nav" role="group" aria-label="Close">
      <span aria-hidden="true" />
      <button type="button" class="panel-nav-close" onClick={closePopup}>
        Close
      </button>
      <span aria-hidden="true" />
    </div>
  );
}
