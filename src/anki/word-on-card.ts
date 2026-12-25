/**
 * Which word of the language a card teaches, saved as the reading page would save it: the text goes through the same
 * tokenizer (src/text/tokenizer.ts) and gets the same key, so that the word met in a book shows the level.
 */
import { tokenizeBlock } from '../text/book-text';
import { isVocabulary, wordKey } from '../text/tokenizer';
import { boldWord, firstExpression, plainText } from './field-text';

export type CardWord =
  /** `split`: a word in the dictionary that the reading page takes as several. */
  | { kind: 'word'; word: string; shown: string; inDictionary: boolean; split?: true }
  | { kind: 'several' | 'grammar'; shown: string }
  | { kind: 'none' };

/** Whether the language's dictionary has a page for the word, or for the word it is a form of. */
export type InDictionary = (word: string) => boolean;

export function wordOnCard(html: string, language: string, inDictionary: InDictionary): CardWord {
  const text = plainText(html);
  const shown = firstExpression(boldWord(html) ?? text, language);
  const tokens = shown ? tokenizeBlock(shown, language).filter((token) => token.isWord && /\p{L}/u.test(token.text)) : [];
  const [first] = tokens;
  if (!first) return { kind: 'none' };
  if (tokens.length > 1) {
    // The page would take it as several words; the dictionary may have it as one (日本語能力, 学生证).
    const isOneWord = !/\s/u.test(shown) && inDictionary(shown);
    return isOneWord ? { kind: 'word', word: shown, shown, inDictionary: true, split: true } : { kind: 'several', shown };
  }
  if (!isVocabulary(first)) return { kind: 'grammar', shown };
  const word = wordKey(first, language);
  return { kind: 'word', word, shown, inDictionary: inDictionary(word) || inDictionary(first.text) || inDictionary(shown) };
}
