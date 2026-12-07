/**
 * Sort's start screen (story SP3): which words, as a pick-one column of the sources that have words; how many, 6,
 * 12 or 20; and the button that names the number it will take. A sort closed half done comes first, with Carry on;
 * then Carry on is the one filled button and the new sort's button is plain. The frame's title already says "Sort
 * words", so the screen has a heading of its own only under a Carry on box.
 * No count of the words waiting is shown anywhere (D6): only "Only 4 words fit this choice" when fewer fit.
 */
import type { JSX } from 'preact';
import { SESSION_SIZES } from '../../../practice/settings';
import { roundSize, SOURCES, tappedDetail, wordsLeft, type Candidate, type Sort, type SourceId } from '../../../pile/pile';
import { sortOnlyNote, sortSitting, sortSize } from '../../sort';
import { firstLevelName } from '../../level-order';
import { Icon } from '../Icon';
import { Key } from './sort-parts';

interface Props {
  sources: { id: SourceId; words: Candidate[] }[];
  chosen: SourceId | null;
  onChoose(source: SourceId): void;
  draft: Sort | null;
  onCarryOn(): void;
  onBegin(words: Candidate[]): void;
  onBack(): void;
}

export function SortStart({ sources, chosen, onChoose, draft, onCarryOn, onBegin, onBack }: Props): JSX.Element {
  const sitting = sortSitting.value;
  const source = sources.find((s) => s.id === chosen) ?? sources[0];
  // A round of "Before you read" is 20 words whatever the choice, which it leaves as it is (SF2).
  const size = roundSize(source?.id ?? 'came-back', sortSize.value);
  const take = source ? Math.min(size, source.words.length) : 0;
  return (
    <div class="sort-start">
      {draft && (
        <div class="sort-box">
          <p>{carryLine(draft)}</p>
          <button type="button" class="btn-primary sort-wide" onClick={onCarryOn}>
            Carry on
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </div>
      )}
      {draft && source && <h3 class="sort-heading">Or start a new sort</h3>}
      {sitting && source && <p class="sort-note">Only the words of your reading session on {sitting}.</p>}
      {!sitting && sortOnlyNote.value && source && <p class="sort-note">{sortOnlyNote.value}</p>}
      {!source ? (
        <>
          <p class="sort-note">Nothing to sort here yet. Words you pass without marking come here once you have seen them a few times.</p>
          <button type="button" class="btn-secondary sort-wide" onClick={onBack}>
            Back to the book
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </>
      ) : (
        <>
          <p class="sort-label" id="sort-which">
            Which words
          </p>
          <div class="joined-row joined-column sort-sources" role="group" aria-labelledby="sort-which">
            {sources.map(({ id }) => {
              const about = SOURCES.find((s) => s.id === id)!;
              const detail = id === 'tapped' ? tappedDetail(firstLevelName()) : about.detail;
              return (
                <button type="button" key={id} aria-pressed={id === source.id} onClick={() => onChoose(id)}>
                  <span class="sort-source-name cell-label">{about.name}</span>
                  <span class="sort-source-detail">{detail}</span>
                </button>
              );
            })}
          </div>
          {/* "Most common in this book" takes 20 whatever the choice (SF2): How many is then hidden but keeps its
              room, so the Sort button below stays under the finger from one choice to the other (R19). */}
          <div class="sort-how-many" hidden={source.id === 'before'} inert={source.id === 'before'}>
            <p class="sort-label" id="sort-how-many">
              How many
            </p>
            <div class="joined-row sort-sizes" role="group" aria-labelledby="sort-how-many">
              {SESSION_SIZES.map((n) => (
                <button type="button" key={n} aria-pressed={size === n} onClick={() => (sortSize.value = n)}>
                  <span class="cell-label">{n}</span>
                </button>
              ))}
            </div>
          </div>
          {take < size ? (
            <p class="sort-hint">{take === 1 ? 'Only 1 word fits this choice.' : `Only ${take} words fit this choice.`}</p>
          ) : (
            <div class="sort-hint-room" />
          )}
          <button
            type="button"
            class={`${draft ? 'btn-secondary' : 'btn-primary'} sort-wide sort-begin`}
            data-key="Enter"
            aria-keyshortcuts="Enter"
            onClick={() => onBegin(source.words.slice(0, size))}
          >
            {take === 1 ? 'Sort 1 word' : `Sort ${take} words`}
            <Key>Enter</Key>
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </>
      )}
    </div>
  );
}

function carryLine(draft: Sort): string {
  if (draft.step === 'check') return 'You stopped at the check, before anything was saved.';
  const left = wordsLeft(draft);
  return left === 1 ? 'You stopped with 1 word left.' : `You stopped with ${left} words left.`;
}
