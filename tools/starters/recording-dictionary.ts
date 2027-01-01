/** The downloaded dictionary, noting each word it is asked for (definitions.config.mjs puts it in its place). */
import { offlineSections as sectionsOf } from '../../src/dictionary/offline-dictionary';

/** Every word asked for so far. */
export const askedFor = new Set<string>();

export const offlineSections: typeof sectionsOf = (language, word) => {
  askedFor.add(word);
  return sectionsOf(language, word);
};
