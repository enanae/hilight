/**
 * A word opened from Vocabulary's list (stories VT6, VT9, VT12, VT15, VT16): a sheet over the list. Its top bar, on the
 * desk tone, holds the word in its mark, its definition, the reader's note and "Your level for this word"; it shrinks
 * to two short lines once the page below is scrolled, keeping the level row. Three file tabs join that bar to the
 * page, which alone scrolls: In context (the book's sentences one at a time, "9 of 46" and the chapter), Other forms (a
 * conjugation table where the language has one, seen forms wearing their highlight) and Family (the tree). The last
 * row is Back to list.
 */
import { shownForm } from '../../../vocab/shown-forms';
import type { ComponentChildren, JSX } from 'preact';
import { markedLine } from '../../marked-line';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { layParadigm, type LaidGrid, type LaidTable } from '../../../forms/paradigm-layout';
import { loadParadigms, PARADIGM_LANGUAGES, type ParadigmTable } from '../../../forms/paradigms';
import { registryTables } from '../../../phrases/forms';
import type { Book, Level } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import type { Occurrence } from '../../../vocab/occurrences';
import { standsFor } from '../../../vocab/stands-for';
import { vocabulary } from '../../../vocab/vocabulary';
import { chapterText, type ChapterName } from '../../chapter-names';
import { formatCount } from '../../format';
import { levelSetBy } from '../../level-source';
import { reader } from '../../actions';
import { showError } from '../../state';
import { SIDE_BY_SIDE, useMediaQuery } from '../../use-media';
import { Icon } from '../Icon';
import { FromSentence } from '../FromSentence';
import { splitAtWord, useSentenceTranslations, wordFromSentence } from '../../sentence-help';
import { partOfSpeech, shortGloss, useLookup } from './meaning';
import { PanelWord } from './PanelWord';
import { LevelRow, SheetFrame } from './SheetFrame';
import { SentenceText } from './SentenceText';
import { useOccurrences } from './use-occurrences';
import { WordHistory } from './WordHistory';

export type WordTab = 'context' | 'forms' | 'family';

interface Props {
  group: WordGroup;
  language: string;
  book: Book | null;
  splitting: number;
  note: string | null;
  /** The chapter a section is in, for "14 · ¡Zama es genial!"; null without a book. */
  chapterOf: ((section: number) => ChapterName | null) | null;
  onReadThere(occurrence: Occurrence): void;
  /** The family tree, or null where the language has no family data (story Q7): then there is no Family tab. */
  family: ComponentChildren | null;
  /** "Back to list", or "Back to hacer" for a relative opened from a family. */
  backLabel: string;
  onBack(): void;
  /** Opens another word's page over this one: a part of the word or one of its characters, from its history. */
  onOpenWord(word: string): void;
}

export function WordSheet(props: Props): JSX.Element {
  const { group, language, book, splitting, family } = props;
  const [tab, setTab] = useState<WordTab>('context');
  // The form picked in Other forms ("Tap one for its sentences"): In context shows only its sentences.
  const [onlyForm, setOnlyForm] = useState<string | null>(null);
  const found = useOccurrences(book, language, splitting, group);
  const occurrences = found?.occurrences ?? null;
  const tabs: [WordTab, string][] = [['context', 'Context'], ['forms', 'Forms'], ...(family ? [['family', 'Family'] as [WordTab, string]] : [])];

  // Another word starts on In context, with all its sentences.
  useEffect(() => {
    setTab('context');
    setOnlyForm(null);
  }, [group.key]);

  return (
    <SheetFrame
      label={group.key}
      openKey={group.key}
      head={<WordHead group={group} language={language} note={props.note} met={occurrences?.[0] ?? null} onOpenWord={props.onOpenWord} />}
      levels={<WordLevelRow word={group.key} language={language} level={vocabulary.level(language, group.key)} />}
      tabs={tabs}
      tab={tab}
      onTab={(next) => setTab(next)}
      tabsLabel="About this word"
      noun="word"
      backLabel={props.backLabel}
      onBack={props.onBack}
    >
      {tab === 'context' && (
        <ContextTab
          group={group}
          language={language}
          book={book}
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
          seen={occurrences ? occurrences.map((o) => o.form) : null}
          onPickForm={(form) => {
            setOnlyForm(form);
            setTab('context');
          }}
        />
      )}
      {tab === 'family' && family}
    </SheetFrame>
  );
}

/** The word in its mark, "to have · verb" on the line under it, its history drawn under that, and the reader's note. */
function WordHead(props: { group: WordGroup; language: string; note: string | null; met: Occurrence | null; onOpenWord(word: string): void }): JSX.Element {
  const { group, language, note, met, onOpenWord } = props;
  const level = vocabulary.level(language, group.key);
  const marked = markedLine(language, group.key);
  const [attempt, setAttempt] = useState(0);
  const result = useLookup(language, group.key, attempt);
  // No dictionary entry: the word read off the translation of the first sentence it was met in.
  const notFound = result !== null && !result.ok && result.reason === 'not-found';
  const around = notFound && met ? splitAtWord(met.sentence, language, (key) => key === met.word || standsFor(key, group.key, language)) : null;
  const fromSentence = wordFromSentence(useSentenceTranslations(around, language));
  const definition = result?.ok ? [shortGloss(result.entry), partOfSpeech(result.entry)] : null;
  return (
    <div class="vt-word-head">
      <div class="vt-word-title">
        <h3 class="vt-word-word book-lang" lang={language}>
          <PanelWord word={group.key} level={level}>
            {shownForm(language, group.key)}
          </PanelWord>
        </h3>
        <p class="vt-word-def vb-entry-meaning">
          {result === null ? (
            <span class="vb-quiet">Looking up the definition…</span>
          ) : definition ? (
            <>
              {definition[0]}
              {definition[1] && <span class="vt-word-pos"> · {definition[1]}</span>}
            </>
          ) : fromSentence ? (
            <FromSentence text={fromSentence} />
          ) : (
            <span class="vb-quiet">
              {result.ok
                ? ''
                : result.reason === 'offline'
                  ? 'You are offline, so the definition cannot be looked up now.'
                  : 'No definition found in the dictionary.'}
            </span>
          )}
        </p>
      </div>
      <WordHistory language={language} word={group.key} shownPartOfSpeech={definition?.[1] || null} onOpenWord={onOpenWord} />
      {result !== null && !result.ok && (
        <button type="button" class="btn btn-small btn-secondary vb-refetch" onClick={() => setAttempt((n) => n + 1)}>
          Look up again
        </button>
      )}
      {marked && <p class="vt-word-marked-by">{marked}</p>}
      {note && (
        <p class="vt-word-note vb-entry-note" dir="auto">
          <span class="vt-word-note-label">Your note: </span>
          <span class="vt-word-note-text">“{note}”</span>
        </p>
      )}
    </div>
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
  return <LevelRow label={`Level of ${word}`} level={level} caption="your level for this word" onChoose={(chosen) => void choose(chosen)} />;
}

/** In context (VT6): one sentence of the book at a time with the word marked, "9 of 46" and its chapter, and Open in book. */
function ContextTab(props: {
  group: WordGroup;
  language: string;
  book: Book | null;
  occurrences: readonly Occurrence[] | null;
  onlyForm: string | null;
  onShowAll(): void;
  chapterOf: ((section: number) => ChapterName | null) | null;
  onReadThere(occurrence: Occurrence): void;
}): JSX.Element {
  const { group, language, book, onlyForm } = props;
  const shown = useMemo(() => (props.occurrences ?? []).filter((o) => onlyForm === null || o.form === onlyForm), [props.occurrences, onlyForm]);
  // The sentence shown, counted afresh for another word, form or list of sentences (worked out while rendering, so
  // that a step taken just as the sentences arrive is not undone by a later effect).
  const listKey = `${group.key}\u0000${onlyForm ?? ''}\u0000${props.occurrences?.length ?? -1}`;
  const [step, setStep] = useState({ listKey, at: 0 });
  const at = step.listKey === listKey ? step.at : 0;
  const setAt = (next: number) => setStep({ listKey, at: next });
  const wide = useMediaQuery(SIDE_BY_SIDE);
  if (!book) return <p class="vt-word-empty">Open a book to see this word in its sentences.</p>;
  if (props.occurrences === null) return <p class="vt-word-empty">Finding the sentences in this book…</p>;
  if (shown.length === 0) return <p class="vt-word-empty">This word is not in the book open now.</p>;
  const members = new Set(group.words.map((w) => w.word));
  const matches = (key: string) => members.has(key) || standsFor(key, group.key, language);
  const occurrence = shown[Math.min(at, shown.length - 1)]!;
  const chapter = props.chapterOf?.(occurrence.sectionIndex) ?? null;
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
          at={Math.min(at, shown.length - 1)}
          sectionCount={book.sectionCount}
          level={vocabulary.level(language, group.key)}
          chapterOf={props.chapterOf}
          onPick={setAt}
        />
      )}
      <p class="vt-sentence book-lang" lang={language}>
        <SentenceText text={occurrence.sentence} language={language} matches={matches} />
      </p>
      <div class="vt-stepper">
        <button type="button" class="btn btn-secondary vt-stepper-btn" aria-label="Previous sentence" disabled={at === 0} onClick={() => setAt(at - 1)}>
          ‹
        </button>
        <p class="vt-stepper-where" aria-live="polite">
          <b>
            {formatCount(at + 1)} of {formatCount(shown.length)}
          </b>
          {chapter && <span class="vt-stepper-chapter">{chapterText(chapter)}</span>}
        </p>
        <button
          type="button"
          class="btn btn-secondary vt-stepper-btn"
          aria-label="Next sentence"
          disabled={at >= shown.length - 1}
          onClick={() => setAt(at + 1)}
        >
          ›
        </button>
      </div>
      <button type="button" class="btn btn-secondary btn-small vt-read-there" onClick={() => props.onReadThere(occurrence)}>
        Open in book
        <Icon name="chevron-right" class="btn-arrow" />
      </button>
      <OtherSentences
        key={listKey}
        shown={shown}
        at={Math.min(at, shown.length - 1)}
        language={language}
        matches={matches}
        chapterOf={props.chapterOf}
        onPick={setAt}
      />
    </div>
  );
}

/**
 * Where the word's sentences are, chapter by chapter (VT10, on a wide computer): one bar per chapter, as tall as its
 * share of the sentences, the shown sentence's chapter outlined and a mark under the chapter you are in. A click on a
 * bar shows that chapter's first sentence.
 */
function ChapterBars(props: {
  shown: readonly Occurrence[];
  at: number;
  sectionCount: number;
  /** The word's level: the bars wear its colour. */
  level: Level;
  chapterOf(section: number): ChapterName | null;
  onPick(index: number): void;
}): JSX.Element | null {
  const { shown, at, chapterOf } = props;
  const chapters = useMemo(() => {
    const byNumber = new Map<number, ChapterName>();
    for (let section = 0; section < props.sectionCount; section++) {
      const chapter = chapterOf(section);
      if (chapter && !byNumber.has(chapter.number)) byNumber.set(chapter.number, chapter);
    }
    return [...byNumber.values()].sort((a, b) => a.number - b.number);
  }, [props.sectionCount, chapterOf]);
  const firsts = useMemo(() => {
    const counts = new Map<number, { count: number; first: number }>();
    shown.forEach((occurrence, index) => {
      const number = chapterOf(occurrence.sectionIndex)?.number;
      if (number === undefined) return;
      const now = counts.get(number);
      counts.set(number, now ? { count: now.count + 1, first: now.first } : { count: 1, first: index });
    });
    return counts;
  }, [shown, chapterOf]);
  if (chapters.length < 2) return null;
  const most = Math.max(1, ...[...firsts.values()].map((c) => c.count));
  const current = chapterOf(shown[at]?.sectionIndex ?? -1)?.number;
  const here = chapterOf(reader.sectionIndex.value)?.number;
  const hereAt = here === undefined ? -1 : chapters.findIndex((c) => c.number === here);
  const met = [...firsts.keys()].length;
  return (
    <div class="vt-chapters">
      <p class="vt-chapters-line">
        {formatCount(shown.length)} {shown.length === 1 ? 'sentence' : 'sentences'} in {formatCount(met)} of the book’s {formatCount(chapters.length)}{' '}
        chapters. Click a chapter to go to its sentences.
      </p>
      <div class="vt-chapter-bars" data-level={props.level}>
        {chapters.map((chapter) => {
          const found = firsts.get(chapter.number);
          const name = chapterText(chapter);
          return found ? (
            <button
              key={chapter.number}
              type="button"
              class={'vt-chapter-bar' + (chapter.number === current ? ' current' : '')}
              style={{ '--share': String(found.count / most) }}
              aria-label={`${name}: ${formatCount(found.count)} ${found.count === 1 ? 'sentence' : 'sentences'}`}
              title={name}
              aria-pressed={chapter.number === current}
              onClick={() => props.onPick(found.first)}
            />
          ) : (
            <span key={chapter.number} class="vt-chapter-bar none" title={name} aria-hidden="true" />
          );
        })}
      </div>
      <div class="vt-chapter-ends" aria-hidden="true">
        <span>Chapter {chapters[0]!.number}</span>
        <span>{chapters[chapters.length - 1]!.number}</span>
      </div>
      {hereAt >= 0 && (
        <p class="vt-chapter-here" style={{ '--at': String((hereAt + 0.5) / chapters.length) }}>
          <span>▲ you are in chapter {here}</span>
        </p>
      )}
    </div>
  );
}

/** How many other sentences are listed at first, and how many more each press of "Show more" adds. */
const OTHERS_AT_ONCE = 40;

/**
 * The word's other sentences under the one shown (story IN2), so the page is never empty below it: each with its
 * chapter, in the book's order. A tap on one shows it above, with its place in "9 of 46"; the marked word in it
 * answers a mouse and a hold as in the book.
 */
function OtherSentences(props: {
  shown: readonly Occurrence[];
  at: number;
  language: string;
  matches(key: string): boolean;
  chapterOf: ((section: number) => ChapterName | null) | null;
  onPick(index: number): void;
}): JSX.Element | null {
  const { shown, at, language } = props;
  const [limit, setLimit] = useState(OTHERS_AT_ONCE);
  if (shown.length < 2) return null;
  const others = shown.map((occurrence, index) => ({ occurrence, index })).filter(({ index }) => index !== at);
  const pick = (index: number, button: HTMLElement) => {
    props.onPick(index);
    button.closest('.vt-word-page')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  return (
    <section class="vt-others" aria-label="Other sentences in this book">
      <h4 class="vt-others-head">Other sentences in this book</h4>
      <ul class="vt-others-list">
        {others.slice(0, limit).map(({ occurrence, index }) => {
          const chapter = props.chapterOf?.(occurrence.sectionIndex) ?? null;
          return (
            <li key={index}>
              <button type="button" class="vt-other" onClick={(e) => pick(index, e.currentTarget)}>
                <span class="vt-other-sentence book-lang" lang={language}>
                  <SentenceText text={occurrence.sentence} language={language} matches={props.matches} />
                </span>
                <span class="vt-other-where">
                  {formatCount(index + 1)} of {formatCount(shown.length)}
                  {chapter && ` · ${chapterText(chapter)}`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {others.length > limit && (
        <button type="button" class="btn btn-secondary vt-others-more" onClick={() => setLimit(limit + OTHERS_AT_ONCE)}>
          Show more ({formatCount(others.length - limit)} left)
        </button>
      )}
    </section>
  );
}

/** The language's table of a word's forms, or null while it loads or where it has none. */
function useParadigms(language: string): ParadigmTable | null | 'loading' {
  const [table, setTable] = useState<ParadigmTable | null | 'loading'>(PARADIGM_LANGUAGES.has(language) ? 'loading' : null);
  useEffect(() => {
    if (!PARADIGM_LANGUAGES.has(language)) return setTable(null);
    let live = true;
    setTable('loading');
    void loadParadigms(language)
      .catch(() => null)
      .then((found) => live && setTable(found));
    return () => void (live = false);
  }, [language]);
  return table;
}

/** Other forms (VT15): the conjugation table where the language has one; otherwise every known form in one list. */
function FormsTab({
  group,
  language,
  seen,
  onPickForm,
}: {
  group: WordGroup;
  language: string;
  seen: readonly string[] | null;
  onPickForm(form: string): void;
}): JSX.Element {
  const paradigms = useParadigms(language);
  const times = useMemo(() => {
    const count = new Map<string, number>();
    for (const form of seen ?? []) count.set(form, (count.get(form) ?? 0) + 1);
    return count;
  }, [seen]);
  if (paradigms === 'loading') return <p class="vt-word-empty">Loading the table of forms…</p>;
  const tables = (paradigms?.of(group.key) ?? [])
    .map((p) => layParadigm(language, p, (form) => times.get(form) ?? 0))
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
    <FormsKey seen={met} total={total} seenSample={cells.find((c) => c.met > 0)?.form ?? null} unseenSample={unseen} language={language} onPickForm={onPickForm} />
  ) : (
    <NoBookLine />
  );
  if (tables.length === 0) return <PlainForms group={group} language={language} times={times} known={seen !== null} onPickForm={onPickForm} />;
  return (
    <div class="vt-forms">
      {key}
      {drawn.map((table, i) => (
        <FormTable key={i} table={table} titled={drawn.length > 1} language={language} onPickForm={onPickForm} />
      ))}
      {nounLine && <NounLine table={nounLine} language={language} onPickForm={onPickForm} />}
      <OutsideTheTable forms={[...times.keys()].filter((form) => !cells.some((c) => c.form === form))} times={times} language={language} onPickForm={onPickForm} />
    </div>
  );
}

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
          {article && `${article} `}
          <FormCell form={cell.form} met={cell.met > 0} language={language} onPickForm={onPickForm} />
        </span>
      ))}
      .
    </p>
  );
}

/** One table: its groups (Indicative, Subjunctive, Other) as a pick-one row that sticks while the tables scroll. */
function FormTable({ table, titled, language, onPickForm }: { table: LaidTable; titled: boolean; language: string; onPickForm(form: string): void }): JSX.Element {
  const [shown, setShown] = useState(0);
  // A group with no name (a verb's infinitive, gerund and participle) is always shown, above the moods.
  const always = table.groups.filter((g) => g.name === '');
  const moods = table.groups.filter((g) => g.name !== '');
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

/** A form met wears its level's mark and opens its sentences; one not met is plain muted text. */
function FormCell({ form, met, language, onPickForm }: { form: string; met: boolean; language: string; onPickForm(form: string): void }): JSX.Element {
  if (!met) return <span class="vt-form-unmet">{form}</span>;
  return (
    // A finger's tap is the button's (its sentences); the word itself answers a mouse and a hold as in the book (PanelWord).
    <button type="button" class="vt-form-met" aria-label={`Show sentences with ${form}`} onClick={() => onPickForm(form)}>
      <PanelWord word={form} level={vocabulary.level(language, form)} onMeaning={() => onPickForm(form)}>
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
  const others = [group.key, ...group.words.map((w) => w.word), ...registryTables.formsOf(language, group.key)].filter(
    (form, i, all) => !metSet.has(form) && all.indexOf(form) === i,
  );
  return (
    <div class="vt-forms">
      {props.known ? (
        <FormsKey
          seen={met.length}
          total={met.length + others.length}
          seenSample={met[0] ?? null}
          unseenSample={others[0] ?? null}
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
