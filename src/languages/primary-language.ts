/** Each language tag's primary subtag, kept: it is asked for once and more for every word shown. */
const primaryLanguages = new Map<string, string>();

/** The language's primary subtag, lower case: "pt-BR" → "pt". Every rule kept by language is looked up by this. */
export function primaryLanguage(language: string): string {
  let primary = primaryLanguages.get(language);
  if (primary === undefined) primaryLanguages.set(language, (primary = language.toLowerCase().split(/[-_]/)[0] ?? ''));
  return primary;
}
