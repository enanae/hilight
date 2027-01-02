/**
 * What a verb's form adds to its dictionary form, in a few plain English words, for the word panel's row under the line
 * (word panel family round, 17 Dec 2026): "vivía" is "was doing, used to do (imperfect)", as Japanese 寝ている says
 * "〜ている is doing" (japanese-endings.ts). Study 2C: first for 12 of 17 simulated readers; today's panel, which named
 * only "vivir", was last for 10. The meaning comes first and the grammar book's name last, in brackets.
 *
 * Found from the form table's card that holds the form (paradigm-layout.ts, more-layouts.ts), whose titles and row
 * names are English in every language: first by the row where a card lists several forms of one kind ("Passive",
 * "past"), then by the row's own name ("past participle"), then by the card's title ("Imperfect"). The present says
 * nothing a reader must work out, so it has no row; nor has a form this file leaves out. Japanese and Korean have an
 * endings row of their own, which wins over this one.
 */
import type { FoundCard } from './paradigm-layout';
import { primaryLanguage } from '../text/word-key';

/** By the card's title, without its brackets ("Habitual (-ir)" is "habitual"). */
const BY_CARD: Record<string, string> = {
  past: 'did',
  'simple past': 'did',
  preterite: 'did, once and finished',
  perfective: 'did, once and finished',
  'reported past': 'did, so they say',
  pluperfect: 'had done',
  imperfect: 'was doing, used to do',
  habitual: 'does, as a habit',
  future: 'will do',
  conditional: 'would do',
  subjunctive: 'may do, should do',
  'present subjunctive': 'does, after a wish, a doubt or an order',
  'imperfect subjunctive': 'did, after a wish or an “if”',
  'future subjunctive': 'does, after a “when” or “if” about the future',
  'subjunctive ii': 'would do; were, after an “if”',
  imperative: 'an order: do it!',
  must: 'must do',
  if: 'if it does',
  let: 'let it do',
  'present, not': 'does not',
  'past, not': 'did not',
  'future, not': 'will not do',
  'habitual, not': 'does not, as a habit',
};

/** By the row's name, without its brackets ("past participle (har …)" is "past participle"). */
const BY_PLACE: Record<string, string> = {
  gerund: 'doing',
  '-ing form': 'doing',
  'present participle': 'doing',
  'past participle': 'done',
  supine: 'done',
  past: 'did',
  imperative: 'an order: do it!',
  passive: 'is done',
};

/**
 * By card and row, where the row's name alone would say the wrong thing: "past" on the Passive card is "was done". An
 * empty name adds no grammar word.
 */
const BY_CARD_AND_PLACE: Record<string, [meaning: string, name: string]> = {
  // Hindi (25 Dec 2026): a verb's bare stem stands before another verb far more often than as an order (बन गया "became"),
  // and the form for तुम is an order far more often than a wish (जाओ "go!").
  'imperative|तू': ['plain form: used before a helping verb, as in बन गया (became), or as an order (do it!)', ''],
  'subjunctive|तुम': ['an order: do it!', 'imperative'],
  'passive|infinitive': ['be done', 'passive'],
  'passive|present': ['is done', 'passive'],
  'passive|past': ['was done', 'past passive'],
  'passive|supine': ['been done', 'passive supine'],
  // Finnish valittiin "was chosen", on the card "Past".
  'past|passive': ['was done', 'past passive'],
  'participles|active present': ['who is doing', 'present active participle'],
  'participles|active past': ['who did', 'past active participle'],
  'participles|passive present': ['being done', 'present passive participle'],
  'participles|passive past': ['done', 'past passive participle'],
  'participles|active': ['who is doing', 'active participle'],
  'participles|passive': ['done', 'passive participle'],
  'participles|adverbial, present': ['while doing', 'adverbial participle'],
  'participles|adverbial, past': ['having done', 'adverbial participle'],
  'adverbial participles|present': ['while doing', 'adverbial participle'],
  'adverbial participles|past': ['having done', 'adverbial participle'],
};

/**
 * Finnish place cases by name (Ane, 18 Dec 2026: the panel named the endings of Korean and Japanese words, not of
 * Finnish ones): talossa is "in" a house. Only the cases whose English is a plain preposition; the nominative,
 * genitive and partitive say nothing a few words can.
 */
const BY_CASE: Record<string, string> = {
  inessive: 'in',
  elative: 'out of, from',
  illative: 'into',
  adessive: 'on, at',
  ablative: 'off, from',
  allative: 'onto, to',
  essive: 'as',
  translative: 'becoming',
};

/** A case card's place, "plural inessive (in)": what the case adds, and "more than one" for a plural. */
function caseMeaning(place: string): string | null {
  const match = /^(singular|plural) (\w+)/u.exec(place);
  const meaning = match && BY_CASE[match[2]!];
  if (!meaning) return null;
  return match[1] === 'plural' ? `${meaning}, more than one (${match[2]} plural)` : `${meaning} (${match[2]})`;
}

/**
 * Finnish forms (by card and row) that follow ei "not" far more often than they are what the table calls them:
 * "ei ehdi" was "an order: do it!" and "ei soinut" was "who did" (26 Dec 2026).
 */
const FINNISH_AFTER_NOT: Record<string, string> = {
  'imperative|sinä': 'plain form: used after en, et or ei (does not), or as an order (do it!)',
  'participles|active past': 'did: used after en, et or ei (did not) and after olen (have done); also “who did”',
};

/** "Reported past (-miş)" as "reported past"; "Past, masculine" as "past" (but "Past, not" stays whole). */
const bare = (text: string) => text.toLowerCase().replace(/\s*\([^)]*\)/gu, '').trim();
const titleKey = (title: string) => (BY_CARD[bare(title)] ? bare(title) : bare(title).replace(/,.*$/u, ''));

/** As grammars write them: "imperfect", "subjunctive II". */
const named = (name: string) => name.replace(/\b(i+)\b/g, (numeral) => numeral.toUpperCase());

/**
 * Arabic persons in English, by the pronoun the table names the row with (more-layouts.ts ARABIC_PERSONS), those a
 * book's text has most first: a form several persons share is named in this order.
 */
const ARABIC_PERSONS: Record<string, string> = {
  'هو': 'he',
  'هي': 'she',
  'هم': 'they, men',
  'هنّ': 'they, women',
  'هما (masculine)': 'the two of them, men',
  'هما (feminine)': 'the two of them, women',
  'أنا': 'I',
  'نحن': 'we',
  'أنتَ': 'you, a man',
  'أنتِ': 'you, a woman',
  'أنتما': 'you two',
  'أنتم': 'you all, men',
  'أنتنّ': 'you all, women',
};
const PERSONS_IN_ORDER = Object.values(ARABIC_PERSONS);

/** Two persons told apart by gender alone, and the word for both. */
const EITHER_GENDER: readonly (readonly [man: string, woman: string, both: string])[] = [
  ['you, a man', 'you, a woman', 'you'],
  ['the two of them, men', 'the two of them, women', 'the two of them'],
];

/** The persons a form stands for, as one: "she, I or you" for رفضت, written without vowels. Null when a place is no person's. */
function arabicPersons(places: readonly string[]): string | null {
  let persons = places.map((place) => ARABIC_PERSONS[place]);
  if (!persons.every((person) => person !== undefined)) return null;
  persons.sort((a, b) => PERSONS_IN_ORDER.indexOf(a!) - PERSONS_IN_ORDER.indexOf(b!));
  for (const [man, woman, both] of EITHER_GENDER) {
    if (persons.includes(man) && persons.includes(woman)) persons = persons.flatMap((person) => (person === man ? [both] : person === woman ? [] : [person]));
  }
  return persons.length < 2 ? (persons[0] ?? null) : `${persons.slice(0, -1).join(', ')} or ${persons.at(-1)}`;
}

/** Arabic forms with no person: the participles, the verbal noun and the passive (more-layouts.ts "Other forms"). */
const ARABIC_OTHER: Record<string, string> = {
  'active participle': 'doing, who does (active participle)',
  'passive participle': 'done (passive participle)',
  'verbal noun': 'the act of doing it (verbal noun)',
  'passive, past': 'was done (passive)',
  'passive, present': 'is done (passive)',
};

/**
 * What an Arabic form adds (Ane, 18 Dec 2026: أَقْرَأُ should say "I", مَشْغُولَتَانِ "two" and "feminine"): a verb's
 * person and tense ("I (present)"), a noun's or adjective's number and gender ("two, feminine (dual)"). The
 * article ال and the joined words are pieces of their own (arabic-pieces.ts). Null for the plain singular.
 */
function arabicMeaning(found: FoundCard): string | null {
  const title = found.card.title.toLowerCase();
  const person = arabicPersons(found.place.split(' | '));
  if (person) {
    // The person alone, with the tense in brackets: the row may already say "will" (سَـ) before it.
    const tense = title === 'past' ? 'past' : title === 'present' ? 'present' : title.includes('subjunctive') ? 'after أن or لن' : title.includes('jussive') ? 'after لم' : null;
    if (tense) return `${person} (${tense})`;
    return title === 'commands' ? `an order to ${person}: do it!` : null;
  }
  const other = ARABIC_OTHER[bare(found.place.split(' | ')[0]!)];
  if (other) return other;
  // Nouns and adjectives: "feminine two", "the … (ال) more than two", "two, feminine".
  const place = found.place.toLowerCase();
  const feminine = /\bfeminine\b/u.test(place);
  const plural = place.includes('more than two');
  const two = !plural && /\btwo\b/u.test(place);
  if (two) return feminine ? 'two, feminine (dual)' : 'two (dual)';
  if (plural) return feminine ? 'more than two, feminine (plural)' : 'more than two (plural)';
  return feminine ? 'feminine' : null;
}

/**
 * The row's words for the form `found` holds: "was doing, used to do (imperfect)"; null where it adds nothing to say.
 * `language`: the book's, for the languages whose tables name their rows in their own way (Arabic).
 */
export function formMeaning(found: FoundCard, language = ''): string | null {
  if (primaryLanguage(language) === 'ar') return arabicMeaning(found);
  if (bare(found.card.title) === 'cases') return caseMeaning(found.place);
  const place = bare(found.place);
  const cardAndPlace = `${bare(found.card.title)}|${place}`;
  if (primaryLanguage(language) === 'fi' && FINNISH_AFTER_NOT[cardAndPlace]) return FINNISH_AFTER_NOT[cardAndPlace]!;
  const byBoth = BY_CARD_AND_PLACE[cardAndPlace];
  if (byBoth) return byBoth[1] ? `${byBoth[0]} (${byBoth[1]})` : byBoth[0];
  if (BY_PLACE[place]) return `${BY_PLACE[place]} (${place})`;
  const title = titleKey(found.card.title);
  const meaning = BY_CARD[title];
  if (!meaning) return null;
  // "must do", not "must do (must)": the meaning already says the card's name. "Past, not" is named "past".
  const name = title.replace(/, not$/u, '');
  return meaning.includes(name) ? meaning : `${meaning} (${named(name)})`;
}

/**
 * Verbs whose past forms speak of now, so that no row says "did": Arabic لَيْسَ "is not" has only the past's forms
 * (لَيْسَتْ "she is not"). Hand check of modern Arabic pages, 18 Dec 2026: ليست was "did (past)".
 */
const PAST_IS_NOW: Record<string, ReadonlySet<string>> = { ar: new Set(['ليس']) };

/** Whether the forms of `lemma` in `lang` say nothing about time (PAST_IS_NOW). */
export function formSaysNoTime(lang: string, lemma: string): boolean {
  return PAST_IS_NOW[lang]?.has(lemma.replace(/[\u064B-\u0652\u0670]/gu, '')) ?? false;
}
