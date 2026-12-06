/**
 * A word's full entry in the vocabulary panel (story V3): the headword with
 * its meaning and level, the reader's note, every form of the word (those met
 * wearing their level's mark, the others muted), the word's family when it
 * has one, and every sentence of the open book it is in, each with "Read
 * there". Every marked word answers as in the book (PanelWord).
 */
import type { ComponentChildren, JSX } from 'preact';
import { useState } from 'preact/hooks';
import { registryTables } from '../../../phrases/forms';
import type { Book, Level } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { placeInBook, type Occurrence } from '../../../vocab/occurrences';
import { standsFor } from '../../../vocab/stands-for';
import { vocabulary } from '../../../vocab/vocabulary';
import { formatCount } from '../../format';
import { levelSetBy } from '../../level-source';
import { showError } from '../../state';
import { StatusChoice } from '../StatusChoice';
import { Icon } from '../Icon';
import { BookTrack } from './BookTrack';
import { partOfSpeech, shortGloss, useLookup } from './meaning';
import { PanelWord } from './PanelWord';
import { SentenceText } from './SentenceText';
import { useOccurrences } from './use-occurrences';
import { firstMet, placeOf, whenSaid } from '../../../diary/sittings';
import { openDiary, sittings } from '../../diary';
import { percentIn } from './WordPeek';

interface Props {
  group: WordGroup;
  language: string;
  book: Book | null;
  splitting: number;
  position: { sectionIndex: number; scrollFraction: number } | null;
  note: string | null;
  onReadThere: (occurrence: Occurrence) => void;
  /** The word's family (story V5), between the forms and the sentences; nothing when absent. */
  family?: ComponentChildren;
}

export function WordEntry({ group, language, book, splitting, position, note, onReadThere, family }: Props): JSX.Element {
  const level = vocabulary.level(language, group.key);
  const [attempt, setAttempt] = useState(0);
  const result = useLookup(language, group.key, attempt);
  const found = useOccurrences(book, language, splitting, group);
  // The sentence picked on the track, marked in the list; none until one is picked.
  const [current, setCurrent] = useState(-1);
  const occurrences = found?.occurrences ?? [];
  const readTo = found && position ? placeInBook(found.sectionStarts, position.sectionIndex, position.scrollFraction) : null;
  const members = new Set(group.words.map((w) => w.word));
  const matches = (key: string) => members.has(key) || standsFor(key, group.key, language);

  const choose = async (chosen: Level) => {
    levelSetBy('button', null);
    try {
      await vocabulary.set(language, [{ word: group.key, level: chosen }]);
    } catch {
      showError('Could not save that change. Please try again.');
    }
  };

  const meaning = result?.ok ? [shortGloss(result.entry), partOfSpeech(result.entry)].filter(Boolean).join(' · ') : '';
  return (
    <div class="vb-entry">
      <h3 class="vb-entry-word book-lang" lang={language}>
        <PanelWord word={group.key} level={level}>
          {group.key}
        </PanelWord>
      </h3>
      <p class="vb-entry-meaning">
        {result === null ? (
          <span class="vb-quiet">Looking up the definition…</span>
        ) : result.ok ? (
          meaning
        ) : (
          <span class="vb-quiet">{result.reason === 'offline' ? 'You are offline, so the definition cannot be looked up now.' : 'No definition found in the dictionary.'}</span>
        )}
      </p>
      {/* Only when the definition could not be had: a found definition reads alone. A small paper button (rule A5). */}
      {result !== null && !result.ok && (
        <button type="button" class="btn btn-small vb-refetch" title="Look this word up online again" onClick={() => setAttempt((n) => n + 1)}>
          Look up again
        </button>
      )}
      <StatusChoice
        current={level}
        onChoose={(chosen) => void choose(chosen)}
        class="vb-entry-level"
        label={`Level of ${group.key}`}
      />
      {note && (
        <blockquote class="vb-entry-note" dir="auto">
          {note}
        </blockquote>
      )}
      <FirstMet language={language} word={group.key} />
      <FormsSection group={group} language={language} seen={found ? occurrences.map((o) => o.form) : null} />
      {family}
      {book && (
        <section class="vb-entry-section">
          <h4 class="vb-entry-heading">
            Every sentence <span class="vb-entry-count">{found ? countOf(occurrences.length, 'sentence') : ''}</span>
          </h4>
          {found === null ? (
            <p class="vb-quiet">Finding the sentences in this book…</p>
          ) : occurrences.length === 0 ? (
            <p class="vb-quiet">This word is not in the book open now.</p>
          ) : (
            <>
              <BookTrack places={occurrences.map((o) => o.at)} current={current} readTo={readTo} onPick={(i) => focusSentence(i, setCurrent)} />
              <ol class="vb-sentences">
                {occurrences.map((occurrence, i) => (
                  <li key={i} id={`vb-sentence-${i}`} class={'vb-sentence-card' + (i === current ? ' current' : '')}>
                    <p class="vb-sentence-text book-lang" lang={language}>
                      <SentenceText text={occurrence.sentence} language={language} matches={matches} />
                    </p>
                    <p class="vb-sentence-meta">
                      <span lang={language}>{occurrence.form}</span> · {percentIn(occurrence.at)} into the book
                      <button type="button" class="btn-secondary vb-read-there" onClick={() => onReadThere(occurrence)}>
                        Read there
                        <Icon name="chevron-right" class="btn-arrow" />
                      </button>
                    </p>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      )}
    </div>
  );
}

/** How many forms not met the entry shows before "Show all N forms", so that a verb's hundred forms don't push the family out of reach. */
const SHOWN_UNMET = 12;

/**
 * The forms met: those of the sentences found in the open book (the same ones
 * the sentences mark), most frequent first, with the forms the list grouped
 * under the word; without a book, the list's alone.
 */
function metForms(group: WordGroup, language: string, seen: readonly string[] | null): WordGroup['words'] {
  if (!seen) return group.words;
  const times = new Map<string, number>();
  for (const word of seen) times.set(word, (times.get(word) ?? 0) + 1);
  const fromBook = [...times.keys()].sort((a, b) => times.get(b)! - times.get(a)! || a.localeCompare(b));
  const words = [...fromBook, ...group.words.map((w) => w.word).filter((w) => !times.has(w))];
  return words.map((word) => group.words.find((w) => w.word === word) ?? { word, level: vocabulary.level(language, word) });
}

/** Show a sentence of the list: mark it and scroll it into view. */
function focusSentence(index: number, setCurrent: (index: number) => void): void {
  setCurrent(index);
  document.getElementById(`vb-sentence-${index}`)?.scrollIntoView?.({ block: 'nearest' });
}

/**
 * Every form of the word as one plain list (story V3; Ane, 2 December 2026:
 * a plain list where tense labels cannot be fetched reliably): the forms met
 * first, most frequent first, wearing their level's mark, then the other forms
 * the language's table of forms knows, muted.
 */
/** "28 sentences", "1 form": the number before the noun (story CS9). */
function countOf(n: number, noun: string): string {
  return `${formatCount(n)} ${noun}${n === 1 ? '' : 's'}`;
}

function FormsSection({ group, language, seen }: { group: WordGroup; language: string; seen: readonly string[] | null }): JSX.Element {
  const met = metForms(group, language, seen);
  const metWords = new Set(met.map((w) => w.word));
  const [allForms, setAllForms] = useState(false);
  const others = [group.key, ...registryTables.formsOf(language, group.key)].filter((form, i, all) => !metWords.has(form) && all.indexOf(form) === i);
  return (
    <section class="vb-entry-section">
      <h4 class="vb-entry-heading">
        Forms <span class="vb-entry-count">{countOf(met.length, 'form')} met{seen ? ' in this book' : ''}</span>
      </h4>
      <ul class="vb-forms-list book-lang" lang={language}>
        {met.map((form) => (
          <li key={form.word} class="vb-forms-met">
            <PanelWord word={form.word} level={form.level}>
              {form.word}
            </PanelWord>
          </li>
        ))}
        {(allForms ? others : others.slice(0, SHOWN_UNMET)).map((form) => (
          <li key={form} class="vb-forms-unmet">
            {form}
          </li>
        ))}
      </ul>
      {others.length > SHOWN_UNMET && !allForms && (
        <button type="button" class="vb-link vb-all-forms" onClick={() => setAllForms(true)}>
          Show all {formatCount(met.length + others.length)} forms
        </button>
      )}
      {others.length > 0 && <p class="vb-hint">Muted forms are ones you haven't seen yet.</p>}
    </section>
  );
}

/** "First met on Thursday 3 December, in the morning, in chapter II." from the reading diary (story RD6), with the way to that page. */
function FirstMet({ language, word }: { language: string; word: string }): JSX.Element | null {
  const met = firstMet(sittings.value, language, word);
  if (!met) return null;
  const { sitting, otherDays } = met;
  const place = placeOf(sitting);
  return (
    <section class="vb-entry-section vb-first-met">
      <p>
        <b>First seen</b> {whenSaid(sitting.start)}
        {place ? `, in ${place}` : ''}
        {sitting.title ? <>, in <i>{sitting.title}</i></> : null}.
      </p>
      {otherDays > 0 && <p class="vb-quiet">Seen again on {otherDays === 1 ? '1 more day' : `${formatCount(otherDays)} more days`}.</p>}
      <button type="button" class="btn btn-secondary vb-first-met-open" onClick={() => openDiary(sitting.id)}>
        Open that page of the diary
      </button>
    </section>
  );
}
