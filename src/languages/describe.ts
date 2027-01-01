import { MOST_LANGUAGES } from './most-languages';
import { withSharedAnswers, type OwnDescription } from './own-answers';
import type { LanguageAreas, LanguageDescription } from './shape';

/** The first half of a language's description: what the start page and the look-up need. */
export const describe = (own: OwnDescription<LanguageAreas, typeof MOST_LANGUAGES>): LanguageDescription =>
  withSharedAnswers<LanguageAreas, typeof MOST_LANGUAGES>(MOST_LANGUAGES, own);
