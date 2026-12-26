/** The words of a text, in lower case: lists of a language's little words are easier to read as text. */
export const wordSet = (text: string): ReadonlySet<string> => new Set(text.trim().toLowerCase().split(/\s+/u));
