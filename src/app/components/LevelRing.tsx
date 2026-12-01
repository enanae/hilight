import { displayLevel } from '../../levels/config';
import { labelPoint, labelWidth, RING_INNER_PX, RING_OUTER_PX, sectorPath } from '../../levels/ring';
import { levelRing } from '../level-ring';
import { levels } from '../state';
import { LevelMark } from './LevelMark';

/**
 * The ring of levels around a finger (level-ring.ts): one sector per level,
 * each with the level's name in the mark its words wear in the book; the
 * word's current level has a darker fill and heavier text (as in the popup's
 * status control), the sector under the finger the accent's tint and edge.
 * A dot marks where the finger came down. It takes no input of its own (the
 * finger's events go to the text, gestures.ts) and is hidden from screen
 * readers: the popup's buttons set the same levels.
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
  return (
    <div class={count >= 5 ? 'level-ring level-ring-many' : 'level-ring'} aria-hidden="true" style={{ left: `${ring.centre.x - RING_OUTER_PX}px`, top: `${ring.centre.y - RING_OUTER_PX}px`, width: `${size}px`, height: `${size}px` }}>
      <svg width={size} height={size} viewBox={`${-RING_OUTER_PX} ${-RING_OUTER_PX} ${size} ${size}`}>
        {config.slice(0, count).map((level, i) => (
          <path
            key={level.id}
            class={['level-ring-sector', level.id === current ? 'current' : '', ring.hover === i ? 'hover' : ''].filter(Boolean).join(' ')}
            d={sectorPath(i, count, { shape })}
          />
        ))}
        {shape === 'full' && <circle class="level-ring-hole" r={RING_INNER_PX} />}
        <circle class="level-ring-start" cx={dot.x} cy={dot.y} r={4} />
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
