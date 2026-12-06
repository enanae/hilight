/**
 * Check before they count (story SP5): every word of the pass with a short piece of its sentence and its answer in a
 * pick-one row, which can still be changed. Nothing is saved before this screen. The line above the button says how
 * many go where; "Save, then sort 2" saves and goes on to the Not sure cards, "Save" to the end when there are none.
 * The short check (story SF3, for rounds of "Before you read"): the Know it words are one row, "16 Know it", which opens
 * to them when tapped; the other answers are listed as ever.
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { ANSWERS, outcomeOf, shownWord, skipName, tally, type Answer, type Sort } from '../../../pile/pile';
import { levels } from '../../state';
import { LevelMark, levelWord } from '../LevelMark';
import { Icon } from '../Icon';
import { Key, Snippet, TopLine } from './sort-parts';

const ANSWER_NAMES: Record<Answer, string> = {
  know: 'Know it',
  unsure: 'Not sure',
  name: 'Ignored',
  skip: 'Ignored',
};

interface Props {
  sort: Sort;
  /** On a computer, where the list beside it is the check (SP12): only the heading, the line and Save. */
  compact?: boolean;
  /** The short check (SF3): the Know it words folded into one row. */
  short?: boolean;
  onChange(index: number, answer: Answer): void;
  onSave(): void;
  onUndo(): void;
}

export function SortCheck({ sort, compact = false, short = false, onChange, onSave, onUndo }: Props): JSX.Element {
  const count = tally(sort);
  // The rows folded are those answered Know it when the check opened: a row changed here stays where it is.
  const [folded] = useState(() => new Set(short ? sort.items.flatMap((_, i) => (sort.answers[i] === 'know' ? [i] : [])) : []));
  const [unfolded, setUnfolded] = useState(false);
  if (compact) {
    return (
      <div class="sort-body sort-check sort-check-compact">
        <TopLine label="" count={sort.items.length} done={sort.items.length} last={null} onUndo={onUndo} />
        <h3 class="sort-heading">Review before saving</h3>
        <p class="sort-hint">Click a word in the list to switch Know it and Not sure.</p>
        <p class="sort-summary" role="status">
          {summaryLine(count, cutCount(sort))}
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
              {folded.size} {ANSWER_NAMES.know}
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
                <AnswerMark answer={given} lang={sort.language}>
                  {shownWord(item)}
                </AnswerMark>
                <Snippet item={item} lang={sort.language} />
              </div>
              <div class="joined-row sort-check-answers" role="group" aria-label={`Answer for ${item.word}`}>
                {/* "A name" is no longer offered: a word once sorted so shows as pressed Ignored (one Ignore, Ane 6 Dec). */}
                {ANSWERS.filter((a) => a !== 'name').map((a) => (
                  <button type="button" key={a} aria-pressed={given === a || (a === 'skip' && given === 'name')} onClick={() => onChange(i, a)}>
                    <span class="cell-label">{a === 'skip' ? skipName(sort, item.word) : ANSWER_NAMES[a]}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div class="sort-band">
        <p class="sort-summary" role="status">
          {summaryLine(count, cutCount(sort))}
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

/** The word as it will be: wearing the level its answer gives, or dotted when ignored. */
function AnswerMark({ answer, lang, children }: { answer: Answer; lang: string; children: string }): JSX.Element {
  const outcome = outcomeOf(answer);
  if (outcome === 'skip' || outcome === 'name') return <span class="sort-check-head sort-ignored-word">{children}</span>;
  return (
    <LevelMark level={outcome.level} class="sort-check-head book-lang" lang={lang}>
      {children}
    </LevelMark>
  );
}

/** How many of the pass's Not for me answers were Not a word. */
function cutCount(sort: Sort): number {
  return sort.items.filter((item, i) => sort.answers[i] === 'skip' && skipName(sort, item.word) === 'Not a word').length;
}

/** "2 known, 1 ignored. 2 to sort next." A word once sorted as "A name" counts as ignored. */
export function summaryLine(count: Record<Answer, number>, cut = 0): string {
  const skipped = count.skip + count.name - cut;
  const parts = [
    count.know > 0 && `${count.know} ${levelWord(levels.value, 2)}`,
    skipped > 0 && `${skipped} ignored`,
    cut > 0 && `${cut} not a word`,
  ].filter(Boolean);
  const saved = parts.length > 0 ? parts.join(', ') : 'Nothing saved yet';
  return count.unsure > 0 ? `${saved}. ${count.unsure} to sort next.` : `${saved}.`;
}
