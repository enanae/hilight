/**
 * The level buttons in the panel's bottom band (stories R5 and Q15, study 3B), and the same row wherever a word is
 * marked (Settings' Try, consistency story CS2):
 *
 * - up to four levels in one row;
 * - five or six in two rows of three, the path to Known read left to right and
 *   on to the second row;
 * - a level off the path comes last, after a thin gap.
 *
 * Every button is 44 px tall and carries its full name in its level's mark, so
 * the band's height depends only on how many levels the reader has, never on
 * the word. The digit keys 1 to 6 follow the same order (popup-keys.ts).
 */
import { displayLevel, type LevelDef } from '../../../levels/config';
import type { Level } from '../../../types';
import { offPath, shownLevels } from '../../level-order';
import { levels } from '../../state';
import { LevelMark } from '../LevelMark';

/** More levels than this and the band takes two rows of three. */
const ONE_ROW_MOST = 4;
const PER_ROW = 3;

/** The band's rows: the levels in shown order, split into rows of three when there are more than four. */
export function bandRows<T>(shown: readonly T[]): T[][] {
  if (shown.length <= ONE_ROW_MOST) return [[...shown]];
  return [shown.slice(0, PER_ROW), shown.slice(PER_ROW)];
}

export function LevelBand({
  current,
  label,
  onChoose,
  keys = true,
  disabled = false,
}: {
  current: number | null;
  label: string;
  onChoose(level: Level): void;
  /** Whether the digit keys set the level here (the word panel); elsewhere (Settings' Try) no key chip is shown. */
  keys?: boolean;
  disabled?: boolean;
}) {
  const shown = shownLevels.value;
  const off = offPath.value;
  const chosen = current === null ? null : displayLevel(levels.value, current);
  const isOff = (level: LevelDef) => off.has(level.id);
  return (
    <div class="level-band" role="group" aria-label={label}>
      {bandRows(shown).map((row, r) => (
        <div key={r} class="level-band-row">
          {row.map((level, i) => {
            const key = shown.indexOf(level) + 1;
            // The thin gap before the first level off the path, inside its row.
            const gap = i > 0 && isOff(level) && !isOff(row[i - 1]!);
            return [
              gap && <span key={`gap-${level.id}`} class="level-band-gap" aria-hidden="true" />,
              <button
                key={level.id}
                type="button"
                class={isOff(level) ? 'level-band-off' : undefined}
                aria-pressed={level.id === chosen}
                aria-keyshortcuts={keys ? String(key) : undefined}
                disabled={disabled}
                onClick={() => onChoose(level.id)}
              >
                {keys && (
                  <kbd class="key-chip level-band-key" aria-hidden="true">
                    {key}
                  </kbd>
                )}
                <LevelMark level={level.id}>{level.name}</LevelMark>
              </button>,
            ];
          })}
        </div>
      ))}
    </div>
  );
}
