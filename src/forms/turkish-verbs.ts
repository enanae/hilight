/**
 * Turkish verbs take long chains of endings (edilmiştir: et + passive + evidential + "is"), more than any table of
 * forms lists: Turkish's table keeps only spellings ranked in wordfreq (tools/build-forms.py), and on news text most
 * verb forms were then saved as printed ("edildi", "olmuştur", "inanılmaz"; the readiness check, 14 Dec 2026). A
 * spelling the table does not know is read as a verb where a verb's stem starts it and the rest is a verb's endings:
 * its dictionary form, the infinitive (-mak or -mek, by the stem's last vowel), is the one the table holds.
 */
import { NOUN_ENDING_CHAIN } from './turkish-nouns';

/** Voice (passive -il/-in, causative -dir/-t, reciprocal -iş), as Turkish harmony writes it. */
const VOICE = '(?:[ıiuü]?l|[ıiuü]?n|[dt][ıiuü]r|t|[ıiuü]ş)*';
/** Negation -me/-ma, the -m of -miyor, or cannot -eme/-ama (edilemedi, ulaşılamadı). */
const NEGATION = '(?:y?[ae]m[ae]|m[ae]|m(?=[ıiuü]yor))?';
/**
 * The ending that makes a verb a verb: past -di, evidential -miş, present -iyor, future -ecek, aorist -ir/-ar/-maz,
 * necessity -meli, conditional -se, infinitive and verbal noun -mek/-me, participles -en/-dik/-ecek, converbs
 * -erek/-ip/-ince/-meden, ability -ebil. Version 2.5.0 let anything follow it (RARER_VERB_ENDINGS).
 */
const ENDING =
  '(?:[dt][ıiuü]|m[ıiuü]ş|[ıiuü]?yor|y?[ae]c[ae][kğ]|[ae]r|[ıiuü]r|m[ae]z|m[ae]l[ıi]|s[ae]|m[ae]k|m[ae]|y?[ae]n|[dt][ıiuü][kğ]|y?[ae]r[ae]k|y?[ıiuü]p|y?[ıiuü]nc[ae]|m[ae]d[ae]n|y?[ae]b[ıi]l)';
const VERB_ENDINGS_THEN_ANYTHING = new RegExp(`^${VOICE}${NEGATION}${ENDING}`, 'u');

/** Can: -ebil, before the ending (görebildi). */
const CAN = '(?:y?[ae]b[ıi]l)?';
/** The endings a sentence's verb has: past, evidential, present, future, aorist, necessity, conditional. */
const SENTENCE_ENDING = '(?:[dt][ıiuü]|m[ıiuü]ş|[ıiuü]?yor|y?[ae]c[ae][kğ]|[ae]r|[ıiuü]r|m[ae]z|m[ae]l[ıi]|s[ae])';
/** "Was, if, it seems, is, while" after such an ending (gidiyordu, giderse, giderken). */
const WAS = '(?:y?[dt][ıiuü]r?|y?m[ıiuü]ş|y?s[ae]|y?ken)?';
/** Who does it: "I, you, we, they" (gittim, gidiyorsunuz, gitmişler). */
const PERSON = '(?:l[ae]r|y?[ıiuü]m|s[ıiuü]n(?:[ıiuü]z|l[ae]r)?|y?[ıiuü]z|n[ıiuü]z|m|n|k)?';
/**
 * The endings that make a noun or adjective of a verb, which then takes a noun's endings (gelenlerin, yaptığını,
 * gelinceye). Not -iş: most such words have a meaning of their own in the dictionary (yürüyüş, a walk).
 */
const NOUN_OF_VERB = '(?:y?[ae]n|[dt][ıiuü][kğ]|y?[ae]c[ae][kğ]|m[ae][kğ]?|m[ıiuü]ş|y?[ıiuü]nc[ae])';
/** Endings nothing follows: "by doing, and, without" (giderek, gidip, gitmeden). */
const LAST_ENDING = '(?:y?[ae]r[ae]k|y?[ıiuü]p|m[ae]d[ae]n)';
/** What Turkish makes another word with: "-ness", "with", "without", "who does it", "of" (gelişmişlik, tutarsız). */
export const WORD_MAKING = '(?:l[ıiuü][kğg]?|s[ıiuü]z|c[ıiuü]|s[ae]l)';
/** "Doing" as a noun, "who does it", "not doing", "since" (uyanış, hızlandırıcı, durmaksızın, görmeyeli). */
const RARER_NOUN_OF_VERB = '(?:y?[ıiuü](?:ş|c[ıiuü])|m[ae]ks[ıi]z[ıi]n|m[ae]y[ae]l[ıi])';
/** "As if doing" (görmüşçesine, durmamacasına). */
const AS_IF = '(?:[ae]r|[ıiuü]r|m[ae]z|m[ıiuü]ş|yormuş|m[ae])[cç][ae]s[ıi]n[ae]';
/** Cannot (değiştirilemez). */
const CANNOT = 'y?[ae]m[ae]z';
/** "Do it", "let us", "let me", "may they" (çalıştırın, bitirelim). */
const COMMAND = '(?:y?[ıiuü]n(?:[ıiuü]z)?|y?[ae]l[ıi]m|y?[ae]y[ıi]m|s[ıiuü]n(?:l[ae]r)?)';
/** The question word written onto the verb, as many do online (biliyormusun). */
const QUESTION = '(?:m[ıiuü](?:y?[ıiuü][mz]|s[ıiuü]n(?:[ıiuü]z)?|d[ıiuü]r)?)?';
/**
 * The rarer ends of a verb form, and those written without ı and ğ (oldugunu). What is left of the word must be such an
 * end, or the word is no verb form: Atlantik is no at + "lantik", vertigo no ver + "tigo".
 */
const RARER_VERB_ENDINGS = new RegExp(
  `^${VOICE}${NEGATION}${CAN}(?:${COMMAND}|${AS_IF}|${LAST_ENDING}|(?:${SENTENCE_ENDING}|${CANNOT}|${NOUN_OF_VERB}|${RARER_NOUN_OF_VERB}|[dt][ıiuü]g|m[ae]k)${WORD_MAKING}*${NOUN_ENDING_CHAIN}${QUESTION})$`,
  'u',
);
const VERB_ENDINGS_TO_THE_END = new RegExp(
  `^${VOICE}${NEGATION}${CAN}(?:${SENTENCE_ENDING}(?:l[ae]r)?${WAS}${PERSON}${WAS}|${NOUN_OF_VERB}${NOUN_ENDING_CHAIN}|${LAST_ENDING})$`,
  'u',
);

/** The fewest letters of a verb stem; shorter ones are only these common verbs (emsalsiz is no form of emmek). */
const SHORTEST_STEM = 3;
const SHORT_STEMS = new Set(['et', 'ed', 'ol', 'de', 'di', 'ye', 'yi', 'al', 'aç', 'at', 'ek', 'iç', 'öl', 'uy']);
/** Common verbs as short as these, but too often the beginning of another word (intizamlı "tidy") unless all the rest is a verb's. */
const SHORT_STEMS_TO_THE_END = new Set(['ak', 'as', 'aş', 'ez', 'in', 'ör', 'öt', 'uç', 'üz']);
/**
 * Postpositions and words of "not" that look like verb forms (kadar is no katmak, üzere no üzmek, değil no değmek).
 * Görerek "by seeing" and görecek "will see" do begin with a verb's stem.
 */
const NOT_VERBS = /^(?:kadar|üzer[ei]|üzerl|dair|göre(?=$|ydi|ymiş|ce(?![kğ]))|rağmen|karşın|değil)/u;
const BACK_VOWELS = /[aıou](?=[^aıoueiöü]*$)/u;

/**
 * Whether the endings go with the stem as Turkish writes them: a, ı, o, u after a back vowel, e, i, ö, ü after a front
 * one. Partideki "in the party" is no par + ti, Versailles no ver + sa. The o of -yor stands after either.
 */
function inHarmony(printed: string, endings: string): boolean {
  const vowel = /^[^aıoueiöü]*([aıoueiöü])/u.exec(endings.replace(/yor.*$/u, ''))?.[1];
  if (vowel === undefined || !/[aıoueiöü]/u.test(printed)) return true;
  return BACK_VOWELS.test(printed) === BACK_VOWELS.test(vowel);
}

/** The infinitive of a stem: -mak after a back vowel (olmak), -mek after a front one (etmek). */
export const turkishInfinitive = (stem: string) => `${stem}${BACK_VOWELS.test(stem) ? 'mak' : 'mek'}`;

/**
 * A stem as the dictionary writes it: a d or ğ before a vowel ending was a t or k there (ediyor: et, gideceğ: git). The
 * d of "they did" is none of these (yokladılar: yokla + dılar, no form of yoklat "to have checked").
 */
function stemsOf(printed: string, endings: string): string[] {
  const last = printed.at(-1);
  if (last === 'd' && /^[ıiuü]l[ae]r$/u.test(endings)) return [];
  const softened = last === 'd' ? `${printed.slice(0, -1)}t` : last === 'ğ' ? `${printed.slice(0, -1)}k` : null;
  // -iyor takes the place of a stem's last vowel (ilerliyor: ilerle, anlıyor: anla).
  const lostVowel = /^[ıiuü]yor/u.test(endings) ? [`${printed}e`, `${printed}a`] : [];
  return [printed, ...(softened ? [softened] : []), ...lostVowel];
}

/** What version 2.5.0 took for no verb: every word that starts with göre too (görebilir "can see"). */
const NOT_VERBS_IN_2_5 = /^(?:kadar|üzere|dair|göre|rağmen|karşın|değil)/u;

/** How a verb is read: only where all the rest is a verb's endings, or from the start; and whether as version 2.5.0 did. */
interface ReadVerb {
  toTheEnd?: boolean;
  asIn2_5?: boolean;
}

/**
 * The infinitive of the verb a Turkish spelling is a form of, read from its endings, or null. `isVerb` says whether a
 * spelling is a verb's infinitive the language knows (the table of forms lists it as its own dictionary form). With
 * `toTheEnd`, only a word whose every ending is a verb's: dallarla "with branches" is no dal + ar + "la", and a noun's
 * endings are tried before such a word is taken for a verb with an ending this list lacks.
 */
export function turkishVerb(spelling: string, isVerb: (infinitive: string) => boolean, { toTheEnd = false, asIn2_5 = false }: ReadVerb = {}): string | null {
  const rarerEndings = asIn2_5 ? VERB_ENDINGS_THEN_ANYTHING : RARER_VERB_ENDINGS;
  const verbEndings = toTheEnd ? VERB_ENDINGS_TO_THE_END : rarerEndings;
  const readsShortStems = toTheEnd && !asIn2_5;
  if ((asIn2_5 ? NOT_VERBS_IN_2_5 : NOT_VERBS).test(spelling)) return null;
  for (let end = spelling.length - 1; end >= 2; end--) {
    const endings = spelling.slice(end);
    if (!verbEndings.test(endings)) continue;
    const printed = spelling.slice(0, end);
    if (printed.length < SHORTEST_STEM && !SHORT_STEMS.has(printed) && !(readsShortStems && SHORT_STEMS_TO_THE_END.has(printed))) continue;
    if (!inHarmony(printed, endings)) continue;
    for (const stem of stemsOf(printed, endings)) {
      const verb = turkishInfinitive(stem);
      if (isVerb(verb)) return verb;
    }
  }
  return null;
}
