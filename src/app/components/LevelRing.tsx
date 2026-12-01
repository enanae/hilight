import { displayLevel } from '../../levels/config';
import { labelPoint, labelWidth, RING_INNER_PX, RING_OUTER_PX, sectorAngle, sectorPath, type RingShape } from '../../levels/ring';
import { levelRing } from '../level-ring';
import { levels } from '../state';
import { LevelMark } from './LevelMark';

/** Room left clear around the held word's own box, in px. */
const WORD_CLEARANCE = 3;

/**
 * The ring of levels beside a finger (level-ring.ts): half a ring, above the
 * held word (right of it in vertical text), where the thumb does not hide it.
 * It is drawn as the level row in the word's sheet is (StatusChoice): solid
 * sectors of the panel's colour with hairlines between them and an edge
 * around, each with the level's name in the mark its words wear in the book.
 * The word's current level has the row's pressed shade and heavier text; the
 * sector under the finger has the accent's edge and heavier text. Where the
 * ring is moved off the word at a screen edge, the band is cut away over the
 * word's own box, so the word stays in view, and a dot marks where the finger
 * came down. It takes no input of its own (the finger's events go to the
 * text, gestures.ts) and is hidden from screen readers: the popup's buttons
 * set the same levels. In forced colours (style.css) the edges are the
 * system's.
 */
export function LevelRing() {
  const ring = levelRing.value;
  if (!ring) return null;
  const config = levels.value;
  const count = Math.min(ring.count, config.length);
  const current = displayLevel(config, ring.current);
  const size = 2 * RING_OUTER_PX;
  const { shape } = ring;
  const widest = labelWidth(count, shape);
  const dot = { x: ring.start.x - ring.centre.x, y: ring.start.y - ring.centre.y };
  const shifted = Math.hypot(dot.x, dot.y) > 0.5;
  const boundaries = sectorBoundaries(count, shape);
  // The held word's box, from the ring's centre: nothing of the band is drawn over it.
  const word = ring.word && {
    x: ring.word.left - ring.centre.x - WORD_CLEARANCE,
    y: ring.word.top - ring.centre.y - WORD_CLEARANCE,
    width: ring.word.right - ring.word.left + 2 * WORD_CLEARANCE,
    height: ring.word.bottom - ring.word.top + 2 * WORD_CLEARANCE,
  };
  const sectorClass = (base: string, id: number, i: number) => [base, id === current ? 'current' : '', ring.hover === i ? 'hover' : ''].filter(Boolean).join(' ');
  return (
    <div class={count >= 5 ? 'level-ring level-ring-many' : 'level-ring'} aria-hidden="true" style={{ left: `${ring.centre.x - RING_OUTER_PX}px`, top: `${ring.centre.y - RING_OUTER_PX}px`, width: `${size}px`, height: `${size}px` }}>
      <svg width={size} height={size} viewBox={`${-RING_OUTER_PX} ${-RING_OUTER_PX} ${size} ${size}`}>
        <defs>
          <mask id="level-ring-mask" maskUnits="userSpaceOnUse" x={-RING_OUTER_PX} y={-RING_OUTER_PX} width={size} height={size}>
            <rect x={-RING_OUTER_PX} y={-RING_OUTER_PX} width={size} height={size} fill="#fff" />
            {word && <rect x={word.x} y={word.y} width={word.width} height={word.height} rx="4" fill="#000" />}
          </mask>
        </defs>
        <g class="level-ring-band" mask="url(#level-ring-mask)">
          {config.slice(0, count).map((level, i) => (
            <path key={level.id} class={sectorClass('level-ring-sector', level.id, i)} d={sectorPath(i, count, { shape })} />
          ))}
          {/* The current level's shade over its solid sector, as the level row lays its pressed shade over the panel. */}
          {config.slice(0, count).map((level, i) => level.id === current && <path key={level.id} class="level-ring-current" d={sectorPath(i, count, { shape })} />)}
          {boundaries.map((degrees) => {
            const angle = (degrees * Math.PI) / 180;
            return <line key={degrees} class="level-ring-hairline" x1={RING_INNER_PX * Math.sin(angle)} y1={-RING_INNER_PX * Math.cos(angle)} x2={RING_OUTER_PX * Math.sin(angle)} y2={-RING_OUTER_PX * Math.cos(angle)} />;
          })}
          <path class="level-ring-edge" fill-rule="evenodd" d={sectorPath(0, 1, { shape })} />
          {/* The sector under the finger, edged last so that its edge lies over its neighbours' hairlines. */}
          {ring.hover !== null && ring.hover < count && <path class="level-ring-hover-edge" d={sectorPath(ring.hover, count, { shape })} />}
        </g>
        {shifted && <circle class="level-ring-start" cx={dot.x} cy={dot.y} r={3} />}
      </svg>
      {config.slice(0, count).map((level, i) => {
        const at = labelPoint(i, count, { shape });
        return (
          <span key={level.id} class={sectorClass('level-ring-label', level.id, i)} style={{ left: `${RING_OUTER_PX + at.x}px`, top: `${RING_OUTER_PX + at.y}px`, maxWidth: `${widest}px` }}>
            <LevelMark level={level.id}>{level.name}</LevelMark>
          </span>
        );
      })}
    </div>
  );
}

/** The angles, in degrees clockwise from straight up, of the lines between sectors: a whole ring has one before each sector, the top of one only between neighbours. */
function sectorBoundaries(count: number, shape: RingShape): number[] {
  if (count < 2) return [];
  if (shape === 'full') return Array.from({ length: count }, (_, i) => ((i - 0.5) * 360) / count);
  return Array.from({ length: count - 1 }, (_, i) => (sectorAngle(i, count, shape) + sectorAngle(i + 1, count, shape)) / 2);
}
