import type { LanguageOfABook } from './shape';

const rightToLeft = (code: string): LanguageOfABook => ({ code, writing: { rightToLeft: 'yes' } });
const withoutSpaces = (code: string): LanguageOfABook => ({ code, writing: { spacesBetweenWords: 'no' } });

/** Languages HiLight does not offer, but which a book may be in: what it needs to show the text well. */
export const OTHER_LANGUAGES: readonly LanguageOfABook[] = [
  { code: 'az', writing: { savedSpelling: { caseLocale: 'az' } } },
  { code: 'lb', writing: { nounsHaveCapitals: 'yes' } },
  { code: 'ca', words: { joinedByApostrophe: ['l', 'd', 'm', 't', 's', 'n'] } },
  ...['he', 'fa', 'ur', 'yi', 'ps', 'ckb', 'dv'].map(rightToLeft),
  ...['lo', 'km', 'my'].map(withoutSpaces),
];
