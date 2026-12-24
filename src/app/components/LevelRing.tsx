import { useEffect } from 'preact/hooks';
import { shownLevels } from '../level-order';
import { displayLevel } from '../../levels/config';
import { cellPlace, type StripLayout } from '../../levels/strip';
import { closeRing, levelRing } from '../level-ring';
import { levels } from '../state';
import { LevelMark } from './LevelMark';

/** The grid the cells lie on: six columns, so that a row of one, two or three cells each spans a whole share (level-ring.css). */
const GRID_COLUMNS = 6;

/**
 * The menu of levels beside a held word (level-ring.ts): one bar of cells,
 * like the phone's own edit menu, above the word (right of it in vertical
 * text), with a small point toward the word. The cells lie as the level row
 * in the word's sheet lays its options (levels/strip.ts), so none is empty. It is drawn as the app's other
 * floating panels are: the panel's colour, one hairline round it and between
 * the cells, and the shadow. The cell under the finger is filled with the
 * main button's ink; the word's current level has the pressed shade of the
 * level row in the word's sheet (LevelBand). Each name wears the mark its
 * words wear in the book, except on the ink. While a finger holds it, it takes no input of its own
 * (the finger's events go to the word, gestures.ts and PanelWord.tsx) and is hidden from
 * screen readers: the popup's buttons set the same levels. A strip a panel's word left open after the finger
 * lifted (`pick`) takes taps: its cells are buttons, and a press outside it or Escape closes it. In forced colours
 * (level-ring.css) the edges are the system's.
 */
export function LevelRing() {
  const ring = levelRing.value;
  const pinned = ring?.pick !== undefined;
  useClosesOutside(pinned);
  if (!ring) return null;
  const config = shownLevels.value;
  const count = Math.min(ring.count, config.length);
  const current = displayLevel(levels.value, ring.current);
  const { layout, pick } = ring;
  const { box } = layout;
  return (
    <div
      class={`level-ring level-ring-${layout.placement}` + (pinned ? ' level-ring-pinned' : '')}
      aria-hidden={pinned ? undefined : 'true'}
      role={pinned ? 'group' : undefined}
      aria-label={pinned ? 'Level' : undefined}
      style={{ left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` }}
    >
      <span class="level-ring-pointer" style={pointerStyle(layout)} />
      <div class="level-ring-cells">
        {config.slice(0, count).map((level, i) => {
          const chosen = ring.hover === i;
          const classes = ['level-ring-label', level.id === current ? 'current' : '', chosen ? 'hover' : ''].filter(Boolean).join(' ');
          const style = { gridColumn: `span ${GRID_COLUMNS / cellPlace(layout.rows, i).cells}` };
          const name = <span class="level-ring-name">{chosen ? level.name : <LevelMark level={level.id}>{level.name}</LevelMark>}</span>;
          if (!pick) {
            return (
              <span key={level.id} class={classes} style={style}>
                {name}
              </span>
            );
          }
          return (
            <button
              key={level.id}
              type="button"
              class={classes}
              style={style}
              aria-pressed={level.id === current}
              onClick={() => {
                closeRing(null);
                pick(i);
              }}
            >
              {name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** While the strip takes taps, a press outside it or Escape closes it. */
function useClosesOutside(pinned: boolean): void {
  useEffect(() => {
    if (!pinned) return;
    const onDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element && event.target.closest('.level-ring'))) closeRing(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Escape closes the strip only: not the place under it (a <dialog> closes on Escape's default, Sort did).
      event.preventDefault();
      event.stopPropagation();
      closeRing(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [pinned]);
}

/** The small point toward the word, where it meets the bar's edge, from the bar's top left. */
function pointerStyle({ box, pointer }: StripLayout): Record<string, string> {
  return { left: `${pointer.x - box.left}px`, top: `${pointer.y - box.top}px` };
}
