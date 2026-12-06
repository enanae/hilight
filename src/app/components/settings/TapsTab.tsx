/**
 * Try on your book → Taps (stories S4, QM2): for a finger, "A tap on a word" with the same two joined buttons and
 * hints as the box above the first page (QM1); for a mouse, the gesture map's row, two squares (a click, a
 * right-click), each showing what that gesture gives a word: its definition or its level. The two squares are always
 * opposites, so clicking either swaps them. The square of the gesture just made on the book card lights up for a
 * moment. Under them, the setting that changes what the book card shows.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { colourValues } from '../../../levels/marks';
import { TapQuestion } from '../../sort-first';
import { clickChangesLevel } from '../../level-ring';
import { hasMouse, hasTouch } from '../../input-modality';
import { levels, showLastSeen } from '../../state';
import type { GestureUsed } from './BookCard';
import { BookSwitch } from './parts';

/** How long the square of the gesture just made stays lit. */
export const LIT_MS = 700;

type Gives = 'meaning' | 'level';

const ROW_NAMES = { finger: 'Finger', mouse: 'Mouse' } as const;
const COLUMN_NAMES = { tap: 'Click', hold: 'Right-click' } as const;
const GESTURE_NAMES = { finger: { tap: 'Tap', hold: 'Long press' }, mouse: { tap: 'Click', hold: 'Right-click' } } as const;

/** What the mouse's square at a column gives a word now. */
function givesOf(column: GestureUsed['column']): Gives {
  return (column === 'tap') === !clickChangesLevel.value ? 'meaning' : 'level';
}

/** Swap what the mouse's two gestures give. */
function swapMouse(): void {
  clickChangesLevel.value = !clickChangesLevel.value;
}

export function TapsTab({ lit }: { lit: GestureUsed | null }): JSX.Element {
  return (
    <div class="try-tab">
      {hasTouch() && <TapQuestion look="app" />}
      {hasMouse() && <MouseMap lit={lit} />}
      <BookSwitch label="Show where I last looked it up" hint="Under the definition, from any book" checked={showLastSeen.value} onChange={(on) => (showLastSeen.value = on)} />
    </div>
  );
}

/** The mouse's row: what a click and a right-click give a word, two squares that swap. Only on a device with a mouse. */
function MouseMap({ lit }: { lit: GestureUsed | null }): JSX.Element {
  return (
    <>
      <div class="gesture-map gesture-map-mouse" role="group" aria-label="What each mouse gesture does to a word">
        <span />
        {(['tap', 'hold'] as const).map((column) => (
          <span key={column} class="gesture-column" aria-hidden="true">
            {COLUMN_NAMES[column]}
          </span>
        ))}
        <Row row="mouse" lit={lit?.row === 'mouse' ? lit.column : null} />
      </div>
      <p class="try-hint">Click a square to swap them. Then click or right-click a word above: the square you used lights up.</p>
    </>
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
        const gives = givesOf(column);
        return (
          <button
            key={column}
            type="button"
            class={'gesture-square' + (lit === column ? ' gesture-square-lit' : '')}
            aria-label={`${ROW_NAMES[row]}, ${GESTURE_NAMES[row][column]}: ${gives === 'meaning' ? 'Definition' : 'Level'}. Swap them`}
            onClick={swapMouse}
          >
            {gives === 'meaning' ? <MeaningPicture /> : <LevelPicture />}
            <span class="gesture-gives">{gives === 'meaning' ? 'Definition' : 'Level'}</span>
          </button>
        );
      })}
    </>
  );
}

/** A small definition bubble. */
function MeaningPicture(): JSX.Element {
  return (
    <span class="gesture-picture gesture-meaning" aria-hidden="true">
      definition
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
