import { displayLevel } from '../../levels/config';
import { cellPlace, type StripLayout } from '../../levels/strip';
import { levelRing } from '../level-ring';
import { levels } from '../state';
import { LevelMark } from './LevelMark';

/** The grid the cells lie on: six columns, so that a row of one, two or three cells each spans a whole share (style.css). */
const GRID_COLUMNS = 6;

/**
 * The menu of levels beside a held word (level-ring.ts): one bar of cells,
 * like the phone's own edit menu, above the word (right of it in vertical
 * text), with a small point toward the word. The cells lie as the level row
 * in the word's sheet lays its options (levels/strip.ts), so none is empty. It is drawn as the app's other
 * floating panels are: the panel's colour, one hairline round it and between
 * the cells, and the shadow. The cell under the finger is filled with the
 * main button's ink; the word's current level has the pressed shade of the
 * level row in the word's sheet (StatusChoice). Each name wears the mark its
 * words wear in the book, except on the ink. It takes no input of its own
 * (the finger's events go to the text, gestures.ts) and is hidden from
 * screen readers: the popup's buttons set the same levels. In forced colours
 * (style.css) the edges are the system's.
 */
export function LevelRing() {
  const ring = levelRing.value;
  if (!ring) return null;
  const config = levels.value;
  const count = Math.min(ring.count, config.length);
  const current = displayLevel(config, ring.current);
  const { layout } = ring;
  const { box } = layout;
  return (
    <div
      class={`level-ring level-ring-${layout.placement}`}
      aria-hidden="true"
      style={{ left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` }}
    >
      <span class="level-ring-pointer" style={pointerStyle(layout)} />
      <div class="level-ring-cells">
        {config.slice(0, count).map((level, i) => {
          const chosen = ring.hover === i;
          const classes = ['level-ring-label', level.id === current ? 'current' : '', chosen ? 'hover' : ''].filter(Boolean).join(' ');
          return (
            <span key={level.id} class={classes} style={{ gridColumn: `span ${GRID_COLUMNS / cellPlace(layout.rows, i).cells}` }}>
              <span class="level-ring-name">{chosen ? level.name : <LevelMark level={level.id}>{level.name}</LevelMark>}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** The small point toward the word, where it meets the bar's edge, from the bar's top left. */
function pointerStyle({ box, pointer }: StripLayout): Record<string, string> {
  return { left: `${pointer.x - box.left}px`, top: `${pointer.y - box.top}px` };
}
