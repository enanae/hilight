/**
 * What the reader does that a tip teaches (tips.ts), heard where the app
 * already tells it: a definition or a phrase's sheet opening, a level set by a
 * tap or from the menu of levels (level-source.ts). The drag of an end and the
 * start of Word by word are told by their own code (end-handles.ts, word-mode.ts).
 */
import { effect, untracked } from '@preact/signals';
import { phrase } from '../phrases/selection';
import { onLevelSet } from './level-source';
import { definition } from './state';
import { tipDone } from './tips';

/** Start hearing them. Returns a function that stops. */
export function startTipEvents(): () => void {
  const stops = [
    effect(() => {
      if (definition.value !== null) untracked(() => tipDone('meaning'));
    }),
    effect(() => {
      const open = phrase.value;
      if (open !== null && !open.saved) untracked(() => tipDone('phrase'));
    }),
    onLevelSet(({ source }) => {
      if (source === 'ring') tipDone('level-menu');
      if (source === 'tap') tipDone('level-tap');
    }),
  ];
  return () => stops.forEach((stop) => stop());
}
