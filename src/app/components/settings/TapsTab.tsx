/**
 * Try on your book → Taps (story S4): the gesture map, two rows (a finger, a
 * mouse) by two columns (a tap or click, a hold or right-click). Each square
 * shows what that gesture gives a word: its meaning or its level. The two
 * squares of a row are always opposites, so tapping either swaps its row. The
 * square of the gesture just made on the book card lights up for a moment.
 * Under the map, the two settings that change what the book card shows.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { colourValues } from '../../../levels/marks';
import { gestureScheme, tapGivesMeaning } from '../../gesture-scheme';
import { clickChangesLevel } from '../../level-ring';
import { levels, showLastSeen, toolbarBottom } from '../../state';
import type { GestureUsed } from './BookCard';
import { BookSwitch } from './parts';

/** How long the square of the gesture just made stays lit. */
export const LIT_MS = 700;

type Gives = 'meaning' | 'level';

const ROW_NAMES = { finger: 'Finger', mouse: 'Mouse' } as const;
const COLUMN_NAMES = { tap: 'Tap · click', hold: 'Hold · right-click' } as const;
const GESTURE_NAMES = { finger: { tap: 'Tap', hold: 'Hold' }, mouse: { tap: 'Click', hold: 'Right-click' } } as const;

/** What the square at a row and column gives a word now. */
function givesOf(row: GestureUsed['row'], column: GestureUsed['column']): Gives {
  const tapMeaning = row === 'finger' ? tapGivesMeaning(gestureScheme.value) : !clickChangesLevel.value;
  return (column === 'tap') === tapMeaning ? 'meaning' : 'level';
}

/** Swap what a row's two gestures give. */
function swapRow(row: GestureUsed['row']): void {
  if (row === 'finger') gestureScheme.value = tapGivesMeaning(gestureScheme.value) ? 'ring' : 'hold-menu';
  else clickChangesLevel.value = !clickChangesLevel.value;
}

export function TapsTab({ lit }: { lit: GestureUsed | null }): JSX.Element {
  return (
    <div class="try-tab">
      <div class="gesture-map" role="group" aria-label="What each gesture does to a word">
        <span />
        {(['tap', 'hold'] as const).map((column) => (
          <span key={column} class="gesture-column" aria-hidden="true">
            {COLUMN_NAMES[column]}
          </span>
        ))}
        {(['finger', 'mouse'] as const).map((row) => (
          <Row key={row} row={row} lit={lit?.row === row ? lit.column : null} />
        ))}
      </div>
      <p class="try-hint">Tap a square to swap its row. Then tap, hold or click a word above: the square you used lights up.</p>
      <BookSwitch label="Show where I last looked it up" hint="Under the meaning, from any book" checked={showLastSeen.value} onChange={(on) => (showLastSeen.value = on)} />
      <BookSwitch label="Toolbar at the bottom" hint="Within reach of your thumb" checked={toolbarBottom.value} onChange={(on) => (toolbarBottom.value = on)} />
    </div>
  );
}

function Row({ row, lit }: { row: GestureUsed['row']; lit: GestureUsed['column'] | null }): JSX.Element {
  return (
    <>
      <span class="gesture-row">
        <RowIcon row={row} />
        {ROW_NAMES[row]}
      </span>
      {(['tap', 'hold'] as const).map((column) => {
        const gives = givesOf(row, column);
        return (
          <button
            key={column}
            type="button"
            class={'gesture-square' + (lit === column ? ' gesture-square-lit' : '')}
            aria-label={`${ROW_NAMES[row]}, ${GESTURE_NAMES[row][column]}: ${gives === 'meaning' ? 'Meaning' : 'Level'}. Swap the ${ROW_NAMES[row].toLowerCase()} row`}
            onClick={() => swapRow(row)}
          >
            {gives === 'meaning' ? <MeaningPicture /> : <LevelPicture />}
            <span class="gesture-gives">{gives === 'meaning' ? 'Meaning' : 'Level'}</span>
          </button>
        );
      })}
    </>
  );
}

/** A small meaning bubble. */
function MeaningPicture(): JSX.Element {
  return (
    <span class="gesture-picture gesture-meaning" aria-hidden="true">
      meaning
    </span>
  );
}

/** A small strip of the reader's levels, in their colours. */
function LevelPicture(): JSX.Element {
  return (
    <span class="gesture-picture gesture-strip" aria-hidden="true">
      {levels.value.map((level) => (
        <span key={level.id} class="gesture-strip-cell" style={{ background: colourValues(level.color).text }} />
      ))}
    </span>
  );
}

function RowIcon({ row }: { row: GestureUsed['row'] }): JSX.Element {
  return row === 'finger' ? (
    <svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true">
      <rect x="1" y="1" width="12" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5" />
    </svg>
  ) : (
    <svg width="20" height="16" viewBox="0 0 20 16" aria-hidden="true">
      <rect x="3" y="2" width="14" height="9" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
      <path d="M1 14h18" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    </svg>
  );
}

/** The square of the last gesture on the book card, for LIT_MS; null when none is lit. */
export function useLitSquare(): [GestureUsed | null, (used: GestureUsed) => void] {
  const [lit, setLit] = useState<{ used: GestureUsed; at: number } | null>(null);
  useEffect(() => {
    if (!lit) return;
    const timer = setTimeout(() => setLit(null), LIT_MS);
    return () => clearTimeout(timer);
  }, [lit]);
  return [lit?.used ?? null, (used) => setLit({ used, at: Date.now() })];
}
