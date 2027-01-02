/** Whether a printed word is an ordinary word of the language (not a name), as far as is known without waiting. */
import { peekDefinition } from '../dictionary/definition-memory';
import { tableForm } from '../forms/registry';
import { commonWords } from '../phrases/grammar-words';
import { normalizeWord } from '../text/tokenizer';

/** Common, or in the form table. */
export function listedWord(language: string, printed: string): boolean {
  return commonWords(language)(normalizeWord(printed, language)) || tableForm(language, printed) !== null;
}

/** Common, in the form table, or looked up already with a definition. */
export function ordinaryWord(language: string, printed: string): boolean {
  return listedWord(language, printed) || peekDefinition(language, normalizeWord(printed, language)) !== null;
}
