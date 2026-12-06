/**
 * The end of a sort (story SP7): the ❦ ornament, then every word sorted with where it ended. A tap on a word opens
 * the same level row under it, to change it. Back to the book, and Sort N more from the same source. "Undo this sort"
 * sits apart and asks for a second press (D8). No praise and no streak (D9).
 *
 * A round of "Before you read" (stories SF2, SF3) ends with the reader's next page as it looks now, with "Sort 20 more"
 * above "Start reading" in the thumb's reach; when the last answers were mostly Not sure, a box first says the words are
 * getting harder. The words and Undo this sort follow the page (on a computer, the page follows the words). On a
 * computer Enter presses the ink button, Start reading, as it presses Save on the check; Space, which goes on elsewhere in Sort, is Sort 20 more (study F1).
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { HARDER, shownWord, skipName, type Outcome, type Sort } from '../../../pile/pile';
import { vocabularyVersion } from '../../state';
import { Icon } from '../Icon';
import { NextPage } from './NextPage';
import { RoundMarkRest } from './RoundMarkRest';
import type { RoundAtEnd } from '../../sort';
import { Key } from './sort-parts';
import { PanelWord } from '../vocab/PanelWord';
import { LevelBand } from '../word-panel/LevelBand';
import { OutsideRow, outcomeName } from './sort-parts';

interface Props {
  sort: Sort;
  /** Where each word is now: what the sort saved, or what the reader changed since. */
  now(word: string): Outcome;
  onChange(word: string, outcome: Outcome): void;
  /** How many the next sort from the same source would take; 0 when it has none. */
  more: number;
  onMore(): void;
  onBack(): void;
  onUndoAll(): void;
  /** A round of "Before you read" (SF2): its end shows the next page, and Start reading. */
  round?: {
    harder: boolean;
    wide: boolean;
    onStartReading(): void;
    /** A round from a chapter's end (study R3): its Mark the rest card, and Go on to the next chapter when there is one. */
    atEnd?: { where: RoundAtEnd; goOn: string | null; onGoOn(): void } | null;
  };
}

export function SortEnd({ sort, now, onChange, more, onMore, onBack, onUndoAll, round }: Props): JSX.Element {
  void vocabularyVersion.value;
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [restAsking, setRestAsking] = useState(false);
  const [restMarked, setRestMarked] = useState(false);
  const count = sort.items.length;
  const rows = (
    <ul class="sort-end-rows">
      {sort.items.map((item) => {
        const word = item.word;
        const outcome = now(word);
        return (
          <li key={word}>
            <button type="button" class="sort-end-row" aria-expanded={open === word} onClick={() => setOpen(open === word ? null : word)}>
              <EndWord word={word} text={shownWord(item)} outcome={outcome} lang={sort.language} />
              <span class="sort-end-level">{outcomeName(outcome, skipName(sort, word))}</span>
            </button>
            {open === word && (
              <div class="sort-end-change">
                <LevelBand
                  current={typeof outcome === 'object' ? outcome.level : null}
                  label={`Level of ${word}`}
                  keys={false}
                  onChoose={(level) => {
                    onChange(word, { level });
                    setOpen(null);
                  }}
                />
                <OutsideRow
                  current={typeof outcome === 'string' ? outcome : null}
                  onChoose={(o) => {
                    onChange(word, o);
                    setOpen(null);
                  }}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
  const undoAll = (
    <div class="sort-undo-all">
      <button
        type="button"
        class="btn-secondary btn-small"
        onClick={() => {
          if (asking) onUndoAll();
          setAsking(!asking);
        }}
      >
        {asking ? `Press again to undo all ${count}` : 'Undo this sort'}
      </button>
    </div>
  );
  const title = <h3 class="sort-end-title">{count === 1 ? '1 word sorted' : `${count} words sorted`}</h3>;
  const ornament = (
    <p class="sort-ornament" aria-hidden="true">
      ❦
    </p>
  );

  if (round) {
    const page = <NextPage lang={sort.language} />;
    const atEnd = round.atEnd ?? null;
    // Before the list of words, so that a computer does not put it under twenty rows (Mateus, study R3).
    const rest = atEnd && <RoundMarkRest atEnd={atEnd.where} onAsking={setRestAsking} onMarked={() => setRestMarked(true)} />;
    const goOn = atEnd?.goOn ?? null;
    return (
      <>
        <div class="sort-body sort-end sort-round-end">
          {ornament}
          {title}
          {round.harder && (
            <div class="sort-box sort-harder" role="status">
              <p class="sort-harder-title">These are getting harder</p>
              <p>
                You were not sure of {HARDER.unsure} of the last {HARDER.of} words. The rest are best learned in the book, where the story helps.
              </p>
            </div>
          )}
          {round.wide ? (
            <>
              {rest}
              {rows}
              {page}
            </>
          ) : (
            <>
              {page}
              {rest}
              {rows}
            </>
          )}
          {undoAll}
        </div>
        <div class="sort-band sort-round-band">
          {more > 0 && !restMarked && (
            <button type="button" class="btn-secondary sort-wide sort-more" data-key="Space" aria-keyshortcuts="Space" onClick={onMore}>
              Sort {more} more
              <Key>Space</Key>
            </button>
          )}
          <button
            type="button"
            class={`${restAsking ? 'btn-secondary' : 'btn-primary'} sort-wide sort-start-reading`}
            data-key="Enter"
            aria-keyshortcuts="Enter"
            onClick={goOn && atEnd ? atEnd.onGoOn : round.onStartReading}
          >
            {goOn ?? 'Start reading'}
            <Key>Enter</Key>
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </div>
      </>
    );
  }

  return (
    <div class="sort-body sort-end">
      {ornament}
      {title}
      {/* The receipt says whose decisions these were (Priya, Ola and Mateus missed it in the live round). */}
      <p class="sort-hint sort-end-hint">Each one by your own choice. Tap a word to change it.</p>
      {rows}
      <div class="sort-end-actions">
        <button type="button" class="btn-secondary sort-wide" onClick={onBack}>
          Back to the book
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
        {more > 0 && (
          <button type="button" class="btn-secondary sort-wide" onClick={onMore}>
            Sort {more} more
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        )}
      </div>
      {undoAll}
    </div>
  );
}

/** The word as it is now: wearing its level and answering as on the page, a name, or muted for Not for me. */
function EndWord({ word, text, outcome, lang }: { word: string; text: string; outcome: Outcome; lang: string }): JSX.Element {
  if (outcome === 'skip') return <span class="sort-end-word sort-outside-word book-lang">{text}</span>;
  if (outcome === 'name') return <span class="sort-end-word sort-name-word book-lang">{text}</span>;
  return (
    <PanelWord word={word} level={outcome.level} lang={lang} class="sort-end-word book-lang">
      {text}
    </PanelWord>
  );
}
