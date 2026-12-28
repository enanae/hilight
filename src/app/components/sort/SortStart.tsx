/**
 * Sort's start screen (story SP3): which words, as a pick-one column of the sources that have words; how many, 6,
 * 12 or 20; and the button that names the number it will take. A sort closed half done comes first, with Carry on;
 * then Carry on is the one filled button and the new sort's button is plain. The frame's title already says "Sort
 * words", so the screen has a heading of its own only under a Carry on box.
 * No count of the words waiting is shown anywhere (D6): only "Only 4 words fit this choice" when fewer fit.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { SESSION_SIZES } from '../../../practice/settings';
import { roundSize, roundTake, SOURCES, tappedDetail, wordsLeft, type Candidate, type Sort, type SourceId } from '../../../pile/pile';
import { readAhead, sortOnlyNote, sortSitting, sortSize } from '../../sort';
import { reader } from '../../book-reader';
import { firstLevelName } from '../../level-order';
import { Icon } from '../Icon';
import { EmptyPage } from '../EmptyPage';
import { PickOne } from '../PickOne';
import { Key } from './sort-parts';
import { openBookWords } from '../../book-words';
import { isNameKey } from '../../corrections';
import { language } from '../../state';
import { notForMe } from '../../../vocab/not-for-me';
import { vocabulary } from '../../../vocab/vocabulary';

interface Props {
  sources: { id: SourceId; words: Candidate[] }[];
  chosen: SourceId | null;
  onChoose(source: SourceId): void;
  draft: Sort | null;
  onCarryOn(): void;
  /** Start a round; the promise ends once it has started or failed to. */
  onBegin(words: Candidate[]): Promise<void> | undefined;
  onBack(): void;
}

export function SortStart({ sources, chosen, onChoose, draft, onCarryOn, onBegin, onBack }: Props): JSX.Element {
  const sitting = sortSitting.value;
  const source = sources.find((s) => s.id === chosen) ?? sources[0];
  // A round of "Before you read" is 20 words whatever the choice, which it leaves as it is (SF2).
  const size = roundSize(source?.id ?? 'came-back', sortSize.value);
  const take = source ? roundTake(source, sortSize.value) : 0;
  // The round offered is read while the reader looks at this screen, so that the press shows its first card at once.
  useEffect(() => {
    const book = reader.book.peek();
    if (!book || !source || source.id === 'tapped') return;
    const timer = setTimeout(() => readAhead(book, language.peek(), source.words.slice(0, size)), 0);
    return () => clearTimeout(timer);
  }, [source?.id, source?.words, size]);
  // Pressed, the button keeps its pressed look until the first card shows (a long book takes a moment).
  const [starting, setStarting] = useState(false);
  return (
    <>
      <div class="sort-body sort-start">
        {draft && (
          <div class="sort-box">
            <p>{carryLine(draft)}</p>
            <button type="button" class="btn-primary sort-wide" data-key="Enter" aria-keyshortcuts="Enter" onClick={onCarryOn}>
              Carry on
              <Key>Enter</Key>
              <Icon name="chevron-right" class="btn-arrow" />
            </button>
          </div>
        )}
        {draft && source && <h3 class="sort-heading">Or start a new sort</h3>}
        {sitting && source && <p class="sort-note">This sort has only the words from your reading session on {sitting}.</p>}
        {!sitting && sortOnlyNote.value && source && <p class="sort-note">{sortOnlyNote.value}</p>}
        {!source ? (
          <EmptyPage
            drawing="sort"
            line={everyWordHasALevel() ? 'Every word in this book has a level, so there is nothing to sort.' : 'There are no words to sort yet. As you read, HiLight adds words you see often or look up in more than one reading session.'}
            button={{ label: 'Continue reading', onClick: onBack }}
          />
        ) : (
          <>
            <p class="sort-label" id="sort-which">
              Which words
            </p>
            <PickOne
              labelledBy="sort-which"
              column
              class="sort-sources"
              value={source.id}
              onChange={onChoose}
              options={sources.map(({ id }) => ({
                value: id,
                label: id === 'tapped' ? `Marked ${firstLevelName()}` : (SOURCES.find((s) => s.id === id)?.name ?? id),
                labelClass: 'sort-source-name',
              }))}
            />
            {/* What the chosen choice takes, in one line under the column, as the level row names its chosen level: one
              grey line instead of one under every choice (design guidelines 9, 14 and 15). The choices keep their
              height, so none moves under the finger when another is picked. */}
            <p class="sort-source-detail" aria-live="polite">
              {source.id === 'tapped' ? tappedDetail(firstLevelName()) : SOURCES.find((s) => s.id === source.id)?.detail}
            </p>
            {/* "Most common in this book" takes 20 whatever the choice (SF2): How many is then hidden. The Sort button
              is in the bottom band, so it stays under the finger from one choice to the other (R19, GR2). */}
            <div class="sort-how-many" hidden={source.id === 'before'} inert={source.id === 'before'}>
              <p class="sort-label" id="sort-how-many">
                How many
              </p>
              <PickOne
                labelledBy="sort-how-many"
                class="sort-sizes"
                value={SESSION_SIZES.find((n) => n === size) ?? null}
                onChange={(n) => (sortSize.value = n)}
                options={SESSION_SIZES.map((n) => ({ value: n, label: n }))}
              />
            </div>
            {take < size ? (
              <p class="sort-hint">{take === 1 ? 'Only 1 word fits this choice.' : `Only ${take} words fit this choice.`}</p>
            ) : (
              <div class="sort-hint-room" />
            )}
          </>
        )}
      </div>
      {source && (
        <div class="sort-band">
          <button
            type="button"
            class={`${draft ? 'btn-secondary' : 'btn-primary'} sort-wide sort-begin`}
            data-key={draft ? undefined : 'Enter'}
            aria-keyshortcuts={draft ? undefined : 'Enter'}
            aria-busy={starting ? 'true' : undefined}
            onClick={() => {
              if (starting) return;
              setStarting(true);
              void Promise.resolve(onBegin(source.words.slice(0, take))).finally(() => setStarting(false));
            }}
          >
            {take === 1 ? 'Sort 1 word' : `Sort ${take} words`}
            {!draft && <Key>Enter</Key>}
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </div>
      )}
    </>
  );
}

function carryLine(draft: Sort): string {
  const left = wordsLeft(draft);
  return left === 1 ? 'You stopped with 1 word left.' : `You stopped with ${left} words left.`;
}

/** Whether every word of the open book has a level (a name, or a word put outside the levels, needs none): nothing is left to sort. */
function everyWordHasALevel(): boolean {
  const words = openBookWords();
  if (!words || words.size === 0) return false;
  const lang = language.value;
  const outside = notForMe(lang);
  return [...words.keys()].every((word) => vocabulary.level(lang, word) !== 0 || isNameKey(lang, word) || outside.has(word));
}
