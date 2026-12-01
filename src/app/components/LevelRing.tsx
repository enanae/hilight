import { displayLevel } from '../../levels/config';
import { labelPoint, labelWidth, RING_INNER_PX, sectorAngle, sectorPath, type RingShape } from '../../levels/ring';
import { levelRing, type OpenRing } from '../level-ring';
import { levels } from '../state';
import { LevelMark } from './LevelMark';

/** Room left clear around the held word's own box, in px, where the ring had to be moved over it. */
const WORD_CLEARANCE = 3;

/**
 * The ring of levels beside a finger (level-ring.ts): a solid half disc
 * standing on the held word (right of it in vertical text), where the thumb
 * does not hide it. It is drawn as the app's other floating panels are: the
 * panel's colour, one hairline round it and between the levels, and the
 * shadow. The level under the finger is filled with the main button's ink;
 * the word's current level has the pressed shade of the level row in the
 * word's sheet (StatusChoice). Each name wears the mark its words wear in
 * the book, except on the ink. The hub in the middle, where lifting chooses
 * nothing, stays the panel's colour. Where the ring had to be moved over the
 * word at an edge of the page, it is cut away over the word's own box, so
 * the word stays in view. It takes no input of its own (the finger's events
 * go to the text, gestures.ts) and is hidden from screen readers: the
 * popup's buttons set the same levels. In forced colours (style.css) the
 * edges are the system's.
 */
export function LevelRing() {
  const ring = levelRing.value;
  if (!ring) return null;
  const config = levels.value;
  const count = Math.min(ring.count, config.length);
  const shown = config.slice(0, count);
  const current = displayLevel(config, ring.current);
  const { shape, outer } = ring;
  const geometry = { shape, outer };
  const size = 2 * outer;
  const word = wordCutOut(ring);
  // The level under the finger and the word's current level, as classes: the ink is drawn over the pressed shade.
  const stateOf = (id: number, i: number) => [id === current ? 'current' : '', ring.hover === i ? 'hover' : ''].filter(Boolean).join(' ');
  return (
    <div class={count >= 5 ? 'level-ring level-ring-many' : 'level-ring'} aria-hidden="true" style={{ left: `${ring.centre.x - outer}px`, top: `${ring.centre.y - outer}px`, width: `${size}px`, height: `${size}px` }}>
      <svg width={size} height={size} viewBox={`${-outer} ${-outer} ${size} ${size}`}>
        {word && (
          <defs>
            <mask id="level-ring-mask" maskUnits="userSpaceOnUse" x={-outer} y={-outer} width={size} height={size}>
              <rect x={-outer} y={-outer} width={size} height={size} fill="#fff" />
              <rect x={word.x} y={word.y} width={word.width} height={word.height} rx="4" fill="#000" />
            </mask>
          </defs>
        )}
        <g mask={word ? 'url(#level-ring-mask)' : undefined}>
          <path class="level-ring-panel" d={sectorPath(0, 1, { ...geometry, inner: 0 })} />
          {shown.map((level, i) => {
            const state = stateOf(level.id, i);
            return state && <path key={level.id} class={`level-ring-sector ${state}`} d={sectorPath(i, count, { ...geometry, inner: RING_INNER_PX })} />;
          })}
          {sectorBoundaries(count, shape).map((degrees) => {
            const from = pointAt(RING_INNER_PX, degrees);
            const to = pointAt(outer, degrees);
            return <line key={degrees} class="level-ring-hairline" x1={from.x} y1={from.y} x2={to.x} y2={to.y} />;
          })}
          <path class="level-ring-edge" d={sectorPath(0, 1, { ...geometry, inner: 0 })} />
        </g>
      </svg>
      {shown.map((level, i) => {
        const at = labelPoint(i, count, geometry);
        const state = stateOf(level.id, i);
        return (
          <span key={level.id} class={state ? `level-ring-label ${state}` : 'level-ring-label'} style={{ left: `${outer + at.x}px`, top: `${outer + at.y}px`, maxWidth: `${labelWidth(count, shape, { outer })}px` }}>
            {ring.hover === i ? level.name : <LevelMark level={level.id}>{level.name}</LevelMark>}
          </span>
        );
      })}
    </div>
  );
}

/** The held word's box, from the ring's centre, with room around it; null when the ring is clear of it (it stands on the word unless an edge moved it). */
function wordCutOut(ring: OpenRing): { x: number; y: number; width: number; height: number } | null {
  if (!ring.word) return null;
  const box = {
    x: ring.word.left - ring.centre.x - WORD_CLEARANCE,
    y: ring.word.top - ring.centre.y - WORD_CLEARANCE,
    width: ring.word.right - ring.word.left + 2 * WORD_CLEARANCE,
    height: ring.word.bottom - ring.word.top + 2 * WORD_CLEARANCE,
  };
  // A half lies above its centre (right of it for 'side'); the word, below (left), is clear of it.
  const clear = ring.shape === 'side' ? box.x + box.width <= 0 : ring.shape === 'half' ? box.y >= 0 : false;
  return clear ? null : box;
}

/** A point `radius` px from the centre at `degrees` clockwise from straight up. */
function pointAt(radius: number, degrees: number): { x: number; y: number } {
  const angle = (degrees * Math.PI) / 180;
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}

/** The angles, in degrees clockwise from straight up, of the lines between sectors: a whole ring has one before each sector, a half only between neighbours. */
function sectorBoundaries(count: number, shape: RingShape): number[] {
  if (count < 2) return [];
  if (shape === 'full') return Array.from({ length: count }, (_, i) => ((i - 0.5) * 360) / count);
  return Array.from({ length: count - 1 }, (_, i) => (sectorAngle(i, count, shape) + sectorAngle(i + 1, count, shape)) / 2);
}
