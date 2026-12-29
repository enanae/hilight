import { useEffect, useState } from 'preact/hooks';
import { peekDefinition } from '../../../dictionary/definition-memory';
import { lookupWord } from '../../../dictionary/lookup';
import { withoutSimpleEnglish } from '../../../dictionary/simple-english';
import { useWordTypes } from '../../../dictionary/word-types';
import type { DictionaryEntry } from '../../../types';
import type { SlotWord } from '../../expression-here';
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
  const [found, setFound] = useState<{ word: string; entry: DictionaryEntry | null } | null>(null);
  useEffect(() => {
    if (!word) return;
    const controller = new AbortController();
    void lookupWord(lang, word, { signal: controller.signal }).then((result) => controller.signal.aborted || setFound({ word, entry: result.ok ? result.entry : null }));
    return () => controller.abort();
  }, [lang, word]);
  const types = useWordTypes(lang);
  if (own) return meaningParts(own.text).gloss;
  if (!word) return '';
  const known = peekDefinition(lang, word);
  if (found?.word !== word && !known) return null;
  const entry = found?.word === word ? found.entry : known;
  return entry ? shortGloss(withoutSimpleEnglish(entry), { language: lang, word: slot!.word }, types) : '';
}
