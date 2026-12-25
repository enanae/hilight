/** The reader's levels off the path and the order levels are listed in, from the levels and practice's starting steps (levels/path.ts). */
import { computed } from '@preact/signals';
import { displayLevel } from '../levels/config';
import { inShownOrder, nextOnPath, offPathOf } from '../levels/path';
import { chosenStartSteps } from '../practice/settings';
import { startSteps } from '../practice/steps';
import type { Level } from '../types';
import { middleLevels } from './known-words';
import { levels } from './state';

/** The levels off the path now. */
export const offPath = computed(() => {
  const starts = startSteps(levels.value, chosenStartSteps.value);
  return offPathOf(levels.value, (level) => starts.get(level));
});

/** The levels as every list of them shows them: the path, then the levels off it. */
export const shownLevels = computed(() => inShownOrder(levels.value, offPath.value));

/** The level a tap moves a word on to (see nextOnPath). */
export const nextLevelOnPath = (id: number): Level => nextOnPath(levels.value, offPath.value, id as Level);

/** The name of the level a first mark gives a word (a tap that marks, QM3): Learning, or the reader's first own level. */
export const firstLevelName = (): string => levels.value.find((level) => level.id === nextLevelOnPath(0))?.name ?? 'Learning';

/** Whether a word at this level is one the reader is learning: between Unknown and Known, on the path. */
export const isLearning = (id: number): boolean => middleLevels(levels.peek(), offPath.peek()).some((level) => level.id === displayLevel(levels.peek(), id));
