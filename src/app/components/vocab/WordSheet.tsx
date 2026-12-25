/**
 * A word opened from Vocabulary's list (stories VT6, VT9, VT12, VT15, VT16; Context tab option C, picked 8 Dec): a sheet
 * over the list. Its top bar, on the desk tone, holds only the word in its mark, its definition and, under it, the
 * word's last practice answers as dots (R21 D: an ink dot for right, an empty ink ring for missed, as a session draws
 * them), so it stays short at every text size. The tabs at the bottom switch the page, which alone scrolls: Define
 * (every definition, grouped by word type, with the reader's note at its top: Ane, 10 Dec; the definition chosen there
 * sets the line under the word, Forms, Family and History), Context (every sentence of the book with the word, once,
 * as one list under its chapters), Forms (a conjugation table where the language has one, seen forms wearing their
 * highlight), Family (the tree) and Origin (the word's history, only when it has one). The last
 * row is Back to list.
 */
import { useStartAgain } from '../../use-start-again';
import { usePressDrawn } from '../../use-press-drawn';
import { ListsPicker } from '../ListsPicker';
import { Icon } from '../Icon';
import { hasMeanings } from '../../../dictionary/meanings';
import { shownForm } from '../../../vocab/shown-forms';
import { createContext, type ComponentChildren, type JSX } from 'preact';
import { markedLine } from '../../marked-line';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { layParadigm, type LaidGrid, type LaidTable } from '../../../forms/paradigm-layout';
import { ownTables, type ParadigmTable } from '../../../forms/paradigms';
import { definitionsPicked, pickDefinition } from '../../picked-definition';
import { pickedSense, pickSense } from '../../sense-picks';
import { useParadigms } from './use-paradigms';
import { registryTables } from '../../../phrases/forms';
import type { Book, Level, LookupResult } from '../../../types';
import { writtenWord, type WordGroup } from '../../../vocab/groups';
import type { Occurrence } from '../../../vocab/occurrences';
import { standsFor } from '../../../vocab/stands-for';
import { vocabulary } from '../../../vocab/vocabulary';
import { chapterText, titleWithoutNumber, type ChapterName, type ChapterNamer } from '../../chapter-names';
import { formatCount } from '../../format';
import { levelSetBy } from '../../level-source';
import { reader } from '../../book-reader';
import { showError, wordSplitting } from '../../state';
import { normalizeWord } from '../../../text/tokenizer';
import { Reading } from '../Reading';
import { SIDE_BY_SIDE, useMediaQuery } from '../../use-media';
import { FromSentence } from '../FromSentence';
import { splitAtWord, useSentenceTranslations, wordFromSentence } from '../../sentence-help';
import { closestText } from '../../closest-text';
import { definitionAmong, definitionOf, groupsOf, readingShown } from '../../shown-definition';
import { cutShort, useLookup } from './meaning';
import { flatSenses, type ChosenSense } from './define-groups';
import { useWordTypes, waitsForWordTypes } from '../../../dictionary/word-types';
import { DefineTab } from './DefineTab';
import { PanelWord } from './PanelWord';
import { LevelRow, SheetFrame } from './SheetFrame';
import { SentenceText } from './SentenceText';
import { ContextSentence } from './ContextSentence';
import { useOccurrences } from './use-occurrences';
import { useWordHistory, WordHistory } from './WordHistory';
import { lemmaOf } from '../word-panel/senses';
import { lookupFailedText, NO_DEFINITION } from '../word-panel/LookupFailed';
import { DefinitionText } from '../BookPieces';
import { FamilyPointer } from '../word-panel/FamilyPointer';
import { WordTables } from './WordTables';
import { bookReadNow } from '../../../vocab/book-scan';
import { useWordParts } from '../word-panel/use-word-parts';
import { practiceLoaded, records } from '../../../practice/store';
import { HISTORY_LENGTH } from '../../../practice/schedule';
import { PracticeDot } from '../practice/PracticeDot';
import type { TabName } from '../PlaceTabs';

export type WordTab = 'define' | 'context' | 'forms' | 'family' | 'history';

interface Props {
  group: WordGroup;
  language: string;
  book: Book | null;
  /** No book is open and the one the sentences come from is still being read (use-shelf-book.ts). */
  findingBook?: boolean;
  splitting: number;
  /** The chapter a section is in, for "14 · ¡Zama es genial!"; null without a book. */
  chapterOf: ChapterNamer | null;
  onReadThere(occurrence: Occurrence): void;
  /**
   * The family tree, for the definition the page shows (a printed word that is two dictionary words starts on the one
   * it belongs to), or null where the language has no family data (story Q7): then there is no Family tab.
   */
  family: ((definition: string | null) => ComponentChildren) | null;
  /** "Back to list", or "Back to hacer" for a relative opened from a family. */
  backLabel: string;
  onBack(): void;
  /**
   * Opens another word's page over this one: a part of the word or one of its characters, from its history, on the
   * definition the link was drawn with (bajo "under" in debajo).
   */
  onOpenWord(word: string, definition?: string): void;
  /**
   * The definition a link opened this page on (bajo "under", from debajo's history): shown until the reader chooses
   * one, and not saved as their pick. Its text is the link's, matched here to the closest of the word's definitions.
   */
  shownDefinition?: string | undefined;
  /** The tab to show first: the one the reader left this word on, when they come back to it from a linked word. */
  startTab?: WordTab | undefined;
}

export function WordSheet(props: Props): JSX.Element {
  const { group, language, book, splitting, family } = props;
  const [tab, setTab] = useState<WordTab>(props.startTab ?? 'define');
  // The form picked in Other forms ("Tap one for its sentences"): In context shows only its sentences.
  const [onlyForm, setOnlyForm] = useState<string | null>(null);
  const found = useOccurrences(book, language, splitting, group);
  const occurrences = found?.occurrences ?? null;
  // One lookup for the whole page: Try again under the word fetches it afresh for the line and for Define alike.
  const [attempt, setAttempt] = useState(0);
  // The dictionary is asked for the word as it writes it (German Arm, the noun, is not arm, poor); all that is the reader's goes by the key.
  const written = writtenWord(group);
  const lookup = useLookup(language, written, attempt);
  const entry = lookup?.ok ? lookup.entry : null;
  // The definitions, grouped, and the one the page shows: it sets the line under the word, Forms, Family and History.
  // The word type text uses most comes first (bajo: "under" before "low"), by the word alone, so that nothing moves on a choice.
  // Until a language's file is in (a moment, once a session), Define says "Looking up…", so its first row never changes under the eye.
  const types = useWordTypes(language);
  const typesIn = !waitsForWordTypes(language);
  const groups = useMemo(
    () => (typesIn ? groupsOf(entry, { language, word: group.key }, types) : []),
    [entry, group.key, language, types, typesIn],
  );
  const [linkedTo, setLinkedTo] = useState<string | null>(props.shownDefinition ?? null);
  useStartAgain(() => setLinkedTo(props.shownDefinition ?? null), [group.key, props.shownDefinition]);
  const shownHere = linkedTo === null ? null : closestText(flatSenses(groups).map((one) => one.sense.text), linkedTo);
  const linked = flatSenses(groups).find((one) => one.sense.text === shownHere);
  const chosen = linked ?? definitionAmong(groups, entry, { language, word: group.key });
  // A choice that changes the definition shows where it reached: the line under the word and the tabs that follow it
  // take a soft fill that fades (the reader test of Define: nothing showed that the other tabs had changed).
  const [changed, setChanged] = useState(0);
  useStartAgain(() => setChanged(0), [group.key]);
  const choose = (text: string) => {
    if (text !== chosen?.sense.text) setChanged((count) => count + 1);
    pickDefinition(language, group.key, text);
    // Picked on the page of a form, a definition of its dictionary word is that word's too: "to provide", picked on
    // spendet, was lost in the list, which holds spenden (first-hour visits, 25 Dec 2026). A pick it has of its own stays.
    const owner = groups.find((one) => flatSenses([one]).some(({ sense }) => sense.text === text));
    if (owner && !owner.own && pickedSense(language, owner.word) === null) pickSense(language, owner.word, text);
    setLinkedTo(null);
  };
  // The chosen definition's own word: the page's word, or the word it is a form of (vino "to come": venir).
  const chosenWord = chosen && !chosen.group.own ? chosen.group.word : null;
  const history = useWordHistory(
    language,
    chosenWord ?? written,
    (chosen ?? (entry && definitionOf(entry, { language, word: group.key }, types)))?.sense.partOfSpeech || null,
    chosenWord ? null : entry ? lemmaOf(entry, written) : null,
  );
  // The way to the parts on the Family tab, at the top of Context (root cause 5); only where there is a Family tab.
  const parts = useWordParts(language, family ? written : null);
  // Define first (Ane, 10 Dec); the Note tab is at the top of Define, so the page keeps five tabs at 320 px.
  const tabs: [WordTab, TabName][] = [
    ['define', 'Define'],
    ['context', 'Context'],
    ['forms', 'Forms'],
    ...(family ? [['family', 'Family'] as [WordTab, TabName]] : []),
    // Always in its place: greyed out while the history is asked for (undefined) and when none is found (null), so that
    // no tab moves when the answer comes (taking it away moved the others up to 60 px, 18 Dec).
    ['history', 'Origin'],
  ];

  // Another word starts on In context, with all its sentences; a word come back to, on the tab it was left on.
  useStartAgain(() => {
    setTab(props.startTab ?? 'define');
    setOnlyForm(null);
    setAttempt(0);
  }, [group.key]);

  return (
    <SheetFrame
      label={written}
      openKey={group.key}
      head={<WordHead group={group} language={language} chosen={chosen} changed={changed} result={typesIn ? lookup : null} onRetry={() => setAttempt((n) => n + 1)} met={occurrences ? storyFirst(occurrences)[0] ?? null : null} />}
      levels={<WordLevelRow word={group.key} language={language} level={vocabulary.level(language, group.key)} />}
      tabs={tabs}
      tab={tab}
      onTab={(next) => setTab(next)}
      changed={changed > 0 ? { tabs: FOLLOWING_TABS, count: changed } : undefined}
      waiting={history === undefined ? WAITING_TABS : undefined}
      empty={history === null ? WAITING_TABS : undefined}
      tabsLabel="About this word"
      noun="word"
      backLabel={props.backLabel}
      onBack={props.onBack}
    >
      {tab === 'define' && <DefineTab word={written} language={language} result={typesIn ? lookup : null} groups={groups} chosen={chosen} onChoose={choose} />}
      {tab === 'context' && <FamilyPointer parts={parts} lang={language} word={written} onOpen={() => setTab('family')} />}
      {tab === 'context' && (
        <ContextTab
          group={group}
          language={language}
          book={book}
          findingBook={props.findingBook}
          occurrences={occurrences}
          onlyForm={onlyForm}
          onShowAll={() => setOnlyForm(null)}
          chapterOf={props.chapterOf}
          onReadThere={props.onReadThere}
        />
      )}
      {tab === 'forms' && (
        <FormsTab
          group={group}
          language={language}
          likely={chosenWord ?? (chosen ? written : entry ? lemmaOf(entry, written) : null)}
          chosenKind={chosen?.group.kind ?? null}
          seen={occurrences ? occurrences.map((o) => o.form) : null}
          onPickForm={(form) => {
            setOnlyForm(form);
            setTab('context');
          }}
          tables={
            <WordTables
              word={written}
              language={language}
              definition={chosen?.sense.text ?? entry?.definitions[0]?.text ?? null}
              inBook={inBook(book, language, splitting)}
              onOpenWord={(word) => props.onOpenWord(word)}
            />
          }
        />
      )}
      {tab === 'family' && family?.(chosen?.sense.text ?? null)}
      {tab === 'history' && history === null && (
        <section class="vt-history" aria-label="Word history">
          <p class="vt-history-line">No history of this word was found.</p>
        </section>
      )}
      {tab === 'history' && history && <WordHistory history={history} language={language} word={history.of} onOpenWord={props.onOpenWord} />}
    </SheetFrame>
  );
}

/** The tab that waits for the word's history, and stays greyed out when none is found. */
const WAITING_TABS: readonly WordTab[] = ['history'];

/** The tabs that follow the definition chosen on Define. */
const FOLLOWING_TABS: readonly WordTab[] = ['forms', 'family', 'history'];

/**
 * The word in its mark, "to have · verb" on the line under it, and its practice dots. `changed` counts the choices
 * that changed the definition: each one fades a fill over the line.
 */
function WordHead(props: {
  group: WordGroup;
  language: string;
  chosen: ChosenSense | null;
  changed: number;
  /** The page's lookup, null until it and the word types are in, as on Define, so that the line is not replaced a moment later. */
  result: LookupResult | null;
  onRetry(): void;
  met: Occurrence | null;
}): JSX.Element {
  const { group, language, chosen, changed, result, onRetry, met } = props;
  const level = vocabulary.level(language, group.key);
  const marked = markedLine(language, group.key);
  const [pickingLists, setPickingLists] = useState(false);
  useStartAgain(() => setPickingLists(false), [group.key]);
  // No dictionary entry: the word read off the translation of the first sentence it was met in.
  const notFound = result !== null && !(result.ok && hasMeanings(result.entry));
  const around = notFound && met ? splitAtWord(met.sentence, language, (key) => key === met.word || standsFor(key, group.key, language)) : null;
  const fromSentence = wordFromSentence(useSentenceTranslations(around, language));
  // The definition chosen on Define (the reader's pick, or the one a link opened the page on), with its word type and,
  // for a definition of the word it is a form of, that word: "to come · verb · venir".
  const shown = chosen ?? (result?.ok && hasMeanings(result.entry) ? definitionOf(result.entry, { language, word: group.key }, null) : null);
  const definition = shown && [cutShort(shown.sense.text), [shown.sense.partOfSpeech.toLowerCase(), shown.group.own ? '' : shown.group.word].filter(Boolean).join(' · ')];
  // Read again when the language's analyser starts or changes, which is when a reading can first be given.
  void wordSplitting.value;
  const reading = readingShown(language, group.key, shown?.sense.text);
  return (
    <div class="vt-word-head">
      <div class="vt-word-title">
        <div class="vt-word-title-row">
          <h3 class="vt-word-word book-lang" lang={language}>
            <PanelWord word={group.key} level={level}>
              {group.asWritten ?? shownForm(language, group.key)}
            </PanelWord>
            {reading && (
              <span class="vt-word-reading">
                <Reading text={reading} />
              </span>
            )}
          </h3>
          <WordListsButton open={pickingLists} onPress={() => setPickingLists(!pickingLists)} />
        </div>
        <p class="vt-word-def vb-entry-meaning">
          {changed > 0 && <span key={changed} class="vt-changed" aria-hidden="true" />}
          {result === null ? (
            <span class="vb-quiet">Looking up the definition…</span>
          ) : definition ? (
            <>
              <DefinitionText text={definition[0] ?? ''} word={writtenWord(group)} lang={language} />
              {definition[1] && <span class="vt-word-pos"> · {definition[1]}</span>}
            </>
          ) : fromSentence ? (
            <FromSentence text={fromSentence} />
          ) : (
            // The one place the page says how the lookup went; Define below says nothing more (design check F-9, 17 Dec 2026).
            <span class="vb-quiet">{result.ok || result.reason === 'not-found' ? NO_DEFINITION : lookupFailedText(result.reason)}</span>
          )}
        </p>
      </div>
      {result !== null && !result.ok && result.reason !== 'not-found' && (
        <button type="button" class="btn btn-small btn-secondary vb-refetch" onClick={onRetry}>
          Try again
        </button>
      )}
      <PracticeDots word={group.key} language={language} />
      {marked && <p class="vt-word-marked-by">{marked}</p>}
      {pickingLists && (
        <div class="vt-word-lists">
          <ListsPicker lang={language} item={vocabulary.levelWord(language, group.key)} onClose={() => setPickingLists(false)} />
        </div>
      )}
    </div>
  );
}

/**
 * Add to your lists (TP3), as the low word panel has it: a round icon button at the end of the word's line, out of the
 * definition's way (Ane, 14 Dec). Add to your lists opens under the head and shows which lists the word is on; the
 * button stays where it is.
 */
function WordListsButton({ open, onPress }: { open: boolean; onPress: () => void }): JSX.Element {
  return (
    <button
      type="button"
      class="panel-button vt-word-lists-button"
      aria-label="Add to your lists"
      title="Add to your lists"
      aria-pressed={open}
      onClick={onPress}
    >
      <Icon name="lists" />
    </button>
  );
}

/**
 * The word's last practice answers, oldest first, as a session's dots draw them (R21 D, M3; PracticeDot): an ink dot
 * for right, an empty ink ring for missed. Nothing when the word has no answers kept. Said in words for a screen reader only.
 */
export function PracticeDots({ word, language }: { word: string; language: string }): JSX.Element | null {
  // Drawn again once the records are read, a moment after a book opens.
  practiceLoaded.value;
  const record = records(language)[vocabulary.levelWord(language, word)];
  const answers = [...(record?.answers ?? '')].slice(-HISTORY_LENGTH);
  if (answers.length === 0) return null;
  const missed = answers.filter((a) => a === 'm').length;
  return (
    <p class="vt-word-dots practice-dots">
      {/* Named in words (B-041): alone, the dots were read as page dots. */}
      <span class="vt-word-dots-label" aria-hidden="true">
        Recent practice
      </span>
      {answers.map((a, i) => (
        <PracticeDot key={i} state={a === 'm' ? 'missed' : 'done'} />
      ))}
      <span class="visually-hidden">
        Last {answers.length === 1 ? 'practice' : `${formatCount(answers.length)} practices`}: {formatCount(answers.length - missed)} right, {formatCount(missed)} missed
      </span>
    </p>
  );
}

/** The level row of the word (VT6): a press saves the level, as a button press. */
function WordLevelRow({ word, language, level }: { word: string; language: string; level: Level }): JSX.Element {
  const choose = async (chosen: Level) => {
    levelSetBy('button', null);
    try {
      await vocabulary.set(language, [{ word, level: chosen }]);
    } catch {
      showError('Could not save that change. Please try again.');
    }
  };
  return <LevelRow label={`Level of ${word}`} level={level} onChoose={(chosen) => void choose(chosen)} keys />;
}

/**
 * Context (option C, 8 Dec): every sentence of the book with the word, once, as one list in the book's order. Each
 * chapter's name is written once, as a heading that stays in view, with its count. The sentence nearest the reader's
 * place starts open and in view; an open sentence shows its translation and Open in book under it. A tap opens or
 * closes a sentence, and several can be open at once to compare them.
 */
export function ContextTab(props: {
  group: WordGroup;
  language: string;
  book: Book | null;
  occurrences: readonly Occurrence[] | null;
  onlyForm: string | null;
  onShowAll(): void;
  chapterOf: ChapterNamer | null;
  onReadThere(occurrence: Occurrence): void;
  /** Start with no sentence open: the word panel's page shows the sentence on screen above the list (WP7). */
  closed?: boolean;
  /** The book is still being read (see WordSheet's findingBook). */
  findingBook?: boolean;
}): JSX.Element {
  const { group, language, book, onlyForm } = props;
  const shown = useMemo(() => (props.occurrences ?? []).filter((o) => onlyForm === null || o.form === onlyForm), [props.occurrences, onlyForm]);
  // Which sentences are open, counted afresh for another word, form or list of sentences (worked out while rendering,
  // so that the list arriving later starts with the sentence nearest the reader's place open).
  const listKey = `${group.key}\u0000${onlyForm ?? ''}\u0000${props.occurrences?.length ?? -1}`;
  const [opened, setOpened] = useState<{ listKey: string; open: ReadonlySet<number>; inView: number | null }>({ listKey: '', open: new Set(), inView: null });
  const nearest = useMemo(() => nearestToPlace(shown, book), [shown, book]);
  const state = opened.listKey === listKey ? opened : { listKey, open: new Set(shown.length > 0 && !props.closed ? [nearest] : []), inView: props.closed ? null : nearest };
  const toggle = (index: number) => {
    const open = new Set(state.open);
    if (open.has(index)) open.delete(index);
    else open.add(index);
    setOpened({ listKey, open, inView: null });
  };
  const showChapterOf = (index: number) => setOpened({ listKey, open: new Set([...state.open, index]), inView: index });
  const wide = useMediaQuery(SIDE_BY_SIDE);
  if (!book && props.findingBook) return <p class="vt-word-empty">Finding the sentences in this book…</p>;
  if (!book) return <p class="vt-word-empty">Open a book to see this word in its sentences.</p>;
  if (props.occurrences === null) return <p class="vt-word-empty">Finding the sentences in this book…</p>;
  if (shown.length === 0) return <p class="vt-word-empty">{reader.book?.peek() === book ? 'This word is not in the book open now.' : 'This word is not in the book you read last.'}</p>;
  const members = new Set(group.words.map((w) => w.word));
  const matches = (key: string) => members.has(key) || standsFor(key, group.key, language);
  const firstOpen = [...state.open].sort((x, y) => x - y)[0] ?? 0;
  return (
    <div class="vt-context">
      {onlyForm !== null && (
        <p class="vt-showing">
          <span>
            Showing only <b lang={language}>{onlyForm}</b>: {formatCount(shown.length)} {shown.length === 1 ? 'sentence' : 'sentences'}
          </span>
          <button type="button" class="btn btn-secondary btn-small" onClick={props.onShowAll}>
            Show all
          </button>
        </p>
      )}
      {wide && props.chapterOf && (
        <ChapterBars
          shown={shown}
          at={firstOpen}
          level={vocabulary.level(language, group.key)}
          chapterOf={props.chapterOf}
          onPick={showChapterOf}
        />
      )}
      <SentenceList
        key={listKey}
        shown={shown}
        open={state.open}
        inView={state.inView}
        language={language}
        matches={matches}
        chapterOf={props.chapterOf}
        onToggle={toggle}
        onReadThere={props.onReadThere}
      />
    </div>
  );
}

/**
 * The sentence nearest the reader's place in the open book, when this is that book; else the first. A sentence of the
 * story comes before an entry of the book's glossary or index (R22, Ruth: reading the glossary opened every word on it).
 */
function nearestToPlace(shown: readonly Occurrence[], book: Book | null): number {
  // (Tests may stand in a reader without these.)
  const place = book && reader.book?.peek() === book ? (reader.progress?.peek() ?? null) : null;
  const story = storyFirst(shown);
  if (story.length === 0) return 0;
  let best = story[0]!;
  if (place !== null) for (const occurrence of story) if (Math.abs(occurrence.at - place) < Math.abs(best.at - place)) best = occurrence;
  return shown.indexOf(best);
}

/** The sentences of running text; all of them when every one is an entry of a list (a word met only in the glossary). */
function storyFirst(occurrences: readonly Occurrence[]): readonly Occurrence[] {
  const story = occurrences.filter((occurrence) => !occurrence.inList);
  return story.length > 0 ? story : occurrences;
}

/**
 * Where the word's sentences are, chapter by chapter (VT10, on a wide computer): one bar per chapter, as tall as its
 * share of the sentences, the shown sentence's chapter outlined and a mark under the chapter you are in. A click on a
 * bar shows that chapter's first sentence.
 */
function ChapterBars(props: {
  shown: readonly Occurrence[];
  at: number;
  /** The word's level: the bars wear its colour. */
  level: Level;
  chapterOf: ChapterNamer;
  onPick(index: number): void;
}): JSX.Element | null {
  const { shown, at, chapterOf } = props;
  // Every chapter of the book, those sharing a file too, numbered as Contents and the bottom bar number them.
  const chapters = chapterOf.chapters;
  const firsts = useMemo(() => {
    const counts = new Map<ChapterName, { count: number; first: number }>();
    shown.forEach((occurrence, index) => {
      const chapter = chapterOf(occurrence.sectionIndex);
      if (!chapter) return;
      const now = counts.get(chapter);
      counts.set(chapter, now ? { count: now.count + 1, first: now.first } : { count: 1, first: index });
    });
    return counts;
  }, [shown, chapterOf]);
  // Before the story's chapters are known they have no numbers to draw the bars by.
  if (chapters.length < 2 || chapters.some((chapter) => chapter.number === null)) return null;
  const most = Math.max(1, ...[...firsts.values()].map((c) => c.count));
  const current = chapterOf(shown[at]?.sectionIndex ?? -1);
  const here = chapterOf(reader.sectionIndex.value);
  const hereAt = here === null ? -1 : chapters.indexOf(here);
  const met = firsts.size;
  const rtl = reader.rtl?.value === true;
  return (
    <div class="vt-chapters">
      <p class="vt-chapters-line">
        {formatCount(shown.length)} {shown.length === 1 ? 'sentence' : 'sentences'} in {formatCount(met)} of the {formatCount(chapters.length)}{' '}
        chapters in the book. Click a chapter to go to the sentences in it.
      </p>
      {/* Chapter 1 where the book starts: on the right in a right-to-left book (R23 youssef-15). */}
      <div class="vt-chapter-bars" data-level={props.level} dir={rtl ? 'rtl' : undefined}>
        {chapters.map((chapter, i) => {
          const found = firsts.get(chapter);
          const name = chapterText(chapter);
          return found ? (
            <button
              key={i}
              type="button"
              class={'vt-chapter-bar' + (chapter === current ? ' current' : '')}
              style={{ '--share': String(found.count / most) }}
              aria-label={`${name}: ${formatCount(found.count)} ${found.count === 1 ? 'sentence' : 'sentences'}`}
              title={name}
              aria-pressed={chapter === current}
              onClick={() => props.onPick(found.first)}
            />
          ) : (
            <span key={i} class="vt-chapter-bar none" title={name} aria-hidden="true" />
          );
        })}
      </div>
      <div class="vt-chapter-ends" aria-hidden="true" dir={rtl ? 'rtl' : undefined}>
        <span dir="ltr">Chapter {chapters[0]!.number}</span>
        <span>{chapters[chapters.length - 1]!.number}</span>
      </div>
      {hereAt >= 0 && (
        <p class={rtl ? 'vt-chapter-here vt-chapter-here-rtl' : 'vt-chapter-here'} style={{ '--at': String((hereAt + 0.5) / chapters.length) }}>
          <span dir="ltr">{rtl ? `you are in chapter ${here!.number} ▲` : `▲ you are in chapter ${here!.number}`}</span>
        </p>
      )}
    </div>
  );
}

/** How many sentences are listed at first, and how many more each press of "Show more" adds. */
const SENTENCES_AT_ONCE = 40;
/** How many of them are drawn in the press's own frame: more than a screen holds. The others follow in the next. */
const SENTENCES_FIRST = 12;

/** The sentences under their chapters' headings, in the book's order (see ContextTab). */
function SentenceList(props: {
  shown: readonly Occurrence[];
  open: ReadonlySet<number>;
  /** The sentence to bring into view: the one opened by the list itself or by a chapter bar, not by a tap. */
  inView: number | null;
  language: string;
  matches(key: string): boolean;
  chapterOf: ChapterNamer | null;
  onToggle(index: number): void;
  onReadThere(occurrence: Occurrence): void;
}): JSX.Element {
  const { shown, language, inView } = props;
  // A sentence far down a long list is listed, with those before it, when it is the one to show.
  const [limit, setLimit] = useState(SENTENCES_AT_ONCE);
  const listed = Math.max(limit, inView === null ? 0 : Math.ceil((inView + 1) / SENTENCES_AT_ONCE) * SENTENCES_AT_ONCE);
  const drawn = usePressDrawn() || (inView ?? 0) >= SENTENCES_FIRST ? listed : Math.min(listed, SENTENCES_FIRST);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (inView === null) return;
    const row = list.current?.querySelector<HTMLElement>(`[data-index="${inView}"]`);
    const page = row?.closest<HTMLElement>('.vt-word-page');
    if (!row || !page) return;
    // The first sentence leaves the page at its top; another comes in under the sticky chapter heading.
    if (inView === 0) return void (page.scrollTop = 0);
    const heading = row.closest('.vt-chapter-group')?.querySelector<HTMLElement>('.vt-chapter-head');
    page.scrollTop += row.getBoundingClientRect().top - page.getBoundingClientRect().top - (heading?.offsetHeight ?? 0);
  }, [inView]);
  const groups = chapterGroups(shown.slice(0, drawn), props.chapterOf);
  return (
    <div ref={list} class="vt-sentences">
      {groups.map(({ chapter, first, rows }) => (
        <section key={first} class="vt-chapter-group" aria-label={chapter ? chapterText(chapter) : undefined}>
          {chapter && (
            <h4 class="vt-chapter-head">
              <ChapterHeadName chapter={chapter} />
              <span class="vt-chapter-count">
                {' · '}
                {formatCount(countIn(shown, chapter, props.chapterOf))} {countIn(shown, chapter, props.chapterOf) === 1 ? 'sentence' : 'sentences'}
              </span>
            </h4>
          )}
          <ul class="vt-sentence-list">
            {rows.map((occurrence, i) => {
              const index = first + i;
              return (
                <SentenceRow
                  key={index}
                  index={index}
                  occurrence={occurrence}
                  open={props.open.has(index)}
                  language={language}
                  matches={props.matches}
                  onToggle={() => props.onToggle(index)}
                  onReadThere={() => props.onReadThere(occurrence)}
                />
              );
            })}
          </ul>
        </section>
      ))}
      {shown.length > listed && drawn === listed && (
        <button type="button" class="btn btn-secondary vt-sentences-more" onClick={() => setLimit(listed + SENTENCES_AT_ONCE)}>
          Show more ({formatCount(shown.length - listed)} left)
        </button>
      )}
    </div>
  );
}

/** Runs of sentences in the same chapter, each with the index of its first sentence. */
function chapterGroups(
  rows: readonly Occurrence[],
  chapterOf: ChapterNamer | null,
): { chapter: ChapterName | null; first: number; rows: Occurrence[] }[] {
  const groups: { chapter: ChapterName | null; first: number; rows: Occurrence[] }[] = [];
  rows.forEach((occurrence, index) => {
    const chapter = chapterOf?.(occurrence.sectionIndex) ?? null;
    const last = groups[groups.length - 1];
    if (last && last.chapter === chapter) last.rows.push(occurrence);
    else groups.push({ chapter, first: index, rows: [occurrence] });
  });
  return groups;
}

function countIn(shown: readonly Occurrence[], chapter: ChapterName, chapterOf: ChapterNamer | null): number {
  return shown.filter((o) => chapterOf?.(o.sectionIndex) === chapter).length;
}

/** One sentence of the list: a tap opens or closes it (ContextSentence, shared with a phrase's page). */
function SentenceRow(props: {
  index: number;
  occurrence: Occurrence;
  open: boolean;
  language: string;
  matches(key: string): boolean;
  onToggle(): void;
  onReadThere(): void;
}): JSX.Element {
  const { occurrence, language } = props;
  return (
    <ContextSentence index={props.index} sentence={occurrence.sentence} open={props.open} language={language} onToggle={props.onToggle} onReadThere={props.onReadThere}>
      <SentenceText text={occurrence.sentence} language={language} matches={props.matches} />
    </ContextSentence>
  );
}

/**
 * A word's tables: its own, or, for a word saved as printed whose dictionary form this device doesn't know yet (German
 * "wartet" before its definition was read), those of the one dictionary word that has it as a form.
 */
/**
 * The words whose tables the Forms tab may show for a word: the word itself where the table has it, and each
 * dictionary word it is a form of. A printed word may be several (Norwegian kastet: kaste "throw" or kast "a throw";
 * huset: hus or huse; Swedish kon: kon or ko), so the tab offers them as a pick-one row (4.7% of running words in the
 * Norwegian starter book showed an empty tab).
 */
function formsWords(table: ParadigmTable | null, word: string): string[] {
  if (!table) return [];
  const words = [word, ...table.lemmasOf(word).filter((lemma) => lemma !== word)];
  return words.filter((w) => table.of(w).length > 0);
}

/** The one to show first: the word of the definition chosen on Define, else the dictionary word the reader's picked meaning names, else the first. */
function likelyWord(words: readonly string[], language: string, key: string, likely: string | null): string | null {
  const named = definitionsPicked(language, key)[0]?.trim().match(/\bof\s+(\S+?)[.,;:)]*$/u)?.[1];
  return [likely, named].find((w): w is string => !!w && words.includes(w)) ?? words[0] ?? null;
}

/** Word types whose words never change form: a definition of one has no table of its own. */
const UNCHANGING_KINDS = new Set(['preposition', 'adverb', 'conjunction', 'interjection', 'particle', 'postposition']);

/** The kinds of word a word's tables are, as a reader says them: "verb", "noun and adjective". */
/** A table's kind as the dictionary names a word type. */
const KIND_NAMES = { verb: 'verb', noun: 'noun', adj: 'adjective', pron: 'pronoun', art: 'article' } as const;

function kindsOf(table: ParadigmTable, word: string): string {
  const kinds = [...new Set(table.of(word).map((p) => KIND_NAMES[p.kind]))];
  return kinds.join(' and ');
}

/**
 * How often a word is in the open book, by its key, from the read the app has already made of it (book-scan.ts): none
 * is started here, so a page opened before the read is done counts nothing until it is.
 */
function inBook(book: Book | null, language: string, splitting: number): (word: string) => number {
  const read = book ? bookReadNow({ book, language, splitting }) : null;
  const words = read?.words;
  return (word) => words?.get(word) ?? 0;
}

/**
 * Other forms (VT15): the conjugation table where the language has one; otherwise every known form in one list. Above
 * them, `tables`: where a word has them, the tables of a language whose words keep one form (WordTables.tsx).
 */
function FormsTab({
  group,
  language,
  likely,
  chosenKind,
  seen,
  onPickForm,
  tables: wordTables,
}: {
  group: WordGroup;
  language: string;
  /** The dictionary word to show first: the one the definition chosen on Define belongs to, else the one the entry says it is a form of. */
  likely: string | null;
  /** The word type of the definition chosen on Define ("preposition"), or null. */
  chosenKind: string | null;
  seen: readonly string[] | null;
  onPickForm(form: string): void;
  tables: JSX.Element;
}): JSX.Element {
  const paradigms = useParadigms(language);
  const [chosen, setChosen] = useState<string | null>(null);
  useStartAgain(() => setChosen(null), [group.key, language]);
  const times = useMemo(() => {
    const count = new Map<string, number>();
    for (const form of seen ?? []) count.set(form, (count.get(form) ?? 0) + 1);
    return count;
  }, [seen]);
  if (paradigms === 'loading') return <p class="vt-word-empty">Loading the table of forms…</p>;
  // The book's forms are word keys, in lower case; a table spells German nouns with their capital (Schule), and
  // Arabic forms with their vowel marks (كَتَبَ), which a key leaves out.
  const keyOf = (form: string) => (times.has(form) ? form : normalizeWord(form, language));
  const timesOf = (form: string) => times.get(keyOf(form)) ?? 0;
  const pickForm = (form: string) => onPickForm(keyOf(form));
  const words = formsWords(paradigms, writtenWord(group));
  const shownWord = chosen !== null && words.includes(chosen) ? chosen : likelyWord(words, language, group.key, likely);
  const choice =
    paradigms && words.length > 1 ? (
      <div class="joined-row vb-parts vt-forms-choice" role="group" aria-label="Which word this is">
        {words.map((word) => (
          <button key={word} type="button" aria-pressed={word === shownWord} onClick={() => setChosen(word)}>
            <span class="vb-part-text book-lang" lang={language}>
              {word}
            </span>
            <span class="vb-part-under">{kindsOf(paradigms, word)}</span>
          </button>
        ))}
      </div>
    ) : null;
  // The definition chosen on Define sets which tables show (Ane, 10 Dec: decir "saying", a noun, showed the verb's
  // tenses too): only the tables of its word type, where the word has one of that type. A word picked in the row
  // above is shown whole, as is a word with no table of the chosen type (a preposition: see `unchanging`).
  const all = paradigms && shownWord ? ownTables(paradigms.of(shownWord)) : [];
  const ofKind = chosen === null && chosenKind ? all.filter((p) => KIND_NAMES[p.kind] === chosenKind) : [];
  const tables = (ofKind.length > 0 ? ofKind : all)
    .map((p) => layParadigm(language, p, timesOf))
    .filter((t): t is LaidTable => t !== null);
  // An adjective that is also a noun (chico) shows the noun as one line under its grid: "As a noun: el chico, los chicos".
  const adjective = tables.find((t) => t.groups[0]?.cards[0]?.title === 'Adjective');
  const nounLine = adjective ? tables.find((t) => t.groups[0]?.cards[0]?.title === 'Noun') : undefined;
  const drawn = tables.filter((t) => t !== nounLine);
  const cells = tables.flatMap((t) => t.groups.flatMap((g) => g.cards.flatMap((c) => c.cells)));
  const total = new Set(cells.map((c) => c.form)).size;
  const met = new Set(cells.filter((c) => c.met > 0).map((c) => c.form)).size;
  const unseen = cells.find((c) => c.met === 0)?.form ?? null;
  const key = seen ? (
    <FormsKey seen={met} total={total} seenSample={cells.find((c) => c.met > 0)?.form ?? null} unseenSample={unseen} language={language} onPickForm={pickForm} />
  ) : (
    <NoBookLine />
  );
  // Every form met wears the level of the word whose forms these are (Ane, 10 Dec): one word, one level.
  if (tables.length === 0)
    return (
      <FormsLevel.Provider value={vocabulary.level(language, group.key)}>
        {wordTables}
        <PlainForms group={group} language={language} times={times} known={seen !== null} onPickForm={onPickForm} />
      </FormsLevel.Provider>
    );
  // A definition of a kind of word that does not change (bajo "under", a preposition) says so above the tables of the
  // kinds that do, so that the adjective's grid is not taken for the preposition's.
  const unchanging = chosenKind && UNCHANGING_KINDS.has(chosenKind) && shownWord === writtenWord(group) && paradigms && !kindsOf(paradigms, shownWord).includes(chosenKind);
  return (
    <FormsLevel.Provider value={vocabulary.level(language, shownWord ?? group.key)}>
    <div class="vt-forms">
      {unchanging && (
        <p class="vt-forms-unchanging">
          As {/^[aeiou]/.test(chosenKind) ? 'an' : 'a'} {chosenKind},{' '}
          <span class="book-lang" lang={language}>
            {writtenWord(group)}
          </span>{' '}
          doesn’t change form.
        </p>
      )}
      {choice}
      {key}
      {drawn.map((table, i) => (
        <FormTable key={i} table={table} titled={drawn.length > 1} language={language} onPickForm={pickForm} />
      ))}
      {nounLine && <NounLine table={nounLine} language={language} onPickForm={pickForm} />}
      <OutsideTheTable forms={[...times.keys()].filter((form) => !cells.some((c) => c.form.toLowerCase() === form))} times={times} language={language} onPickForm={onPickForm} />
    </div>
    </FormsLevel.Provider>
  );
}

/** The level of the word whose forms the tab shows: every form met wears it. */
const FormsLevel = createContext<Level>(0);

/**
 * Forms seen in this book that the table has no cell for (Korean 구름에게로, a noun with two particles): listed under the
 * tables, so that no form the reader met goes missing from the tab.
 */
function OutsideTheTable({ forms, times, language, onPickForm }: { forms: string[]; times: ReadonlyMap<string, number>; language: string; onPickForm(form: string): void }): JSX.Element | null {
  if (forms.length === 0) return null;
  const sorted = [...forms].sort((a, b) => times.get(b)! - times.get(a)! || a.localeCompare(b));
  return (
    <section class="vt-tense">
      <h4 class="vt-tense-head">
        <span>Also in this book</span>
      </h4>
      <ul class="vt-plain-forms book-lang" lang={language}>
        {sorted.map((form) => (
          <li key={form}>
            <FormCell form={form} met language={language} onPickForm={onPickForm} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The key above the tables (style guide 2.12: show it, don't explain it in grey): a form seen in this book, wearing
 * its mark, beside "Seen in this book: 2 of 41"; a form not seen yet, in grey, beside "Not seen yet".
 */
function FormsKey(props: {
  seen: number;
  total: number;
  seenSample: string | null;
  unseenSample: string | null;
  language: string;
  onPickForm(form: string): void;
}): JSX.Element {
  const { seen, total, seenSample, unseenSample, language } = props;
  return (
    <p class="vt-forms-key">
      <span class="vt-forms-key-item">
        {seenSample && (
          <span class="vt-forms-key-sample book-lang" lang={language}>
            <FormCell form={seenSample} met language={language} onPickForm={props.onPickForm} />
          </span>
        )}
        <span>
          Seen in this book: <strong>{formatCount(seen)}</strong> of {formatCount(total)}
        </span>
      </span>
      {unseenSample && seen < total && (
        <span class="vt-forms-key-item">
          <span class="vt-forms-key-sample book-lang" lang={language}>
            <span class="vt-form-unmet">{unseenSample}</span>
          </span>
          <span>Not seen yet</span>
        </span>
      )}
    </p>
  );
}

/** With no book open there is nothing to count against. */
function NoBookLine(): JSX.Element {
  return <p class="vt-forms-key">Open a book to see which forms you have seen.</p>;
}

/** "As a noun: el chico, los chicos." Each form with its article, a met one wearing its highlight. */
function NounLine({ table, language, onPickForm }: { table: LaidTable; language: string; onPickForm(form: string): void }): JSX.Element {
  const grid = table.groups[0]?.cards[0]?.grid;
  const pairs = (grid?.rows ?? []).flatMap((row) => {
    const articles = row.label.split(' / ');
    return row.cells.flatMap((cell, i) => (cell ? [{ article: articles[i] ?? '', cell }] : []));
  });
  return (
    <p class="vt-info vt-noun-line">
      As a noun:{' '}
      {pairs.map(({ article, cell }, i) => (
        <span key={cell.form} class="book-lang" lang={language}>
          {i > 0 && ', '}
          {/* French and Italian l' joins its noun: l'arbre. */}
          {article && (article.endsWith("'") ? article : `${article} `)}
          <FormCell form={cell.form} met={cell.met > 0} language={language} onPickForm={onPickForm} />
        </span>
      ))}
      .
    </p>
  );
}

/** One table: its groups (Indicative, Subjunctive, Other) as a pick-one row that sticks while the tables scroll. */
function FormTable({ table, titled, language, onPickForm }: { table: LaidTable; titled: boolean; language: string; onPickForm(form: string): void }): JSX.Element {
  // A group with no name (a verb's infinitive, gerund and participle) is always shown, above the moods.
  const always = table.groups.filter((g) => g.name === '');
  const moods = table.groups.filter((g) => g.name !== '');
  // The table opens on the first group with a form seen in the book (Polish "duża": the feminine).
  const [shown, setShown] = useState(() => Math.max(0, moods.findIndex((g) => g.cards.some((c) => c.seen > 0))));
  const group = moods[Math.min(shown, moods.length - 1)];
  const cards = [...always.flatMap((g) => g.cards), ...(group?.cards ?? [])];
  const moodRow =
    moods.length > 1 ? (
      // The band is solid paper, so the rows scrolling under the stuck row never show through it.
      <div key="moods" class="vt-moods-band">
        <div class="joined-row icon-cells vt-moods" role="group" aria-label="Forms">
          {moods.map((g, i) => (
            <button key={g.name} type="button" aria-pressed={i === shown} onClick={() => setShown(i)}>
              {g.name}
            </button>
          ))}
        </div>
      </div>
    ) : null;
  return (
    <>
      {always.length === 0 && moodRow}
      {cards.map((card) => (
        <section key={card.title} class="vt-tense">
          {/* A tense is named ("Present · 4 seen"); a lone noun or adjective grid needs no name (VT17), but a grid among
              other cards does (Korean Commands among the joining forms). */}
          {(!card.grid || titled || cards.length > 1) && (
            <h4 class="vt-tense-head">
              <span>{card.title}</span>
              {card.seen > 0 && (
                <span class="vt-tense-seen">
                  <strong>{formatCount(card.seen)}</strong> seen
                </span>
              )}
            </h4>
          )}
          {card.grid ? (
            <FormGrid grid={card.grid} language={language} onPickForm={onPickForm} />
          ) : (
            <table class="vt-tense-table">
              <tbody>
                {card.cells.map((cell) => (
                  <tr key={cell.label}>
                    <th scope="row">{cell.label}</th>
                    <td class="book-lang" lang={language}>
                      <FormCell form={cell.form} met={cell.met > 0} language={language} onPickForm={onPickForm} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )).flatMap((section, i) => (always.length > 0 && i === always.reduce((n, g) => n + g.cards.length, 0) - 1 ? [section, moodRow] : [section]))}
    </>
  );
}

/** A noun's or adjective's grid as grammar books print it: gender across the top, number down the side. */
function FormGrid({ grid, language, onPickForm }: { grid: LaidGrid; language: string; onPickForm(form: string): void }): JSX.Element {
  const heads = grid.columns.some((c) => c !== '');
  return (
    // Three columns (Korean now / past / will) leave each form less room: a narrower label column and smaller forms.
    <table class={'vt-tense-table vt-form-grid' + (grid.columns.length >= 3 ? ' vt-form-grid-wide' : '')}>
      {heads && (
        <thead>
          <tr>
            <td />
            {grid.columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {grid.rows.map((row) => (
          <tr key={row.label}>
            <th scope="row">{row.label}</th>
            {row.cells.map((cell, i) => (
              <td key={i} class="book-lang" lang={language}>
                {cell ? (
                  <FormCell form={cell.form} met={cell.met > 0} language={language} onPickForm={onPickForm} />
                ) : (
                  <span class="vt-form-none" aria-label="no such form">
                    –
                  </span>
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A form met wears its word's level and opens its sentences; one not met is plain muted text. */
function FormCell({ form, met, onPickForm }: { form: string; met: boolean; language: string; onPickForm(form: string): void }): JSX.Element {
  const level = useContext(FormsLevel);
  if (!met) return <span class="vt-form-unmet">{form}</span>;
  return (
    // A finger's tap is the button's (its sentences); the word itself answers a mouse and a hold as in the book (PanelWord).
    <button type="button" class="vt-form-met" aria-label={`Show sentences with ${form}`} onClick={() => onPickForm(form)}>
      <PanelWord word={form} level={level} onMeaning={() => onPickForm(form)}>
        {form}
      </PanelWord>
    </button>
  );
}

/** Where no table is known: the forms met first, most frequent first, wearing their mark; then the others, muted. */
function PlainForms(props: {
  group: WordGroup;
  language: string;
  times: ReadonlyMap<string, number>;
  /** A book is open, so the forms seen in it are known. */
  known: boolean;
  onPickForm(form: string): void;
}): JSX.Element {
  const { group, language, times } = props;
  const met = [...times.keys()].sort((a, b) => times.get(b)! - times.get(a)! || a.localeCompare(b));
  const metSet = new Set(met);
  const others = [writtenWord(group), ...group.words.map((w) => w.word), ...registryTables.formsOf(language, writtenWord(group))].filter(
    (form, i, all) => !metSet.has(form) && all.indexOf(form) === i,
  );
  // The key's sample tells a seen form from one not seen yet. With one form in the list it only repeats that form, and
  // the word reads as listed twice (Ane, 12 Dec: "devolviéndosela" twice on its Forms tab).
  const several = met.length + others.length > 1;
  return (
    <div class="vt-forms">
      {props.known ? (
        <FormsKey
          seen={met.length}
          total={met.length + others.length}
          seenSample={several ? (met[0] ?? null) : null}
          unseenSample={several ? (others[0] ?? null) : null}
          language={language}
          onPickForm={props.onPickForm}
        />
      ) : (
        <NoBookLine />
      )}
      <ul class="vt-plain-forms book-lang" lang={language}>
        {met.map((form) => (
          <li key={form}>
            <FormCell form={form} met language={language} onPickForm={props.onPickForm} />
          </li>
        ))}
        {others.map((form) => (
          <li key={form}>
            <span class="vt-form-unmet">{form}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * "Chapter 1 · الفصل الأول": the book's name for the chapter set apart, so that in a right-to-left book the count
 * after it stays after it ("· 9 sentences") instead of joining the Arabic run.
 */
export function ChapterHeadName({ chapter }: { chapter: ChapterName }): JSX.Element {
  const title = titleWithoutNumber(chapter);
  if (chapter.number === null) return <bdi>{title}</bdi>;
  return (
    <>
      Chapter {chapter.number}
      {title !== '' && (
        <>
          {' · '}
          <bdi>{title}</bdi>
        </>
      )}
    </>
  );
}
