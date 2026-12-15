/**
 * Turkish verbs take long chains of endings (edilmiştir: et + passive + evidential + "is"), more than any table of
 * forms lists: Turkish's table keeps only spellings ranked in wordfreq (tools/build-forms.py), and on news text most
 * verb forms were then saved as printed ("edildi", "olmuştur", "inanılmaz"; the readiness check, 14 Dec 2026). A
 * spelling the table does not know is read as a verb where a verb's stem starts it and the rest is a verb's endings:
 * its dictionary form, the infinitive (-mak or -mek, by the stem's last vowel), is the one the table holds.
 */

/** Voice (passive -il/-in, causative -dir/-t, reciprocal -iş), as Turkish harmony writes it. */
const VOICE = '(?:[ıiuü]?l|[ıiuü]?n|[dt][ıiuü]r|t|[ıiuü]ş)*';
/** Negation -me/-ma, the -m of -miyor, or cannot -eme/-ama (edilemedi, ulaşılamadı). */
const NEGATION = '(?:y?[ae]m[ae]|m[ae]|m(?=[ıiuü]yor))?';
/**
 * The ending that makes a verb a verb: past -di, evidential -miş, present -iyor, future -ecek, aorist -ir/-ar/-maz,
 * necessity -meli, conditional -se, infinitive and verbal noun -mek/-me, participles -en/-dik/-ecek, converbs
 * -erek/-ip/-ince/-meden, ability -ebil. Anything may follow it (person, case, -dir).
 */
const ENDING =
  '(?:[dt][ıiuü]|m[ıiuü]ş|[ıiuü]?yor|y?[ae]c[ae][kğ]|[ae]r|[ıiuü]r|m[ae]z|m[ae]l[ıi]|s[ae]|m[ae]k|m[ae]|y?[ae]n|[dt][ıiuü][kğ]|y?[ae]r[ae]k|y?[ıiuü]p|y?[ıiuü]nc[ae]|m[ae]d[ae]n|y?[ae]b[ıi]l)';
const VERB_ENDINGS = new RegExp(`^${VOICE}${NEGATION}${ENDING}`, 'u');

/** The fewest letters of a verb stem; shorter ones are only these common verbs (emsalsiz is no form of emmek). */
const SHORTEST_STEM = 3;
const SHORT_STEMS = new Set(['et', 'ed', 'ol', 'de', 'di', 'ye', 'yi', 'al', 'aç', 'at', 'ek', 'iç', 'öl', 'uy']);
/** Postpositions and words of "not" that look like verb forms (kadar is no katmak, üzere no üzmek, değil no değmek). */
const NOT_VERBS = /^(?:kadar|üzere|dair|göre|rağmen|karşın|değil)/u;
const BACK_VOWELS = /[aıou](?=[^aıoueiöü]*$)/u;

/** The infinitive of a stem: -mak after a back vowel (olmak), -mek after a front one (etmek). */
const infinitive = (stem: string) => `${stem}${BACK_VOWELS.test(stem) ? 'mak' : 'mek'}`;

/** A stem as the dictionary writes it: a d or ğ before a vowel ending was a t or k there (ediyor: et, gideceğ: git). */
function stemsOf(printed: string, endings: string): string[] {
  const last = printed.at(-1);
  const softened = last === 'd' ? `${printed.slice(0, -1)}t` : last === 'ğ' ? `${printed.slice(0, -1)}k` : null;
  // -iyor takes the place of a stem's last vowel (ilerliyor: ilerle, anlıyor: anla).
  const lostVowel = /^[ıiuü]yor/u.test(endings) ? [`${printed}e`, `${printed}a`] : [];
  return [printed, ...(softened ? [softened] : []), ...lostVowel];
}

/**
 * The infinitive of the verb a Turkish spelling is a form of, read from its endings, or null. `isVerb` says whether a
 * spelling is a verb's infinitive the language knows (the table of forms lists it as its own dictionary form).
 */
export function turkishVerb(spelling: string, isVerb: (infinitive: string) => boolean): string | null {
  if (NOT_VERBS.test(spelling)) return null;
  for (let end = spelling.length - 1; end >= 2; end--) {
    const endings = spelling.slice(end);
    if (!VERB_ENDINGS.test(endings)) continue;
    const printed = spelling.slice(0, end);
    if (printed.length < SHORTEST_STEM && !SHORT_STEMS.has(printed)) continue;
    for (const stem of stemsOf(printed, endings)) {
      const verb = infinitive(stem);
      if (isVerb(verb)) return verb;
    }
  }
  return null;
}
