/**
 * "Known" means the Known level, everywhere (story RK4). Where readers also ask "can I read this?", a second number
 * counts the reader's middle levels too, named by the reader's own names for them: "With your Learning words", or
 * with several "With your Learning and Familiar words". Never "Known or Learning", which readers took for a question.
 */
import type { LevelConfig } from '../levels/config';
import { KNOWN, UNKNOWN, type Level } from '../types';
import type { Coverage } from '../vocab/coverage';

/** The reader's middle levels on the path, in order: between Unknown and Known. */
export function middleLevels(config: LevelConfig, off: ReadonlySet<Level>): LevelConfig {
  return config.filter((level) => level.id !== UNKNOWN && level.id !== KNOWN && !off.has(level.id));
}

/** "Learning", "Learning and Familiar", "A, B and C": the middle levels' names joined; null when there are none. */
export function middleNames(config: LevelConfig, off: ReadonlySet<Level>): string | null {
  const names = middleLevels(config, off).map((level) => level.name);
  if (names.length === 0) return null;
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** "With your Learning words", or null when the reader has no middle level. */
export function withMiddleLabel(config: LevelConfig, off: ReadonlySet<Level>): string | null {
  const names = middleNames(config, off);
  return names ? `With your ${names} words` : null;
}

/** The share of the text at Known or one of the middle levels, 0..1. */
export function knownOrMiddleShare(coverage: Coverage): number {
  if (coverage.total === 0) return 0;
  const unknown = coverage.shares.find((share) => share.level === UNKNOWN)?.words ?? 0;
  return (coverage.total - unknown) / coverage.total;
}
