/**
 * "Known" means the Known level, everywhere (story RK4). Where readers also ask "can I read this?", a second number
 * counts the reader's middle levels too, named by the reader's own names for them: "82% if you count the Learning
 * words you got right when you last practised them" (nine readers checked five wordings, 7 Dec: only this one was
 * understood by all). Never "Known or Learning", which readers took for a question.
 */
import type { LevelConfig } from '../levels/config';
import { KNOWN, UNKNOWN, type Level } from '../types';

/** The reader's middle levels on the path, in order: between Unknown and Known. */
export function middleLevels(config: LevelConfig, off: ReadonlySet<Level>): LevelConfig {
  return config.filter((level) => level.id !== UNKNOWN && level.id !== KNOWN && !off.has(level.id));
}

/** "Learning", "Learning and Familiar", "A, B and C" (or "A, B or C"): the middle levels' names joined; null when there are none. */
export function middleNames(config: LevelConfig, off: ReadonlySet<Level>, joinedBy: 'and' | 'or' = 'and'): string | null {
  const names = middleLevels(config, off).map((level) => level.name);
  if (names.length === 0) return null;
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} ${joinedBy} ${names.at(-1)}`;
}

