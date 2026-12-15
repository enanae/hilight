/** The language's table of word forms in a component: fetched once per language (src/forms/paradigms.ts). */
import { useEffect, useState } from 'preact/hooks';
import { loadParadigms, paradigmLanguage, type ParadigmTable } from '../../../forms/paradigms';

/** The language's table of a word's forms; 'loading' while it is fetched, null where the language has none. */
export function useParadigms(language: string): ParadigmTable | null | 'loading' {
  const [table, setTable] = useState<ParadigmTable | null | 'loading'>(paradigmLanguage(language) ? 'loading' : null);
  useEffect(() => {
    if (!paradigmLanguage(language)) return setTable(null);
    let live = true;
    setTable('loading');
    void loadParadigms(language)
      .catch(() => null)
      .then((found) => live && setTable(found));
    return () => void (live = false);
  }, [language]);
  return table;
}
