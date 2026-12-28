/**
 * A phrase saved with no definition is practised from the gap it leaves in its sentence (PD7): there is no definition
 * to ask for, so its card asks for the phrase at every step.
 */
import { isSavedPattern } from '../phrases/chunks';
import type { SavedPhrase } from '../phrases/store';
import { phrasePlacesIn } from './phrase-in-sentence';
import { CHOOSE, PRODUCE, RECOGNISE, type Step } from './steps';

/** Whether the phrase stands in its sentence, so that a gap can be made there. A grammar pattern's name never does. */
export function leavesAGap(row: Pick<SavedPhrase, 'text' | 'sentence' | 'words'>): boolean {
  return !isSavedPattern(row) && row.sentence !== null && phrasePlacesIn(row.sentence, row.text).length > 0;
}

/** What a gap's card asks at `step`, as the word cards name it: the phrase to pick, then the phrase to remember. */
export function gapStep(step: Step): Step {
  return step === RECOGNISE ? CHOOSE : PRODUCE;
}
