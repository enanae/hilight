/**
 * The end of a sort (story SP7): the ❦ ornament, then every word sorted with where it ended. A tap on a word opens
 * the same level row under it, to change it. Back to the book, and Sort N more from the same source. "Undo this sort"
 * sits apart and asks for a second press (D8). No praise and no streak (D9).
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { shownWord, skipName, type Outcome, type Sort } from '../../../pile/pile';
import { vocabularyVersion } from '../../state';
import { Icon } from '../Icon';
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
}

export function SortEnd({ sort, now, onChange, more, onMore, onBack, onUndoAll }: Props): JSX.Element {
  void vocabularyVersion.value;
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const count = sort.items.length;
  return (
    <div class="sort-body sort-end">
      <p class="sort-ornament" aria-hidden="true">
        ❦
      </p>
      <h3 class="sort-end-title">{count === 1 ? '1 word sorted' : `${count} words sorted`}</h3>
      {/* The receipt says whose decisions these were (Priya, Ola and Mateus missed it in the live round). */}
      <p class="sort-hint sort-end-hint">Each one by your own choice. Tap a word to change it.</p>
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
