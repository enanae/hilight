/**
 * The rows of Vocabulary's list (story VT4): one line each, all the same height. A row shows the word in the book's
 * typeface wearing its level's mark, and its short definition at the end, looked up once the row is on screen and cut
 * with an ellipsis when long; in Most frequent, how often it comes up from the reader's place on ("46 times"). A tap on
 * the row opens the word. Every marked word in it answers as in the book (PanelWord).
 *
 * The row's two halves are drawn (R21 design A, graham-2, daniel-2): a › at its end says the rest of the row opens the
 * word, and with a mouse the pointer shows which half it is on: on the word, the level a click will give it; on the
 * rest, the row's wash and a brighter ›.
 */
import { shownForm } from '../../../vocab/shown-forms';
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import type { Level } from '../../../types';
import { writtenWord, type WordGroup } from '../../../vocab/groups';
import { formatCount } from '../../format';
import { DefinitionText } from '../BookPieces';
import { Icon } from '../Icon';
import { LevelMark } from '../LevelMark';
import { useRowGloss } from './meaning';
import { PanelWord } from './PanelWord';

export interface RowProps {
  language: string;
  /** Each row's level: its dictionary form's. */
  levelOf: (group: WordGroup) => Level;
  /** The row the list's keys are on (story W2), shown with a blue edge; the open word's row on a laptop. */
  focused?: string | null;
  /** The row of the word whose page the reader just came back from, which keeps a soft fill (motion round 5). */
  cameBackTo?: string | null;
  /** The row Tab stops at, the list's one Tab stop (roving tabindex); ↑ and ↓ move through the rest. */
  tabStop?: string | null;
  /** A row's button took focus. */
  onFocusRow?: (key: string) => void;
  onOpen: (key: string) => void;
  hasNote: (word: string) => boolean;
  /** How often the row's words come up from the reader's place on, in Most frequent; absent otherwise. */
  timesOf?: (group: WordGroup) => number;
  /** While choosing several words (VT8): the rows chosen. Each row is then a tick box, and a tap ticks it. */
  chosen?: ReadonlySet<string> | null;
}

/** A list (ul) so that a screen reader says how many words it holds. */
export function WordList({ groups, ...rowProps }: RowProps & { groups: readonly WordGroup[] }): JSX.Element {
  return (
    <ul class="vb-list">
      {groups.map((group) => (
        <WordRow key={group.key} group={group} {...rowProps} />
      ))}
    </ul>
  );
}

function WordRow({ group, language, levelOf, focused, cameBackTo, tabStop, onFocusRow, onOpen, hasNote, timesOf, chosen }: RowProps & { group: WordGroup }): JSX.Element {
  const rowElement = useRef<HTMLLIElement>(null);
  const gloss = useRowGloss(language, writtenWord(group), rowElement);
  const others = group.words.map((w) => w.word).filter((w) => w !== group.key);
  const times = timesOf?.(group);
  return (
    // data-word: the panel looks up the dictionary form of the rows on screen; data-key: it scrolls to a row (VocabPanel.tsx).
    <li ref={rowElement} class={'vb-row' + (focused === group.key ? ' kb' : '') + (cameBackTo === group.key ? ' came-back' : '')} data-word={group.words[0]?.word ?? group.key} data-key={group.key}>
      <button
        type="button"
        class={'vb-row-btn' + (chosen ? ' vt-choosing' : '')}
        // One Tab stop for the whole list (R19: Tab walked 2,000 rows before reaching the level filter): the row the
        // keys are on, or the first; ↑ and ↓ move through the rest (story W2). While choosing, each row is a box to tick with Tab and Space.
        tabIndex={chosen || (tabStop === undefined ? focused : tabStop) === group.key ? 0 : -1}
        onClick={() => onOpen(group.key)}
        onFocus={() => onFocusRow?.(group.key)}
        {...(chosen && { role: 'checkbox', 'aria-checked': chosen.has(group.key) })}
      >
        <span class="vb-row-line">
          {chosen && (
            <span class={chosen.has(group.key) ? 'tick-box vt-tick on' : 'tick-box vt-tick'} aria-hidden="true" />
          )}
          {chosen ? (
            // While choosing, a tap or a click only ticks the row: the word does not change level under the pointer.
            <LevelMark level={levelOf(group)} class="vb-row-word" lang={language}>
              {group.asWritten ?? shownForm(language, group.key)}
            </LevelMark>
          ) : (
            <PanelWord word={group.key} level={levelOf(group)} alsoWords={others} lang={language} class="vb-row-word" onMeaning={() => onOpen(group.key)}>
              {group.asWritten ?? shownForm(language, group.key)}
            </PanelWord>
          )}
          <span class="vb-row-rest">
            {hasNote(group.key) && (
              <span class="vb-note-mark" title="Has a note">
                <Icon name="note" size={16} />
                <span class="visually-hidden">Has a note</span>
              </span>
            )}
            {/* A definition, in the reader's own language: its own direction in a right-to-left book's list (R23 youssef-14). */}
            <span class="vb-row-gloss" dir="auto">
              {gloss && <DefinitionText text={gloss} word={group.key} lang={language} />}
            </span>
            {times !== undefined && <span class="vb-row-times" dir="ltr">{formatCount(times)} {times === 1 ? 'time' : 'times'}</span>}
            {!chosen && <Icon name="chevron-right" size={18} class="vb-row-open" />}
          </span>
        </span>
      </button>
    </li>
  );
}
