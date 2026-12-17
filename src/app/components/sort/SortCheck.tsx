/**
 * Check before they count (story SP5): every word of the pass with a short piece of its sentence and its answer in a
 * pick-one row, which can still be changed. Nothing is saved before this screen. The line above the button says how
 * many go where; "Save, then sort 2" saves and goes on to the Not sure cards, "Save" to the end when there are none.
 * The short check (story SF3, for rounds of "Before you read"): the Know it words are one row, "16 Know it", which opens
 * to them when tapped; the other answers are listed as ever.
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { ANSWERS, outcomeAt, shownWord, skipName, tally, type Answer, type Outcome, type Sort } from '../../../pile/pile';
import type { Level } from '../../../types';
import { PanelWord } from '../vocab/PanelWord';
import { levels } from '../../state';
import { levelWord } from '../LevelMark';
import { Icon } from '../Icon';
import { PickOne } from '../PickOne';
import { Key, Snippet, TopLine, checkAnswerName } from './sort-parts';

interface Props {
  sort: Sort;
  /** On a computer, where the list beside it is the check (SP12): only the heading, the line and Save. */
  compact?: boolean;
  /** The short check (SF3): the Know it words folded into one row. */
  short?: boolean;
  onChange(index: number, answer: Answer): void;
  /** A level chosen on a word's level strip, as on the page (design rule 1). */
  onLevel(index: number, level: Level): void;
  onSave(): void;
  onUndo(): void;
}

export function SortCheck({ sort, compact = false, short = false, onChange, onLevel, onSave, onUndo }: Props): JSX.Element {
  const count = tally(sort);
  // The rows folded are those answered Know it when the check opened: a row changed here stays where it is.
  const [folded] = useState(() => new Set(short ? sort.items.flatMap((_, i) => (sort.answers[i] === 'know' ? [i] : [])) : []));
  const [unfolded, setUnfolded] = useState(false);
  if (compact) {
    return (
      <div class="sort-body sort-check sort-check-compact">
        <TopLine label="" count={sort.items.length} done={sort.items.length} last={null} onUndo={onUndo} />
        <h3 class="sort-heading">Review before saving</h3>
        {/* The list's words are buttons: the keyboard's way is said too, for a reader who cannot click (R23 daniel-9). */}
        <p class="sort-hint">Click a word, or press Enter on it, to switch it between Know it and Not sure.</p>
        <p class="sort-summary" role="status">
          {summaryLine(count, cutCount(sort), chosenLevels(sort))}
        </p>
        <button type="button" class="btn-primary sort-wide" data-key="Enter" aria-keyshortcuts="Enter" onClick={onSave}>
          {count.unsure > 0 ? `Save, then sort ${count.unsure}` : 'Save'}
          <Key>Enter</Key>
        </button>
      </div>
    );
  }
  return (
    <>
      <div class="sort-body sort-check">
        <TopLine label="Review before saving" count={sort.items.length} done={sort.items.length} last={null} onUndo={onUndo} />
        {folded.size > 0 && (
          <button type="button" class="sort-check-fold" aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)}>
            <span>
              {folded.size} {checkAnswerName('know')}
            </span>
            <Icon name="chevron-down" class="sort-fold-arrow" />
          </button>
        )}
        {sort.items.map((item, i) => {
          if (folded.has(i) && !unfolded) return null;
          const given = sort.answers[i] ?? 'unsure';
          return (
            <div key={item.word} class="sort-check-row">
              <div class="sort-check-word">
                <AnswerMark word={item.word} outcome={outcomeAt(sort, i)} lang={sort.language} onLevel={(level) => onLevel(i, level)}>
                  {shownWord(item)}
                </AnswerMark>
                <Snippet item={item} lang={sort.language} />
              </div>
              {/* "A name" is no longer offered: a word once sorted so shows as pressed Ignored (one Ignore, Ane 6 Dec). */}
              <PickOne
                label={`Answer for ${item.word}`}
                class="sort-check-answers"
                value={given === 'name' ? 'skip' : given}
                onChange={(a) => onChange(i, a)}
                options={ANSWERS.filter((a) => a !== 'name').map((a) => ({ value: a, label: a === 'skip' ? skipName(sort, item.word) : checkAnswerName(a) }))}
              />
            </div>
          );
        })}
      </div>
      <div class="sort-band">
        <p class="sort-summary" role="status">
          {summaryLine(count, cutCount(sort), chosenLevels(sort))}
        </p>
        <button type="button" class="btn-primary sort-wide" data-key="Enter" aria-keyshortcuts="Enter" onClick={onSave}>
          {count.unsure > 0 ? `Save, then sort ${count.unsure}` : 'Save'}
          <Key>Enter</Key>
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </div>
    </>
  );
}

/**
 * The word as it will be: wearing the level its answer gives, or dotted when ignored. Held, or clicked with a mouse, it
 * takes a level as on the page (design rule 1), which becomes its answer; nothing is saved before Save.
 */
export function AnswerMark({ word, outcome, lang, class: className = 'sort-check-head', onLevel, inRow = false, children }: { word: string; outcome: Outcome; lang: string; class?: string; onLevel(level: Level): void; inRow?: boolean; children: string }): JSX.Element {
  if (outcome === 'skip' || outcome === 'name') return <span class={`${className} sort-ignored-word book-lang`}>{children}</span>;
  return (
    // In a row that is itself a button (the list on a computer), a click on the word is the row's (C-076).
    <PanelWord word={word} level={outcome.level} class={`${className} book-lang`} lang={lang} onLevel={onLevel} clickIsTheRows={inRow}>
      {children}
    </PanelWord>
  );
}

/** The levels chosen on words' strips that are neither Known nor Unknown, one per word. */
function chosenLevels(sort: Sort): Level[] {
  return sort.items.flatMap((_, i) => {
    const outcome = outcomeAt(sort, i);
    return sort.answers[i] === 'know' && typeof outcome === 'object' && sort.levels?.[sort.items[i]!.word] !== undefined ? [outcome.level] : [];
  });
}

/** How many of the pass's Not for me answers were Not a word. */
function cutCount(sort: Sort): number {
  return sort.items.filter((item, i) => sort.answers[i] === 'skip' && skipName(sort, item.word) === 'Not a word').length;
}

/**
 * "2 known, 1 learning, 1 ignored. 2 words are left to sort next." A word once sorted as "A name" counts as ignored; a word given
 * another level on its strip counts under that level.
 */
export function summaryLine(count: Record<Answer, number>, cut = 0, chosen: readonly Level[] = []): string {
  const skipped = count.skip + count.name - cut;
  const known = count.know - chosen.length;
  const others = [...new Set(chosen)].map((level) => `${chosen.filter((l) => l === level).length} ${levelWord(levels.value, level)}`);
  const parts = [
    known > 0 && `${known} ${levelWord(levels.value, 2)}`,
    ...others,
    skipped > 0 && `${skipped} ignored`,
    cut > 0 && `${cut} ${cut === 1 ? 'not a word' : 'not words'}`,
  ].filter(Boolean);
  const saved = parts.length > 0 ? parts.join(', ') : 'No words to save yet';
  const left = count.unsure === 1 ? '1 word is' : `${count.unsure} words are`;
  return count.unsure > 0 ? `${saved}. ${left} left to sort next.` : `${saved}.`;
}
