/**
 * The path to Known: the levels a word moves along as the reader learns it,
 * from Unknown to Known, and the levels off the path, which the reader keeps
 * for something else (names, say). A level between Unknown and Known is off
 * the path when practice leaves it out ("Not practised", story P8). Words on
 * a level off the path are not practised, never suggested, left out of how
 * much of a text the reader knows, and passed over by a tap that moves a word
 * on; levels off the path are listed after Known.
 *
 * Pure: the levels and the set of levels off the path are passed in.
 */
import type { LevelConfig, LevelDef } from './config';
import type { Level } from '../types';

/** The levels off the path: those between Unknown and Known whose start in practice is 'off'. */
export function offPathOf(config: LevelConfig, startOf: (level: Level) => unknown): Set<Level> {
  return new Set(config.slice(1, -1).filter((level) => startOf(level.id) === 'off').map((level) => level.id));
}

/** The levels as they are listed: the path in its order (Unknown first, Known last), then the levels off it. */
export function inShownOrder(config: LevelConfig, off: ReadonlySet<Level>): LevelDef[] {
  return [...config.filter((level) => !off.has(level.id)), ...config.filter((level) => off.has(level.id))];
}

/**
 * The level a tap moves a word on to: the next on the path, from Known back to
 * Unknown. From a level off the path, the next path level after it in the order.
 */
export function nextOnPath(config: LevelConfig, off: ReadonlySet<Level>, id: Level): Level {
  const at = Math.max(0, config.findIndex((level) => level.id === id));
  for (let step = 1; step <= config.length; step++) {
    const level = config[(at + step) % config.length]!;
    if (!off.has(level.id)) return level.id;
  }
  return id;
}
