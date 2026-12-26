import { withSharedAnswers, type OwnDescription } from '../own-answers';
import type { ReadingAreas, ReadingDescription } from '../shape';
import { MOST_LANGUAGES_READING } from './most-languages';

/** The second half of a language's description: phrases, a word's page and Practice. */
export const describeReading = (own: OwnDescription<ReadingAreas, typeof MOST_LANGUAGES_READING>): ReadingDescription =>
  withSharedAnswers<ReadingAreas, typeof MOST_LANGUAGES_READING>(MOST_LANGUAGES_READING, own);
