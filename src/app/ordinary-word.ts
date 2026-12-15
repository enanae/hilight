/** Whether a printed word is an ordinary word of the language (not a name), as far as is known without waiting. */
import { peekDefinition } from '../dictionary/definition-memory';
import { tableForm } from '../forms/registry';
import { commonWords } from '../phrases/grammar-words';
import { normalizeWord } from '../text/tokenizer';

/** Common, in the form table, or looked up already with a definition. */
export function ordinaryWord(language: string, printed: string): boolean {
  const key = normalizeWord(printed, language);
  return commonWords(language)(key) || tableForm(language, printed) !== null || peekDefinition(language, key) !== null;
}
