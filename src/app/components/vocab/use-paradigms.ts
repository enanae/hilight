/** The language's table of word forms in a component: fetched once per language (src/forms/paradigms.ts). */
import { paradigmLanguage, type ParadigmTable } from '../../../forms/paradigms';
import { useFormTables } from '../../use-language-file';

/** The language's table of a word's forms; 'loading' while it is fetched, null where the language has none. */
export function useParadigms(language: string): ParadigmTable | null | 'loading' {
  const hasTable = paradigmLanguage(language) !== null;
  const table = useFormTables(language, hasTable);
  return hasTable && table === undefined ? 'loading' : (table ?? null);
}
