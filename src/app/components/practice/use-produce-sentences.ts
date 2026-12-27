import { useRef } from 'preact/hooks';
import { nextForm, type FormMet } from '../../../practice/form-rotation';
import { records } from '../../../practice/store';
import { vocabulary } from '../../../vocab/vocabulary';
import { formIn } from '../../card-sentence';
import type { FindSentence } from './card-parts';

export interface ProduceSentences {
  /**
   * A Produce card's sentence: once the word has been answered right at Produce, a sentence with the form its turn has
   * come for, among the forms met in the chapters read (Ane, 10 Dec); before that, the card's usual sentence.
   */
  find: FindSentence;
  /** The form of the word its Produce card asks for, once its sentence is found. */
  askedForm(word: string): string | undefined;
  /** The sentence found for the word's Produce card; undefined until it is. */
  found(word: string): string | null | undefined;
  forget(): void;
}

/**
 * Each word's Produce sentence this session, and the form of the word it asks for (form-rotation.ts): chosen once, so
 * that a card shown again in the session asks for the same form.
 */
export function useProduceSentences(findSentence: FindSentence, formsOf: (word: string, language: string) => Promise<readonly FormMet[]>): ProduceSentences {
  const sentences = useRef(new Map<string, Promise<string | null>>());
  const forms = useRef(new Map<string, string>());
  const texts = useRef(new Map<string, string | null>());

  const find: FindSentence = (word, language) => {
    const kept = sentences.current.get(word);
    if (kept) return kept;
    // Not tied to one card's search: the choice is kept for the session, whatever happens to the card that asked.
    const signal = new AbortController().signal;
    const record = records(language)[vocabulary.levelWord(language, word)];
    const chosen = formsOf(word, language)
      .catch(() => [])
      .then(async (met) => {
        const next = nextForm(met, record);
        const sentence = next ? next.sentence : await Promise.resolve(findSentence(word, language, signal)).catch(() => null);
        const form = next?.form ?? (sentence && formIn(sentence, word, language));
        if (form) forms.current.set(word, form);
        texts.current.set(word, sentence);
        return sentence;
      });
    sentences.current.set(word, chosen);
    return chosen;
  };

  return {
    find,
    askedForm: (word) => forms.current.get(word),
    found: (word) => texts.current.get(word),
    forget: () => {
      sentences.current.clear();
      forms.current.clear();
      texts.current.clear();
    },
  };
}
