/**
 * A saved phrase opened from Vocabulary's list (stories VT9, VT16): the same sheet as a word, over the list, so a
 * phrase never opens a second sheet on top of the first. The top bar, on the desk tone, holds the phrase in its mark,
 * its definition (or why it has none, with Get it) and "Your level for this phrase"; the reader's note is at the top
 * of Context. Two file tabs
 * join it to the paper page: Context (every place the phrase is in the open book, the phrase marked) and Words
 * (each of its words wearing its own mark; a tap opens the word). The last row is Back to list.
 */
import { useStartAgain } from '../../use-start-again';
import { isPatternWord } from '../../../phrases/grammar-patterns';
import { findByKey } from '../../../text/word-key';
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { phraseStore, setPhraseNote, type SavedPhrase } from '../../../phrases/store';
import { NoteBox } from '../word-panel/NoteTab';
import { offerUndo } from '../../popup-undo';
import type { Book, Level } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { LevelMark } from '../LevelMark';
import { PhraseDefinitionLine } from './PhraseDefinitionLine';
import { shownRow } from '../../../phrases/dictionary-form';
import { LevelRow, SheetFrame } from './SheetFrame';
import type { PhrasePlace } from '../../../phrases/also-seen';
import { chapterText, type ChapterName, type ChapterNamer } from '../../chapter-names';
import { formatCount } from '../../format';
import { pressWord } from '../../input-modality';
import { usePhrasePlaces } from '../use-phrase-places';
import { ChapterHeadName } from './WordSheet';
import { PhraseSimilar } from './PhraseSimilar';
import { PhraseName } from './PhraseName';
import { isSavedPattern } from '../../../phrases/chunks';
import { ContextSentence } from './ContextSentence';
import type { Place } from './open-in-book';
import type { TabName } from '../PlaceTabs';

type PhraseTab = 'context' | 'similar' | 'words';

const TABS: readonly (readonly [PhraseTab, TabName])[] = [
  ['context', 'Context'],
  ['similar', 'Forms'],
  ['words', 'Words'],
];

export function PhraseView(props: {
  row: SavedPhrase;
  /** The phrase's dictionary form (Ane, 10 Dec): its title. Context keeps the words as read. */
  form: string;
  onChoose(level: Level): void;
  onOpenWord(word: string): void;
  /** Null for a phrase not saved yet: nothing to forget. */
  onForget: (() => void) | null;
  onBack(): void;
  /** The book whose sentences Context lists: the open one, or the one read from the shelf. */
  book: Book | null;
  chapterOf: ChapterNamer | null;
  /** The last row's label: Back to the book when the phrase was opened from the book (Ane, 10 Dec). */
  backLabel?: string;
  /** Opens the book at a place of the phrase, as Open in book does for a word's sentence. */
  onReadThere(place: Place): void;
}): JSX.Element {
  const { row } = props;
  const [tab, setTab] = useState<PhraseTab>('context');
  useStartAgain(() => setTab('context'), [row.id]);
  return (
    <SheetFrame
      label={props.form}
      openKey={row.id}
      head={<PhraseHead row={shownRow(row, props.form)} />}
      levels={<LevelRow label={`Level of ${props.form}`} level={row.level} onChoose={props.onChoose} keys />}
      tabs={TABS}
      tab={tab}
      onTab={(next) => setTab(next)}
      tabsLabel="About this phrase"
      noun="phrase"
      backLabel={props.backLabel ?? 'Back to Vocabulary'}
      onBack={props.onBack}
    >
      {tab === 'context' ? (
        <>
          {/* A phrase not saved yet has no note: a note is kept with a saved phrase. */}
          {props.onForget !== null && <PhraseNoteTop row={row} />}
          <PhraseContext row={row} book={props.book} chapterOf={props.chapterOf} onReadThere={props.onReadThere} />
        </>
      ) : tab === 'similar' ? (
        isSavedPattern(row) ? (
          <PatternForms row={row} book={props.book} onReadThere={props.onReadThere} />
        ) : (
          <PhraseSimilar row={row} form={props.form} book={props.book} />
        )
      ) : (
        <PhraseWords row={row} onOpenWord={props.onOpenWord} onForget={props.onForget} />
      )}
    </SheetFrame>
  );
}

/** The phrase in its mark and its definition. */
function PhraseHead({ row }: { row: SavedPhrase }): JSX.Element {
  return (
    <div class="vt-word-head">
      <div class="vt-word-title">
        <h3 class="vt-word-word vt-phrase-word book-lang" lang={row.language} dir="auto">
          <PhraseName row={row} />
        </h3>
        <p class="vt-word-def">
          <PhraseDefinitionLine row={row} plain editable />
        </p>
      </div>
    </div>
  );
}

/**
 * The phrase's note, at the top of Context as a word's is at the top of Define (Ane, 10 Dec: the word panel, where the
 * phrase's Note tab was, is the low panel only): the note once there is one, else "Add a note", which opens the field.
 */
function PhraseNoteTop({ row }: { row: SavedPhrase }): JSX.Element {
  const stored = row.note ?? '';
  const [open, setOpen] = useState(false);
  useStartAgain(() => setOpen(false), [row.id]);
  if (!open && !stored.trim()) {
    return (
      <button type="button" class="btn btn-secondary btn-small vt-define-add-note" onClick={() => setOpen(true)}>
        Add a note
      </button>
    );
  }
  return (
    <div class="vt-define-note">
      <NoteBox
        key={row.id}
        stored={stored}
        printed={row.text}
        line="Saved with the phrase as you type."
        autoFocus={open && !stored.trim()}
        save={(text, before) =>
          void setPhraseNote(phraseStore, row.language, row.id, text).then(() => {
            if (before.trim() && !text.trim()) offerUndo('Note removed', () => setPhraseNote(phraseStore, row.language, row.id, before));
          })
        }
      />
    </div>
  );
}

/**
 * Every place the phrase is in the open book, under its chapters' headings, the phrase marked in each (Ane, 10 Dec:
 * "see all 44 instances of it"): the same places the phrase panel counts, so the count and this list agree. Without
 * the book, or while it is read, the sentence the phrase was saved from.
 */
function PhraseContext({ row, book, chapterOf, onReadThere }: { row: SavedPhrase; book: Book | null; chapterOf: ChapterNamer | null; onReadThere(place: Place): void }): JSX.Element {
  const places = usePhrasePlaces(book, row.language, row);
  const [limit, setLimit] = useState(SENTENCES_AT_ONCE);
  // The sentences open, as on a word's Context: the first at first; a tap opens or closes one.
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set([0]));
  useStartAgain(() => {
    setLimit(SENTENCES_AT_ONCE);
    setOpen(new Set([0]));
  }, [row.id]);
  const toggle = (index: number) => setOpen((now) => (now.has(index) ? new Set([...now].filter((i) => i !== index)) : new Set([...now, index])));
  if (book && places === null) return <p class="vt-word-empty">Finding the sentences in this book…</p>;
  if (places && places.length > 0) {
    const groups = chapterGroups(places.slice(0, limit), chapterOf);
    const countIn = (chapter: ChapterName) => places.filter((place) => chapterOf?.(place.sectionIndex) === chapter).length;
    return (
      <div class="vt-context">
        <div class="vt-sentences">
          {groups.map(({ chapter, first, rows }) => (
            <section key={first} class="vt-chapter-group" aria-label={chapter ? chapterText(chapter) : undefined}>
              {chapter && (
                <h4 class="vt-chapter-head">
                  <ChapterHeadName chapter={chapter} />
                  <span class="vt-chapter-count">
                    {' · '}
                    {formatCount(countIn(chapter))} {countIn(chapter) === 1 ? 'sentence' : 'sentences'}
                  </span>
                </h4>
              )}
              <ul class="vt-sentence-list">
                {rows.map((place, i) => (
                  <ContextSentence
                    key={first + i}
                    index={first + i}
                    sentence={place.sentence}
                    open={open.has(first + i)}
                    language={row.language}
                    onToggle={() => toggle(first + i)}
                    onReadThere={() => onReadThere(place)}
                    class="vt-phrase-place"
                  >
                    {place.sentence.slice(0, place.start)}
                    <LevelMark level={row.level} class="vt-sentence-word">
                      {place.sentence.slice(place.start, place.end)}
                    </LevelMark>
                    {place.sentence.slice(place.end)}
                  </ContextSentence>
                ))}
              </ul>
            </section>
          ))}
          {places.length > limit && (
            <button type="button" class="btn btn-secondary vt-sentences-more" onClick={() => setLimit(limit + SENTENCES_AT_ONCE)}>
              Show more ({formatCount(places.length - limit)} left)
            </button>
          )}
        </div>
      </div>
    );
  }
  return <SavedSentence row={row} />;
}

/**
 * A grammar pattern's Forms (pattern leftovers round, 17 Dec 2026: 16 of 17 readers): each form of the pattern met in
 * the open book ("vuelvo a leer", "he vuelto a perder"), how many sentences hold it, and the first of them, which opens
 * in the book. The places are Context's, so the counts agree. A pattern's other forms are already the pattern: nothing
 * to answer, as a phrase's near-matches are.
 */
function PatternForms({ row, book, onReadThere }: { row: SavedPhrase; book: Book | null; onReadThere(place: Place): void }): JSX.Element {
  const places = usePhrasePlaces(book, row.language, row);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  useStartAgain(() => setOpen(new Set()), [row.id]);
  if (!book) return <p class="vt-word-empty">Open a book to see other forms of this phrase in it.</p>;
  if (places === null) return <p class="vt-word-empty">Looking through the book…</p>;
  if (places.length === 0) return <p class="vt-word-empty">No form of this phrase appears in this book.</p>;
  const groups = patternFormGroups(places, row.language);
  const toggle = (index: number) => setOpen((now) => (now.has(index) ? new Set([...now].filter((i) => i !== index)) : new Set([...now, index])));
  return (
    <div class="vt-context">
      <div class="vt-sentences">
        {groups.map(({ form, places: theirs }, index) => (
          <section key={form} class="vt-chapter-group vt-pattern-form" aria-label={form}>
            <h4 class="vt-chapter-head">
              <span class="book-lang" lang={row.language}>
                {form}
              </span>
              <span class="vt-chapter-count">
                {' · '}
                {formatCount(theirs.length)} {theirs.length === 1 ? 'sentence' : 'sentences'}
              </span>
            </h4>
            <ul class="vt-sentence-list">
              <ContextSentence
                index={index}
                sentence={theirs[0]!.sentence}
                open={open.has(index)}
                language={row.language}
                onToggle={() => toggle(index)}
                onReadThere={() => onReadThere(theirs[0]!)}
                class="vt-phrase-place"
              >
                {theirs[0]!.sentence.slice(0, theirs[0]!.start)}
                <LevelMark level={row.level} class="vt-sentence-word">
                  {theirs[0]!.sentence.slice(theirs[0]!.start, theirs[0]!.end)}
                </LevelMark>
                {theirs[0]!.sentence.slice(theirs[0]!.end)}
              </ContextSentence>
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** A pattern's places grouped by the words as printed there (case aside), the forms met most often first. */
export function patternFormGroups<P extends Pick<PhrasePlace, 'sentence' | 'start' | 'end'>>(places: readonly P[], language: string): { form: string; places: P[] }[] {
  const groups = new Map<string, { form: string; places: P[] }>();
  for (const place of places) {
    const printed = place.sentence.slice(place.start, place.end);
    // A form that starts its sentence is named as it reads inside one ("Vuelvo a leer" is "vuelvo a leer").
    const form = place.start === 0 ? printed.charAt(0).toLocaleLowerCase(language) + printed.slice(1) : printed;
    const key = form.toLocaleLowerCase(language);
    const group = groups.get(key);
    if (group) group.places.push(place);
    else groups.set(key, { form, places: [place] });
  }
  return [...groups.values()].sort((a, b) => b.places.length - a.places.length);
}

/** How many sentences are listed before Show more, as on a word's Context. */
const SENTENCES_AT_ONCE = 40;

/** Runs of places in the same chapter, each with the index of its first place. */
function chapterGroups(rows: readonly PhrasePlace[], chapterOf: ChapterNamer | null): { chapter: ChapterName | null; first: number; rows: PhrasePlace[] }[] {
  const groups: { chapter: ChapterName | null; first: number; rows: PhrasePlace[] }[] = [];
  rows.forEach((place, index) => {
    const chapter = chapterOf?.(place.sectionIndex) ?? null;
    const last = groups[groups.length - 1];
    if (last && last.chapter === chapter) last.rows.push(place);
    else groups.push({ chapter, first: index, rows: [place] });
  });
  return groups;
}

/** The sentence the phrase was saved from, the phrase in it marked, and the book; other wordings kept with it. */
function SavedSentence({ row }: { row: SavedPhrase }): JSX.Element {
  const variants = row.variants ?? [];
  const [open, setOpen] = useState(true);
  useStartAgain(() => setOpen(true), [row.id]);
  return (
    <div class="vt-context">
      {row.sentence ? (
        <ul class="vt-sentence-list">
          <ContextSentence index={0} sentence={row.sentence} open={open} language={row.language} onToggle={() => setOpen(!open)}>
            <MarkedSentence sentence={row.sentence} phrase={row.text} level={row.level} language={row.language} />
          </ContextSentence>
        </ul>
      ) : (
        <p class="vt-word-empty">No sentence was kept with this phrase.</p>
      )}
      {row.book && (
        <p class="vt-phrase-book">
          From <i>{row.book}</i>
        </p>
      )}
      {variants.length > 0 && (
        <div class="vt-phrase-variants">
          <p class="vt-phrase-also">Also seen as</p>
          {variants.map((variant) => (
            <p key={variant.text} class="vt-sentence vt-phrase-variant book-lang" lang={row.language} dir="auto">
              {variant.sentence ? <MarkedSentence sentence={variant.sentence} phrase={variant.text} level={row.level} language={row.language} /> : variant.text}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** A sentence with the phrase in it wearing the phrase's mark (matched by word key, src/text/word-key.ts). */
export function MarkedSentence({ sentence, phrase, level, language }: { sentence: string; phrase: string; level: Level; language: string }): JSX.Element {
  const found = findByKey(sentence, phrase, language);
  if (!found) return <>{sentence}</>;
  return (
    <>
      {sentence.slice(0, found.start)}
      <LevelMark level={level} class="vt-sentence-word">
        {sentence.slice(found.start, found.end)}
      </LevelMark>
      {sentence.slice(found.end)}
    </>
  );
}

/** Each word of the phrase in its own mark; a tap opens the word. Forget this phrase at the foot. */
function PhraseWords({ row, onOpenWord, onForget }: { row: SavedPhrase; onOpenWord(word: string): void; onForget: (() => void) | null }): JSX.Element {
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  // A grammar pattern's ending (〜なければ) and its "any words" (…) are no words to open.
  const words = row.words.filter((word, i) => word && !isPatternWord(word) && row.words.indexOf(word) === i);
  return (
    <div class="vt-phrase-words">
      <ul class="vb-list">
        {words.map((word) => (
          <li key={word} class="vb-row">
            <button type="button" class="vb-row-btn" onClick={() => onOpenWord(word)}>
              <span class="vb-row-line">
                <LevelMark level={vocabulary.level(row.language, word)} class="vb-row-word" lang={row.language}>
                  {word}
                </LevelMark>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p class="vt-info">{pressWord()} a word to open its own page.</p>
      {onForget && (
        <button type="button" class="btn btn-secondary btn-small vt-phrase-forget" onClick={onForget}>
          Forget this phrase
        </button>
      )}
    </div>
  );
}
