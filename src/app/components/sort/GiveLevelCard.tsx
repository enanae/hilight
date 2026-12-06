/**
 * Give levels (stories QM5, QM6, study 3A): one word a tap marked at a time. "1 of 5", the sentence it was tapped in
 * with the word wearing its level, the word and its short definition; at the bottom, in the thumb's reach, every
 * level in rows of three with Not now in the last cell, and Close under them. A level is saved and the next word comes
 * at once; Not now leaves the word as it is, still waiting. The cells keep their place from word to word.
 * Keys: 1 2 3… the levels, N Not now (Esc closes, as everywhere in Sort).
 */
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import type { Level } from '../../../types';
import { shownWord, unsure, type Sort } from '../../../pile/pile';
import { shownLevels } from '../../level-order';
import { LevelMark } from '../LevelMark';
import { shortGloss, useLookup } from '../vocab/meaning';
import { useSteadyHeight } from './use-steady-height';
import { CardSentence, Key } from './sort-parts';

interface Props {
  sort: Sort;
  onLevel(level: Level): void;
  onNotNow(): void;
  onClose(): void;
}

export function GiveLevelCard({ sort, onLevel, onNotNow, onClose }: Props): JSX.Element {
  const cards = unsure(sort);
  const item = cards[sort.card]!;
  const body = useRef<HTMLDivElement>(null);
  useSteadyHeight(body, 'give', sort.card);
  return (
    <>
      <div ref={body} class="sort-body give-card">
        <p class="give-count">
          {sort.card + 1} of {cards.length}
        </p>
        <CardSentence item={item} lang={sort.language} />
        <p class="give-word">
          <b class="book-lang" lang={sort.language}>
            {shownWord(item)}
          </b>
          <Gloss key={item.word} word={item.word} lang={sort.language} />
        </p>
      </div>
      <div class="give-band">
        <div class="joined-row give-levels" role="group" aria-label={`Level of ${item.word}`}>
          {shownLevels.value.map((level, i) => (
            <button key={level.id} type="button" aria-keyshortcuts={String(i + 1)} onClick={() => onLevel(level.id)}>
              <LevelMark level={level.id}>{level.name}</LevelMark>
              <Key>{String(i + 1)}</Key>
            </button>
          ))}
          <button type="button" data-key="n" aria-keyshortcuts="N" onClick={onNotNow}>
            Not now
            <Key>N</Key>
          </button>
        </div>
        <button type="button" class="give-close" onClick={onClose}>
          Close
        </button>
      </div>
    </>
  );
}

/** The word's short definition, once the dictionary answers. */
function Gloss({ word, lang }: { word: string; lang: string }): JSX.Element {
  const result = useLookup(lang, word, 0);
  const text = result === null ? '' : result.ok ? shortGloss(result.entry) : 'No definition found';
  return <span class="give-gloss">{text}</span>;
}

/**
 * After the last word, in the place of the level just pressed: "All 5 have a level." (or how many did, when some were
 * left for later), and the way back to the chapter end (QM5).
 */
export function GiveLevelsDone({ given, total, onBack }: { given: number; total: number; onBack(): void }): JSX.Element {
  return (
    <>
      <div class="sort-body give-card" />
      <div class="give-band give-done">
        <p class="give-done-line">{given === total ? `All ${total} have a level.` : `${given} of ${total} have a level.`}</p>
        <button type="button" class="btn-primary sort-wide give-done-back" data-key="Enter" aria-keyshortcuts="Enter" onClick={onBack}>
          Back to the chapter end
        </button>
        {/* Close's room, kept empty: the button stands where the last row of levels was, under the finger. */}
        <span class="give-close give-close-room" aria-hidden="true" />
      </div>
    </>
  );
}
