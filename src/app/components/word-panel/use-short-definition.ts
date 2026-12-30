import { peekDefinition } from '../../../dictionary/definition-memory';
import { lookupWord } from '../../../dictionary/lookup';
import { withoutSimpleEnglish } from '../../../dictionary/simple-english';
import { useWordTypes } from '../../../dictionary/word-types';
import type { SlotWord } from '../../expression-here';
import { useAnswer } from '../../use-answer';
import { shortGloss } from '../vocab/meaning';
import { meaningParts } from '../../../dictionary/explanation';
import { glossSenses } from './senses';

/**
 * A word's short definition where it stands among a phrase's words: the analyser's own first, as on the word's own
 * line, then the dictionary's. Not one in simple words, often a whole sentence ("If you make something, you create
 * it"). Null while it is looked up; '' when there is none.
 */
export function useShortDefinition(lang: string, slot: SlotWord | null): string | null {
  const own = slot ? glossSenses(slot.gloss)[0] : undefined;
  const word = slot && !own ? (slot.lookup ?? slot.word) : null;
  const found = useAnswer({
    about: [lang, word],
    ask: word ? (signal) => lookupWord(lang, word, { signal }).then((result) => (result.ok ? result.entry : null)) : null,
  });
  const types = useWordTypes(lang);
  if (own) return meaningParts(own.text).gloss;
  if (!word) return '';
  const entry = found === undefined ? peekDefinition(lang, word) : found;
  if (found === undefined && !entry) return null;
  return entry ? shortGloss(withoutSimpleEnglish(entry), { language: lang, word: slot!.word }, types) : '';
}
