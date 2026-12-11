/**
 * The class of a word read off the word before it, for languages whose words no analyser classes (Token.wordClass).
 *
 * Words that only ever come before an adjective or an adverb ("very", "so"): the word after one is read as an adjective
 * or adverb, in languages whose words no analyser classes (Token.wordClass). "Harry había sido siempre flaco y muy
 * bajo" is "short", not the preposition "under" (Ane's word panel, 10 Dec 2026). Only words that never come before a
 * noun or verb are listed: Spanish más ("más agua"), Italian molto ("molto tempo") and Portuguese muito ("muito tempo")
 * are not.
 */
const DEGREE_WORDS: Record<string, ReadonlySet<string>> = {
  en: new Set(['very']),
  es: new Set(['muy', 'tan']),
  fr: new Set(['très']),
  de: new Set(['sehr']),
  nl: new Set(['zeer']),
  nb: new Set(['veldig']),
  sv: new Set(['väldigt']),
};

/** The class the analysers name an adjective-or-adverb slot by; see SECTIONS_OF_CLASS in sense-fit.ts. */
export const AFTER_DEGREE_WORD = 'adjective or adverb';

/**
 * Articles that only ever come before a noun (or an adjective before one): the word after one is read as a noun. "Una
 * gran cantidad de retratos" is "amount", not the slang adverb "a hell of a lot" that the translation's "a lot" matched
 * (Ane's Practice card, 10 Dec 2026). Articles that are also pronouns before a verb are not listed: Spanish la, lo, los,
 * las ("la vi", I saw her), and al and del, which also come before a verb ("al ver"); French le, la, les, Italian lo, la, le, gli, Portuguese o, a, os, as, Dutch het.
 */
const ARTICLES: Record<string, ReadonlySet<string>> = {
  en: new Set(['a', 'an', 'the']),
  es: new Set(['un', 'una', 'unos', 'unas', 'el']),
  fr: new Set(['un', 'une', 'des', 'du', 'au', 'aux']),
  it: new Set(['un', 'uno', 'una', 'il', 'del', 'dello', 'della', 'dei', 'degli', 'delle', 'al', 'allo', 'alla', 'ai', 'agli', 'alle']),
  pt: new Set(['um', 'uma', 'uns', 'umas']),
  de: new Set(['ein', 'eine', 'einen', 'einem', 'eines']),
  nl: new Set(['een']),
  // Norwegian Bokmål (en, ei, et; én and ett as the number one) and the Nynorsk ein, eit: "en dør" is a door, not
  // "dies" (dø), which "dør" alone usually is.
  nb: new Set(['en', 'ei', 'et', 'én', 'ett', 'ein', 'eit']),
};

/**
 * Adjectives that usually stand between an article and its noun ("una gran cantidad", "un bon moment"): the word after
 * article and adjective is read as a noun too. Only short, common ones, which do not end a noun phrase on their own.
 */
const BEFORE_NOUN: Record<string, ReadonlySet<string>> = {
  es: new Set(['gran', 'buen', 'buena', 'mal', 'mala', 'mejor', 'peor', 'primer', 'primera', 'tercer', 'último', 'última', 'mismo', 'misma', 'pequeño', 'pequeña', 'nuevo', 'nueva', 'viejo', 'vieja', 'enorme', 'verdadero', 'verdadera']),
  fr: new Set(['grand', 'grande', 'petit', 'petite', 'bon', 'bonne', 'beau', 'belle', 'nouveau', 'nouvelle', 'vieux', 'vieille', 'autre', 'même', 'premier', 'première', 'jeune', 'gros', 'grosse', 'mauvais', 'mauvaise']),
  it: new Set(['gran', 'grande', 'bel', 'bella', 'buon', 'buona', 'piccolo', 'piccola', 'nuovo', 'nuova', 'vecchio', 'vecchia', 'primo', 'prima', 'altro', 'altra', 'stesso', 'stessa']),
  pt: new Set(['grande', 'bom', 'boa', 'mau', 'má', 'pequeno', 'pequena', 'novo', 'nova', 'velho', 'velha', 'primeiro', 'primeira', 'outro', 'outra', 'mesmo', 'mesma']),
  nb: new Set(['liten', 'lita', 'lite', 'stor', 'stort', 'gammel', 'gammelt', 'ny', 'nytt', 'god', 'godt', 'fin', 'fint', 'annen', 'annet', 'ung', 'ungt', 'eneste']),
};

/**
 * Articles that are also pronouns before a verb (see ARTICLES): the word after one is a noun unless it can be a verb
 * ("los pedidos", the orders; "los pidió", he asked for them). The caller knows whether the word can be one.
 */
const ARTICLES_OR_PRONOUNS: Record<string, ReadonlySet<string>> = {
  es: new Set(['la', 'las', 'los', 'al', 'del']),
  fr: new Set(['le', 'la', 'les']),
  it: new Set(['lo', 'la', 'le', 'gli']),
  pt: new Set(['o', 'a', 'os', 'as']),
  nl: new Set(['het']),
};

/** Whether the word right before (the sentence's text before the word) is an article that may also be a pronoun. */
export function afterArticleOrPronoun(before: string, lang: string): boolean {
  if (!/\p{L}\s+$/u.test(before)) return false;
  const last = before.toLowerCase().match(/\p{L}+/gu)?.at(-1);
  return last !== undefined && (ARTICLES_OR_PRONOUNS[lang.split('-')[0] ?? '']?.has(last) ?? false);
}

/** The class the analysers name a noun by; see SECTIONS_OF_CLASS in sense-fit.ts. */
export const AFTER_ARTICLE = 'noun';

/** The class the analysers name a verb by; see SECTIONS_OF_CLASS in sense-fit.ts. */
export const BEFORE_INFINITIVE = 'verb';

/**
 * Words after which comes a verb in the infinitive: the infinitive marker and the modal verbs. "Han vil også drikke"
 * (he wants to drink, too) is the verb drikke, not the noun "et drikke", a drink, that Wiktionary lists first (Ane, 11
 * Dec 2026); so is "for å drikke". Only languages whose infinitive marker is no other word (Swedish att and Danish at
 * are also "that").
 */
const INFINITIVE_BEFORE: Record<string, ReadonlySet<string>> = {
  nb: new Set(['å', 'vil', 'ville', 'skal', 'skulle', 'kan', 'kunne', 'må', 'måtte', 'bør', 'burde', 'tør', 'torde']),
};

/** Short adverbs that may stand between a modal verb and its infinitive ("vil også drikke", "kan ikke se"). */
const BETWEEN_MODAL_AND_VERB: Record<string, ReadonlySet<string>> = {
  nb: new Set(['også', 'ikke', 'aldri', 'bare', 'gjerne', 'alltid', 'nok', 'jo', 'vel', 'heller', 'kanskje', 'virkelig', 'ennå', 'likevel', 'snart']),
};

/** Whether the words before (the last two) put an infinitive next: a modal verb or å, perhaps with a short adverb after. */
function beforeInfinitive(last: string, second: string | undefined, lang: string): boolean {
  const markers = INFINITIVE_BEFORE[lang];
  if (!markers) return false;
  if (markers.has(last)) return true;
  return second !== undefined && markers.has(second) && second !== 'å' && (BETWEEN_MODAL_AND_VERB[lang]?.has(last) ?? false);
}

/**
 * The word's class from the word before it (the sentence's text before the word), when that says it; else undefined.
 * `grammarWord`: the word is one of the language's grammar words, which an article does not make a noun ("una de las":
 * de, whose dictionary lists the letter D as a noun).
 */
export function classFromWordBefore(before: string, lang: string, grammarWord = false): string | undefined {
  const words = (before.toLowerCase().match(/\p{L}+/gu) ?? []).slice(-2);
  if (!/\p{L}\s+$/u.test(before)) return undefined;
  const last = words[words.length - 1];
  const second = words.length === 2 ? words[0] : undefined;
  if (last && DEGREE_WORDS[lang]?.has(last)) return AFTER_DEGREE_WORD;
  if (!grammarWord && last && beforeInfinitive(last, second, lang)) return BEFORE_INFINITIVE;
  const articles = ARTICLES[lang];
  if (!articles || !last || grammarWord) return undefined;
  if (articles.has(last)) return AFTER_ARTICLE;
  return second && articles.has(second) && BEFORE_NOUN[lang]?.has(last) ? AFTER_ARTICLE : undefined;
}
