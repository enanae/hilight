/**
 * A file of the site for the book's language (word families, tables of forms) in a component. Once fetched it is there
 * at the first drawing: a part of the word panel drawn a moment after the word made the panel higher twice.
 */
import { useEffect, useState } from 'preact/hooks';
import { loadedFamilies, loadFamilies, type FamilyData } from '../families/families';
import { loadedParadigms, loadParadigms, type ParadigmTable } from '../forms/paradigms';

interface LanguageFile<T> {
  /** The file if it has been fetched already, else null. */
  held(language: string): T | null;
  load(language: string): Promise<T | null>;
}

/** The language's file: undefined while it is fetched or not `wanted`, null when there is none or it could not be fetched. */
function useLanguageFile<T>(file: LanguageFile<T>, language: string, wanted: boolean): T | null | undefined {
  const [answer, setAnswer] = useState<{ language: string; data: T | null } | null>(null);
  const held = wanted ? file.held(language) : null;
  const isHeld = held !== null;
  useEffect(() => {
    if (!wanted || isHeld) return;
    let current = true;
    void file.load(language).then((data) => current && setAnswer({ language, data }));
    return () => {
      current = false;
    };
  }, [language, wanted, isHeld]);
  return held ?? (wanted && answer?.language === language ? answer.data : undefined);
}

const FAMILIES: LanguageFile<FamilyData> = { held: loadedFamilies, load: loadFamilies };

/** The language's word families. */
export const useFamilyFile = (language: string, wanted = true): FamilyData | null | undefined => useLanguageFile(FAMILIES, language, wanted);

const FORM_TABLES: LanguageFile<ParadigmTable> = { held: loadedParadigms, load: loadParadigms };

/** The language's tables of a word's forms, likewise. */
export const useFormTables = (language: string, wanted = true): ParadigmTable | null | undefined => useLanguageFile(FORM_TABLES, language, wanted);
