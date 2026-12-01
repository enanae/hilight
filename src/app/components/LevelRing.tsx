import { displayLevel } from '../../levels/config';
import { labelPoint, labelWidth, RING_CLEAR_PX, RING_INNER_PX, RING_OUTER_PX, sectorAngle, sectorPath, type RingShape } from '../../levels/ring';
import { levelRing } from '../level-ring';
import { levels } from '../state';
import { LevelMark } from './LevelMark';

/** Where the band's paper fades in from the clear middle, and out at the outer edge, as shares of the outer radius. */
const FADE_IN_FROM = RING_CLEAR_PX / RING_OUTER_PX;
const FADE_IN_TO = 0.48;
const FADE_OUT_FROM = 0.88;
/** Room left clear around the held word's own box, in px. */
const WORD_CLEARANCE = 3;

/**
 * The ring of levels around a finger (level-ring.ts), drawn as part of the
 * page: a band of paper that is clear in the middle (the held word shows
 * through it), fades in to carry the levels' names and fades out at its outer
 * edge, with no spokes or rims. Each name is in the mark its words wear in the
 * book, on a soft patch of paper that keeps it readable over the text below.
 * The sector under the finger is tinted softly and its name gains weight; the
 * word's current level has weight and a small dot under its name. Where the
 * ring is moved off the word at a screen edge, the band is cut away over the
 * word's own box, so the word stays in view. A dot marks where the finger came
 * down then. It takes no input of its own (the finger's events go to the text,
 * gestures.ts) and is hidden from screen readers: the popup's buttons set the
 * same levels. In forced colours (style.css) the band is a solid surface with
 * an edge, the middle still clear.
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
  return (
    <div class={count >= 5 ? 'level-ring level-ring-many' : 'level-ring'} aria-hidden="true" style={{ left: `${ring.centre.x - RING_OUTER_PX}px`, top: `${ring.centre.y - RING_OUTER_PX}px`, width: `${size}px`, height: `${size}px` }}>
      <svg width={size} height={size} viewBox={`${-RING_OUTER_PX} ${-RING_OUTER_PX} ${size} ${size}`}>
        <defs>
          <radialGradient id="level-ring-fade" gradientUnits="userSpaceOnUse" cx="0" cy="0" r={RING_OUTER_PX}>
            <stop offset="0" stop-color="#000" />
            <stop offset={FADE_IN_FROM} stop-color="#000" />
            <stop offset={FADE_IN_TO} stop-color="#fff" />
            <stop offset={FADE_OUT_FROM} stop-color="#fff" />
            <stop offset="1" stop-color="#000" />
          </radialGradient>
          <mask id="level-ring-mask" maskUnits="userSpaceOnUse" x={-RING_OUTER_PX} y={-RING_OUTER_PX} width={size} height={size}>
            <circle r={RING_OUTER_PX} fill="url(#level-ring-fade)" />
            {word && <rect x={word.x} y={word.y} width={word.width} height={word.height} rx="4" fill="#000" />}
          </mask>
        </defs>
        {/* Forced colours only (style.css): a solid band with an edge, the middle clear. */}
        <path class="level-ring-solid" fill-rule="evenodd" d={sectorPath(0, 1, { shape })} />
        <g class="level-ring-band" mask="url(#level-ring-mask)">
          {shape === 'full' ? <circle class="level-ring-paper" r={RING_OUTER_PX} /> : <path class="level-ring-paper" d={sectorPath(0, 1, { shape, inner: 1 })} />}
          {config.slice(0, count).map((level, i) => (
            <path
              key={level.id}
              class={['level-ring-sector', level.id === current ? 'current' : '', ring.hover === i ? 'hover' : ''].filter(Boolean).join(' ')}
              d={sectorPath(i, count, { shape })}
            />
          ))}
          {boundaries.map((degrees) => {
            // The hairline between two sectors, faded towards the middle and the edge by the mask.
            const angle = (degrees * Math.PI) / 180;
            return <line key={degrees} class="level-ring-hairline" x1={RING_INNER_PX * Math.sin(angle)} y1={-RING_INNER_PX * Math.cos(angle)} x2={RING_OUTER_PX * Math.sin(angle)} y2={-RING_OUTER_PX * Math.cos(angle)} />;
          })}
        </g>
        {/* Forced colours only: the sector under the finger, filled with Highlight and edged (the band is not drawn there). */}
        {ring.hover !== null && ring.hover < count && <path class="level-ring-forced-hover" d={sectorPath(ring.hover, count, { shape })} />}
        {shifted && <circle class="level-ring-start" cx={dot.x} cy={dot.y} r={3} />}
      </svg>
      {config.slice(0, count).map((level, i) => {
        const at = labelPoint(i, count, { shape });
        return (
          <span
            key={level.id}
            class={['level-ring-label', level.id === current ? 'current' : '', ring.hover === i ? 'hover' : ''].filter(Boolean).join(' ')}
            style={{ left: `${RING_OUTER_PX + at.x}px`, top: `${RING_OUTER_PX + at.y}px`, maxWidth: `${widest}px` }}
          >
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
