import { MOST_LANGUAGES } from './most-languages';
import type { LanguageAreas, LanguageDescription } from './shape';

type Shared = typeof MOST_LANGUAGES;
/** What a language says of itself in one area: every answer that is not shared, and those of the shared ones where it differs. */
type OwnAnswers<Area extends keyof LanguageAreas> = Omit<LanguageAreas[Area], keyof Shared[Area]> & Partial<LanguageAreas[Area]>;
/** An area where every answer is shared may be left out. */
type AreaOf<Area extends keyof LanguageAreas> = object extends OwnAnswers<Area> ? { [Key in Area]?: OwnAnswers<Area> } : { [Key in Area]: OwnAnswers<Area> };
export type OwnDescription = { code: string } & AreaOf<'offered'> & AreaOf<'writing'> & AreaOf<'words'> & AreaOf<'dictionaryForm'> & AreaOf<'definitions'> & AreaOf<'phrases'> & AreaOf<'wordPage'> & AreaOf<'practice'>;

/** A language's full description: its own answers, and those of most languages where it gives none. */
export function describe(own: OwnDescription): LanguageDescription {
  return {
    code: own.code,
    offered: { ...MOST_LANGUAGES.offered, ...own.offered },
    writing: { ...MOST_LANGUAGES.writing, ...own.writing },
    words: { ...MOST_LANGUAGES.words, ...own.words },
    dictionaryForm: { ...MOST_LANGUAGES.dictionaryForm, ...own.dictionaryForm },
    definitions: { ...MOST_LANGUAGES.definitions, ...own.definitions },
    phrases: { ...MOST_LANGUAGES.phrases, ...own.phrases },
    wordPage: { ...MOST_LANGUAGES.wordPage, ...own.wordPage },
    practice: { ...MOST_LANGUAGES.practice, ...own.practice },
  };
}
