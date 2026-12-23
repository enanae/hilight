import { vocabulary } from '../../../vocab/vocabulary';

/** A word never given a level: Unknown, with no date its level was set. */
export function neverMarked(language: string, word: string): boolean {
  return vocabulary.level(language, word) === 0 && vocabulary.changedAt(language, vocabulary.levelWord(language, word)) === undefined;
}
