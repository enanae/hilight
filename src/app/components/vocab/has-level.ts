import { wordKeyOf } from '../../../text/word-key';
import { UNKNOWN } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';

/** Whether the reader has given a word, as a family file writes it (German Haus), a level other than Unknown. */
export const hasLevel = (language: string, word: string): boolean => vocabulary.level(language, wordKeyOf(word, language)) !== UNKNOWN;
