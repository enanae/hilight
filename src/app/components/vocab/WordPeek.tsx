/**
 * The peek under a row of the word list (story V2): what the reader uses it
 * for, in that order. The sentence the word was last met in, in a box as
 * high as the word's longest sentence (up to five lines), so that the arrows
 * below it never move while stepping through them (design rule 2); the
 * arrows and the track of dots to step through its other sentences; its
 * forms met, most frequent first; and the way into the full entry.
 */
import { percentText } from '../../percent';
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Book } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { placeInBook, type Occurrence } from '../../../vocab/occurrences';
import { standsFor } from '../../../vocab/stands-for';
import { formatCount } from '../../format';
import { Icon } from '../Icon';
import { BookTrack } from './BookTrack';
import { PanelWord } from './PanelWord';
import { SentenceText } from './SentenceText';
import { useOccurrences } from './use-occurrences';
import { pointsWithMouse } from '../../input-modality';

/** How many forms the peek shows before "N more". */
const SHOWN_FORMS = 5;

interface Props {
  group: WordGroup;
  language: string;
  book: Book | null;
  splitting: number;
  /** Where the reader is: a section and how far through it. */
  position: { sectionIndex: number; scrollFraction: number } | null;
  onOpenEntry: () => void;
  onReadThere: (occurrence: Occurrence) => void;
}

export function WordPeek({ group, language, book, splitting, position, onOpenEntry, onReadThere }: Props): JSX.Element {
  const found = useOccurrences(book, language, splitting, group);
  const occurrences = found?.occurrences ?? [];
  const readTo = found && position ? placeInBook(found.sectionStarts, position.sectionIndex, position.scrollFraction) : null;
  const [index, setIndex] = useState<number | null>(null);
  const [allForms, setAllForms] = useState(false);
  // The sentence last met: the last one at or before where the reader is, else the first.
  useEffect(() => setIndex(null), [group.key]);
  const shown = index ?? lastMet(occurrences, readTo);
  const occurrence = occurrences[shown];
  const longest = useMemo(() => occurrences.reduce<Occurrence | null>((a, o) => (a && a.sentence.length >= o.sentence.length ? a : o), null), [occurrences]);
  const members = new Set(group.words.map((w) => w.word));
  const matches = (key: string) => members.has(key) || standsFor(key, group.key, language);
  const forms = allForms ? group.words : group.words.slice(0, SHOWN_FORMS);
  const hidden = group.words.length - forms.length;

  /** A finger's tap on a form: the next sentence with that form. */
  const showForm = (word: string) => {
    const from = shown + 1;
    const next = [...occurrences.slice(from), ...occurrences.slice(0, from)].find((o) => o.word === word);
    if (next) setIndex(occurrences.indexOf(next));
  };

  return (
    // The peek's own words are English and run left to right in a right-to-left book's list too; its sentences run their own way.
    <div class="vb-peek" dir="ltr">
      <div class="vb-peek-sentences">
        <p class="vb-peek-sentence book-lang" lang={language} dir="auto">
          {!book ? (
            <span class="vb-quiet">Open a book to see the sentences this word is in.</span>
          ) : found === null ? (
            <span class="vb-quiet">Finding the sentences in this book…</span>
          ) : occurrence ? (
            <SentenceText text={occurrence.sentence} language={language} matches={matches} />
          ) : (
            <span class="vb-quiet">This word is not in the book open now.</span>
          )}
        </p>
        {/* Unseen, the longest sentence holds the box's height, so the box keeps one height for the word. */}
        {longest && longest !== occurrence && (
          <p class="vb-peek-sentence vb-peek-sizer book-lang" lang={language} dir="auto" aria-hidden="true">
            {longest.sentence}
          </p>
        )}
      </div>
      {occurrences.length > 0 && occurrence && (
        <>
          <div class="vb-peek-where">
            <span aria-live="polite">
              Sentence {formatCount(shown + 1)} of {formatCount(occurrences.length)} · {percentIn(occurrence.at)} in
            </span>
            <button type="button" class="btn-secondary vb-read-there" onClick={() => onReadThere(occurrence)}>
              Read there
              <Icon name="chevron-right" class="btn-arrow" />
            </button>
          </div>
          <div class="vb-step">
            <button type="button" class="vb-step-btn" aria-label="Previous sentence" disabled={shown === 0} onClick={() => setIndex(shown - 1)}>
              <Icon name="chevron-left" size={20} />
            </button>
            <BookTrack places={occurrences.map((o) => o.at)} current={shown} readTo={readTo} onPick={setIndex} />
            <button type="button" class="vb-step-btn" aria-label="Next sentence" disabled={shown >= occurrences.length - 1} onClick={() => setIndex(shown + 1)}>
              <Icon name="chevron-right" size={20} />
            </button>
          </div>
        </>
      )}
      <div class="vb-peek-forms">
        <span class="vb-label">Forms</span>
        {forms.map((form) => (
          <button key={form.word} type="button" class="vb-form" lang={language} dir="auto" onClick={() => showForm(form.word)}>
            <PanelWord word={form.word} level={form.level}>
              {form.word}
            </PanelWord>
          </button>
        ))}
        {hidden > 0 && (
          <button type="button" class="vb-link vb-more-forms" onClick={() => setAllForms(true)}>
            {formatCount(hidden)} more
          </button>
        )}
      </div>
      <button type="button" class="btn-secondary vb-open-entry" onClick={onOpenEntry}>
        Open entry
        <Icon name="chevron-right" class="btn-arrow" />
      </button>
      <p class="vb-hint">{changeHint()}</p>
    </div>
  );
}

/** "46%": how far into the book a place is. */
export function percentIn(at: number): string {
  return percentText(at);
}

/** The last sentence at or before the reader's place, else the first. */
export function lastMet(occurrences: readonly Occurrence[], readTo: number | null): number {
  if (readTo === null) return 0;
  let last = 0;
  occurrences.forEach((o, i) => {
    if (o.at <= readTo) last = i;
  });
  return last;
}

/** How a level is changed here: with a mouse a click, with a finger a hold, as in the book. */
export function changeHint(): string {
  const mouse = pointsWithMouse();
  return mouse ? 'Click any marked word to change its level, as in the book.' : 'Hold any marked word to change its level, as in the book.';
}
