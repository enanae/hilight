/**
 * Other forms of a word to look up when the dictionary has no entry for the
 * form found in the text: per language, most likely first.
 */
import { turkishForms } from './turkish-endings';
import { ARABIC_MARKS, primaryLanguage } from '../text/word-key';
import { analysedHead } from '../text/tokenizer';
import { koreanForms } from './korean-particles';
import { tableForm } from '../forms/registry';
import type { DictionaryEntry } from '../types';

const MIN_ARABIC_LETTERS = 2;
/** The fewest letters a stem keeps once a particle, a joined pronoun or an ending is taken off: Arabic roots have three. */
const MIN_ARABIC_STEM = 3;

/** The conjunctions و and ف written onto the word. */
const ARABIC_CONJUNCTION = /^[وف]/;
/** A first و or ف and the marks printed on it. */
const FIRST_WAW_OR_FA = /^[وف]([\u064B-\u0652\u0670]*)/u;
/** The fatha: the conjunctions are always وَ and فَ. */
const FATHA = '\u064E';

/**
 * The word without its marks and without a conjunction و or ف written onto it. A printed word shows whether its first
 * و or ف is one: the conjunctions carry a fatha (وَ, فَ), so one with another vowel is the word's own first letter
 * (R23 youssef-4: فِيلٌ "elephant" was looked up as يل, and Vocabulary's search for فيل found "يل"). An unvowelled
 * word cannot tell, and loses it.
 */
function withoutConjunction(word: string): string {
  const printed = word.normalize('NFC');
  const bare = printed.replace(ARABIC_MARKS, '');
  const first = FIRST_WAW_OR_FA.exec(printed);
  if (!first) return bare;
  const marks = first[1] ?? '';
  return marks === '' || marks.includes(FATHA) ? bare.replace(ARABIC_CONJUNCTION, '') : bare;
}
/** The article ال, alone or after one of the particles و ب ف ك; ل followed by ال is written لل. */
const ARABIC_ARTICLE = /^(?:[وبفك]?ال|لل)/;
/** A preposition written onto a word without the article (بِبُطْءٍ, لِنَفْسِي, كَطِفْلٍ), or the future's سَ before a verb's present (سَأَقْرَأُ). */
const ARABIC_PARTICLE = /^(?:[بلك]|س(?=[أاتين]))/;
/** Pronouns written onto the end of a word (أُخْتِي "my sister", شَعْرُهَا "her hair", أَجَابَتْهُ "she answered him"), longest first. */
const ARABIC_PRONOUNS = ['هما', 'كما', 'هم', 'هن', 'كم', 'كن', 'ها', 'نا', 'ني', 'ه', 'ك', 'ي'];
/**
 * Dual, plural and feminine endings, the past's "they" (بدأوا), and the alef of a written tanween
 * (سَعِيدًا), each with what the dictionary form ends in.
 */
const ARABIC_ENDINGS: [RegExp, string][] = [
  [/(?:تان|تين)$/, 'ة'],
  [/ات$/, 'ة'],
  [/(?:ان|ين|ون|وا)$/, ''],
  [/ة$/, ''],
  [/ا$/, ''],
];

const letters = (word: string) => [...word].length;

/** The feminine, dual and plural endings of an adjective in ـيّ (وحشية, وحشيات, وحشيتان, وحشيين), after its ي. */
const NISBA_ENDING = /ي(?:ة|ات|تان|تين|ين|ون)$/;

/** A word printed with a written tanween (شبهًا "a likeness"): no pronoun is ever joined to it, so its ـها is its own. */
const TANWEEN_END = /\u064Bا?$|ا\u064B$/u;

/** A word printed ending in a doubled ي (a shadda on it), as عَلَيَّ "on me" and إِلَيَّ "to me" are. */
const DOUBLED_YA_END = /ي[\u064B-\u0650\u0652]*\u0651[\u064B-\u0650\u0652]*$/u;

/**
 * The word without a joined pronoun, or the word. The stem may be two letters: أَنَّكِ is أَنَّ, مِنِّي is مِنْ.
 * Some last letters are written otherwise before a pronoun, so the stem is also given as the dictionary writes it:
 * - a feminine ending ة is written ت (صَدِيقَتِي), so a stem ending in ت is also given with ة;
 * - a final ء is written ئ or ؤ (زُمَلَائِي "my colleagues" is زملاء), so a stem ending in one is given with ء;
 * - a final ى is written ي (عَلَيْهِ is عَلَى with ـهِ), and with the pronoun ـي the two are one doubled ي (عَلَيَّ).
 */
function withoutPronoun(word: string, doubledYa = false): string[] {
  // The longest pronoun that leaves a stem: مِنِّي is مِنْ with ـي, not م with ـنِي.
  const pronoun = ARABIC_PRONOUNS.find((p) => word.endsWith(p) && letters(word) - letters(p) >= MIN_ARABIC_LETTERS);
  if (!pronoun) return [];
  const stem = word.slice(0, -pronoun.length);
  // ـني is "me" after a verb, but a word ending in ن with ـي "my" (لَكِنِّي) or a word of its own (ثَمَانِي "eight",
  // ثمان with its ي) ends the same: that reading goes first. A verb with "me" leaves no word without its ي (أعطن,
  // ساعدن), so it loses nothing (Arabic starter check, 18 Dec 2026: ثَمَانِي was read as ثَمَّ "to mend" with "me").
  if (pronoun === 'ني') return [word.slice(0, -1), ...withoutPronounStem(stem, pronoun, doubledYa)];
  return withoutPronounStem(stem, pronoun, doubledYa);
}

/**
 * A stem in ت is a noun in ة (وفاتها is وفاة "her death"), a word that ends in ت itself (صوتها is صوت "her voice") or a
 * verb's past (جعلتها "she made her"). The noun in ة goes first when it is a dictionary word and the stem is not one.
 */
function feminineFirst(stem: string): string[] {
  const noun = `${stem.slice(0, -1)}ة`;
  return tableForm('ar', noun) === noun && tableForm('ar', stem) !== stem ? [noun, stem] : [stem, noun];
}

/** A stem in ا is mostly a verb in ى (ارتداها is ارتدى "to wear" with ـها, not the dual ارتدا), unless the word in ا is one itself (عصاها "her stick"). */
function endingInYaFirst(stem: string): string[] {
  const inYa = `${stem.slice(0, -1)}ى`;
  return tableForm('ar', inYa) !== null && tableForm('ar', stem) !== stem ? [inYa, stem] : [stem];
}

/** The stem left once the pronoun is taken off, and the stem as the dictionary writes it (see withoutPronoun). */
function withoutPronounStem(stem: string, pronoun: string, doubledYa: boolean): string[] {
  if (stem.endsWith('ت')) return feminineFirst(stem);
  if (stem.endsWith('ا')) return endingInYaFirst(stem);
  if (/[ئؤ]$/u.test(stem)) return [`${stem.slice(0, -1)}ء`, stem];
  if (stem.endsWith('ي')) return [stem, `${stem.slice(0, -1)}ى`];
  // A printed doubled ي is the ى and the pronoun as one (عَلَيَّ): that form first, before a stem without it (عل).
  if (pronoun === 'ي') return doubledYa ? [`${stem}ى`, stem] : [stem, `${stem}ى`];
  return [stem];
}

/**
 * The one-letter preposition of a word that is only a preposition and a joined pronoun (لَهُمْ "for them", بِهَا
 * "with it", كَهُوَ is not written so): Wiktionary has the preposition under the letter's own page.
 */
function prepositionOnly(word: string): string[] {
  const [first = '', ...rest] = [...word];
  return /^[بل]$/.test(first) && ARABIC_PRONOUNS.includes(rest.join('')) ? [first] : [];
}

/** The word without its first dual, plural, feminine or past ending, or the word. */
function withoutEnding(word: string): string {
  for (const [ending, replacement] of ARABIC_ENDINGS) {
    const stem = word.replace(ending, replacement);
    if (stem !== word && letters(stem) >= MIN_ARABIC_STEM) return stem;
  }
  return word;
}

/** ـات is also the plural of many words without ـة: توترات "tensions" is توتر. Tried last: بلغات is ب + لغات, not بلغ. */
const withoutPluralAt = (word: string): string[] => (word.endsWith('ات') && letters(word) - 2 >= MIN_ARABIC_STEM ? [word.slice(0, -2)] : []);

/**
 * After ل "for" and the article, a word that begins with a ل of its own is written with two, not three: للغة is
 * ل + ال + لغة "for the language", not غة.
 */
const withOwnLam = (word: string): string[] => (word.startsWith('لل') ? [word.slice(1)] : []);

/** The word without the article, or else without a preposition or the future's س; the word when neither is there. */
function withoutFront(word: string): string {
  if (ARABIC_ARTICLE.test(word)) return word.replace(ARABIC_ARTICLE, '');
  const stem = word.replace(ARABIC_PARTICLE, '');
  return letters(stem) >= MIN_ARABIC_STEM ? stem : word;
}

/** The word, then its forms without a joined pronoun and without an ending, most likely first. */
function withoutBack(word: string, doubledYa = false, tanween = false): string[] {
  const forms = [word, ...(tanween ? [] : withoutPronoun(word, doubledYa))];
  const ended = withoutEnding(forms[forms.length - 1]!);
  return ended === forms[forms.length - 1] ? forms : [...forms, ended];
}

/**
 * The fewest letters of a stem whose first و or ف is taken for its own. A shorter one is more often "and" with a short
 * word: وكلهم is و + كلهم "and all of them", not وكل "to authorise".
 */
const MIN_OWN_FIRST_LETTER = 4;

/**
 * The word without its pronoun when the table of forms knows it with its first و or ف: وصوله is وصول "his arrival",
 * not و + صوله (new text, 24 Dec 2026). Not asked where the rest is a
 * word with the article: والتي is و + التي "and which", but والدها is والد "her father".
 */
const ownFirstLetter = (bare: string): string[] =>
  withoutPronoun(bare).filter((stem) => letters(stem) >= MIN_OWN_FIRST_LETTER && tableForm('ar', stem) !== null);

/**
 * Other forms of an Arabic word, most likely first: without its marks and a conjunction, then without what else is
 * written onto its end (a pronoun, then an ending), and then the same again without the article, a preposition or
 * the future's س at its front. A word in a book is often several of these at once (وَسَتَدْفَعِينَ, لِأَنَّهَا,
 * زَرَافَتَانِ), and Wiktionary has a page for the bare word and many of its inflections, rarely for the word with what
 * is written onto it (first-page check, 8 Dec 2026: 50 of the Arabic starter's first 230 words had no definition).
 * The end goes before the front: كَلاَمَهَا is كلام with ـها, not ك with لامها.
 */
function arabicForms(word: string): string[] {
  const doubledYa = DOUBLED_YA_END.test(word.normalize('NFC'));
  const tanween = TANWEEN_END.test(word.normalize('NFC'));
  const bare = word.replace(ARABIC_MARKS, '');
  const unjoined = withoutConjunction(word);
  const base = letters(unjoined) >= MIN_ARABIC_LETTERS ? unjoined : bare;
  const front = withoutFront(base);
  // A first و or ف the table of forms knows as the word's own letter goes before the word without it: فكرتي "my idea"
  // is فكرة, not ف + كرتي, a form of كرى "to dig" (hand check of modern Arabic pages, 18 Dec 2026).
  const own = base !== bare ? tableForm('ar', bare) : null;
  const ownBeforePronoun = base !== bare && !(ARABIC_ARTICLE.test(base) && tableForm('ar', base) !== null) ? ownFirstLetter(bare) : [];
  // A word with the article has no pronoun on its end: without the article it is most likely the word itself
  // (الياباني is ياباني "Japanese", not اليابان "Japan" with ـي), so that form comes before any end is taken off.
  const article = ARABIC_ARTICLE.test(base) ? [base, front, ...withOwnLam(base)] : [];
  // A first و with a fatha may still be the word's own when the word is an adjective in ـيّ with its feminine or plural
  // ending: وَحْشِيَّةٍ is وحشي "wild", not و "and" with حشية (Arabic starter check, 18 Dec 2026).
  const nisba = base !== bare && NISBA_ENDING.test(bare) ? [bare.replace(NISBA_ENDING, 'ي')] : [];
  const forms = [bare, ...(own ? [own] : []), ...ownBeforePronoun, ...nisba, ...article, ...withoutBack(base, doubledYa, tanween), ...(front === base ? [] : withoutBack(front, doubledYa, tanween))];
  forms.push(...[...forms].reverse().flatMap(withoutPluralAt).slice(0, 1));
  return [...[...new Set(forms)].filter((form) => letters(form) >= MIN_ARABIC_LETTERS), ...prepositionOnly(base)];
}

/**
 * Whether `form` is the Arabic word without the future's سَ (and a conjunction before it): the verb after سَ is in
 * the present and ends in -u, which tells it from a past written with the same letters (سَأَقْرَأُ, see arabic-vowels.ts).
 */
export function arabicAfterFuture(word: string, form: string): boolean {
  const unjoined = withoutConjunction(word);
  return /^س[أاتين]/.test(unjoined) && form === unjoined.slice(1);
}

/** A kind of word that names a verb, and one that names a pronoun or a name: never "adverb", "pronominal adjective". */
const VERB_KIND = /^verb$/iu;
const PRONOUN_OR_NAME = /^(?:pronoun|personal pronoun|proper noun)$/iu;

/**
 * Whether the entry of `form`, a shorter form of the unvowelled Arabic word, reads as the word with something written
 * onto it, where the word's own page is only a form of a verb (findAsAlone): لحسن is ل + حسن "good", الحظ the article
 * and حظ "luck". A preposition or the article written onto the front goes with a noun, an adjective or a particle such
 * as أنّ (بأنه), never with a verb, a name or a pronoun (but الأنا, "the ego"): كانت is "she was", not ك + انت "like you". Only a pronoun or a particle
 * is taken from a word with a pronoun on its end alone (أناك, "your ego", is أنا with ـك): كتبنا is "we wrote" as often
 * as "our books". A conjunction is never taken off for this: فتحت is "she opened", not ف + تحت "and under".
 */
export function arabicJoinedReading(word: string, form: string, entry: DictionaryEntry): boolean {
  const bare = word.replace(ARABIC_MARKS, '');
  const kinds = entry.definitions.filter((d) => !d.formOf || !VERB_KIND.test(d.partOfSpeech)).map((d) => d.partOfSpeech);
  // The form may end otherwise than in the word: فكرتي is فكرة with ـي.
  const at = bare.includes(form) ? bare.indexOf(form) : bare.indexOf(form.slice(0, -1));
  if (at < 0) return false;
  if (at === 0) {
    // دورا is "a role" written with the ending -an, not "they two turned" (counted in modern text, 23 Dec 2026).
    const withAn = bare === `${form}ا`;
    return kinds.some((kind) => /pronoun|particle|preposition|conjunction/iu.test(kind) || (withAn && !VERB_KIND.test(kind) && !PRONOUN_OR_NAME.test(kind)));
  }
  const front = bare.slice(0, at);
  if (!ARABIC_FRONT.test(front)) return false;
  // The article goes with a pronoun made a noun: الأنا is "the ego".
  return kinds.some((kind) => !VERB_KIND.test(kind) && (!PRONOUN_OR_NAME.test(kind) || (/ال$/u.test(front) && /pronoun/iu.test(kind))));
}

/** What may be written onto the front of an Arabic word, without a conjunction: the article, or one of ب ل ك. */
const ARABIC_FRONT = /^(?:[بلك]?ال|لل|[بلك])$/u;

/**
 * Whether `form` is the Arabic word without ـي "my" (and what is written onto its front): أُمِّي is أم, جَدَّتِي is
 * جدة. "My" is written onto nouns and prepositions only, so the form's page is read without its verbs.
 */
export function arabicWithMy(word: string, form: string): boolean {
  const unjoined = withoutConjunction(word);
  return [unjoined, withoutFront(unjoined)].some((base) => {
    if (!base.endsWith('ي')) return false;
    const stem = base.slice(0, -1);
    return form === stem || (stem.endsWith('ت') && form === `${stem.slice(0, -1)}ة`) || form === `${stem}ى`;
  });
}

/** The word with its first letter in upper case: German nouns are written so, and Wiktionary's page names are case-sensitive. */
function capitalised(word: string): string[] {
  const [first = '', ...rest] = [...word];
  return [first.toLocaleUpperCase('de') + rest.join('')];
}

/** The fewest letters a German stem keeps once an ending is taken off. */
const MIN_GERMAN_STEM = 3;

/**
 * German endings a noun takes in the genitive (-es, -s) and the plural or dative (-en, -n, -e), each with the
 * endings to take off, likeliest first: Hases is Hase + s, Flußpferdes is Flußpferd + es (Flußpferde, its plural, is tried first and leads there too), Löwen is Löwe + n.
 */
const GERMAN_ENDINGS: [ending: string, ...cuts: string[]][] = [
  ['es', 's', 'es'],
  ['en', 'n', 'en'],
  ['s', 's'],
  ['n', 'n'],
  ['e', 'e'],
];

/**
 * A German word's other forms: capitalised (German nouns are written so, and Wiktionary's page names are
 * case-sensitive), then the noun with its case or plural ending taken off (first-page check of 8 Dec: Hases and
 * Flußpferde had no definition while Hase and Flußpferd had one). Wiktionary has pages for most plurals, so the
 * stems matter mostly for genitives and old spellings.
 */
function germanForms(word: string): string[] {
  const [capital = word] = capitalised(word);
  const rule = GERMAN_ENDINGS.find(([ending]) => capital.endsWith(ending));
  const stems = (rule?.slice(1) ?? []).map((cut) => capital.slice(0, -cut.length)).filter((stem) => [...stem].length >= MIN_GERMAN_STEM);
  return [capital, ...stems];
}

const MIN_NORDIC_LETTERS = 3;

/**
 * An ending and what to put after the rest of the word, most likely first: ''
 * for nothing, '~' for an e before the last letter (Swedish fönstret →
 * fönster). The order matters only when both forms are words, since the first
 * one found wins: snakker could be snakk "talk" or snakke "to talk".
 *
 * Endings that are mostly verb endings try the verb's infinitive first (stem +
 * e, Swedish stem + a). Many Scandinavian verbs have a noun that is their bare
 * stem (snakk, kast, svar, rop, smil; Swedish tal, mål, svar, skratt), while a
 * plural or definite noun whose stem + e is another word is rarer (Norwegian
 * huset and huse "to house", ganger and gange). Endings that are mostly noun
 * endings keep the bare stem first. Chosen from how the words are formed, not
 * from counts.
 */
type NordicRule = [ending: string, ...adds: string[]];

/**
 * Norwegian Bokmål. Longer endings first. -ene/-ane definite plural, -en/-et/-a
 * definite singular, -er/-e plural, -te/-de/-t/-et verb forms and neuter
 * adjectives. Nouns in -e and verbs in -e lose it, so the stem + e is tried too
 * (jentene → jente, snakket → snakke). -er (present tense and plural), -et
 * (past tense and neuter definite) and -a (past tense and feminine definite)
 * try stem + e first: told in the past tense, a Norwegian book has its -et
 * verbs on every page.
 */
const NB_RULES: NordicRule[] = [
  ['ene', '', 'e'],
  ['ane', '', 'e', 'a'],
  ['en', '', 'e'],
  ['et', 'e', ''],
  ['er', 'e', ''],
  ['te', 'e', ''],
  ['de', 'e', ''],
  ['a', 'e', ''],
  ['t', ''],
  ['e', ''],
];

/**
 * Danish. -erne/-ene/-en/-et definite, -er/-e/-r plural, -ede/-te/-de past; a
 * doubled consonant before the ending is single in the base (katten → kat).
 * -er is also the present tense of every verb, so it tries stem + e first
 * (taler → tale, piger → pige); -et keeps the bare stem first, since the
 * Danish past tense is -ede and -et is mostly the neuter definite (vandet → vand).
 */
const DA_RULES: NordicRule[] = [
  ['erne', '', 'e'],
  ['ene', '', 'e'],
  ['en', '', 'e'],
  ['et', '', 'e'],
  ['er', 'e', ''],
  ['ede', 'e', ''],
  ['te', 'e', ''],
  ['de', 'e', ''],
  ['t', ''],
  ['e', ''],
  ['r', ''],
];

/**
 * Swedish. -arna/-erna/-orna/-na definite plural, -an/-en/-et/-n/-t definite
 * singular, -ar/-er/-or plural and present, -ade/-de/-te past. Base forms end
 * in -a (flickorna → flicka, talade → tala) or -e. -ar and -er try stem + a
 * first, for the present tense (talar → tala, not tal "number"; säger → säga).
 */
const SV_RULES: NordicRule[] = [
  ['arna', '', 'e', 'a'],
  ['erna', '', 'e'],
  ['orna', 'a', ''],
  ['an', 'a'],
  ['en', '', 'e'],
  ['et', '', 'e', '~'],
  ['ar', 'a', '', 'e'],
  ['or', 'a', ''],
  ['er', 'a', '', 'e'],
  ['ade', 'a', ''],
  ['de', 'a', ''],
  ['te', 'a', ''],
  ['na', '', 'en'],
  ['n', ''],
  ['t', ''],
  ['a', ''],
];

/**
 * Whether a doubled final consonant of the stem is made single, and where the
 * single form goes. 'm' is Norwegian: a word never ends in mm, so stem mm (rem
 * + me, from remmene) has the base rem, and rem comes first. The other doubled
 * consonants stay: the Norwegian base keeps them (venn, katt, buss, topp).
 */
type NordicLanguage = { rules: NordicRule[]; undouble?: 'before' | 'after' | 'm' };

const NORDIC: Record<string, NordicLanguage> = {
  nb: { rules: NB_RULES, undouble: 'm' },
  da: { rules: DA_RULES, undouble: 'before' },
  sv: { rules: SV_RULES, undouble: 'after' },
};

const VOWELS = 'aeiouyåæøäö';

/** The stem with a final doubled consonant made single, or null when it does not end in one. */
function undoubled(stem: string): string | null {
  const [a, b] = [stem.at(-1), stem.at(-2)];
  return a !== undefined && a === b && !VOWELS.includes(a) ? stem.slice(0, -1) : null;
}

/** The stem followed by one added ending, each placed as the language's undoubling setting says. */
function withAdd(stem: string, add: string, undouble: NordicLanguage['undouble']): string[] {
  if (add === '~') return [`${stem.slice(0, -1)}e${stem.slice(-1)}`];
  if (add !== '') return [stem + add];
  const single = undoubled(stem);
  if (single === null || !undouble) return [stem];
  if (undouble === 'm') return stem.endsWith('mm') ? [single, stem] : [stem];
  return undouble === 'before' ? [single, stem] : [stem, single];
}

/** Base forms for the word read as an inflected form, one rule after another so the commonest reading comes first. */
function nordicBases(language: NordicLanguage, word: string): string[] {
  const forms: string[] = [];
  for (const [ending, ...adds] of language.rules) {
    if (!word.endsWith(ending)) continue;
    const stem = word.slice(0, -ending.length);
    if (stem.length < MIN_NORDIC_LETTERS) continue;
    for (const add of adds) forms.push(...withAdd(stem, add, language.undouble));
  }
  return forms.filter((form) => form.length >= MIN_NORDIC_LETTERS);
}

/**
 * Forms of a Norwegian, Danish or Swedish word without its definite or plural
 * ending. A genitive -s is read off first when what remains still has such an
 * ending: mannens → mannen → mann; the base of the remainder comes first, the
 * remainder itself second.
 */
function nordicForms(language: string, word: string): string[] {
  const config = NORDIC[language];
  if (!config) return [];
  const lower = word.toLocaleLowerCase();
  if (lower.endsWith('s')) {
    const rest = lower.slice(0, -1);
    const bases = hasEnding(config, rest) ? nordicBases(config, rest) : [];
    if (bases.length > 0) return [bases[0] as string, rest, ...bases.slice(1)];
  }
  return nordicBases(config, lower);
}

/** Whether the word ends in one of the language's endings of two letters or more. */
function hasEnding(language: NordicLanguage, word: string): boolean {
  return language.rules.some(([ending]) => ending.length >= 2 && word.endsWith(ending));
}

/** The language's endings of 3 letters or more (ene, erne, arna), which are never a word's second part. Empty for other languages. */
export function longEndings(language: string): string[] {
  return (NORDIC[language]?.rules ?? []).map(([ending]) => ending).filter((ending) => ending.length >= 3);
}

/**
 * Portuguese infinitives lose their final r before a pronoun joined with a hyphen, and take an accent: pegá-los,
 * mantê-la, perseguí-lo, compô-lo. The page splits the word at the hyphen, and the dictionary seldom has "pegá" or
 * "mantê", so the infinitive is tried: the accented vowel unaccented, then r. The form for "we" loses its s before -nos
 * and -lo: encontramo-nos is encontramos.
 */
const PORTUGUESE_CLIPPED: Record<string, string> = { á: 'ar', ê: 'er', í: 'ir', ô: 'or' };

function portugueseForms(word: string): string[] {
  if (word.endsWith('mo')) return [`${word}s`];
  const last = word.slice(-1);
  const stem = word.slice(0, -1);
  const ending = PORTUGUESE_CLIPPED[last];
  return ending && stem.length > 0 ? [stem + ending] : [];
}

/** Dutch words shorter than this are not cut: their ending is likely part of the word (bede, rede). */
const MIN_DUTCH_STEM = 3;

/**
 * Base forms of a Dutch adjective or participle with its ending: reizende is reizen ("travelling", a present
 * participle), geplande is gepland, witte is wit, grote is groot. Wiktionary has the plural and verb forms but few of
 * these, and without them a compound split reads reizende as rei + zende (sprint 2, 15 Dec 2026).
 */
function dutchForms(word: string): string[] {
  const lower = word.toLocaleLowerCase('nl');
  const forms: string[] = [];
  if (lower.endsWith('ende')) forms.push(`${lower.slice(0, -4)}en`);
  else if (lower.endsWith('end') && lower.length > 5) forms.push(`${lower.slice(0, -3)}en`);
  if (lower.endsWith('e')) {
    const stem = lower.slice(0, -1);
    const single = undoubled(stem);
    if (single) forms.push(single);
    forms.push(stem);
    // A long vowel is written double in a closed syllable: grote is groot, gele is geel.
    const longVowel = /^(.*[^aeiou])([aeou])([^aeiouy])$/.exec(stem);
    if (longVowel) forms.push(`${longVowel[1]}${longVowel[2]}${longVowel[2]}${longVowel[3]}`);
  }
  return forms.filter((form) => form.length >= MIN_DUTCH_STEM && form !== lower);
}

/**
 * Finnish particles written onto the end of a word, longest first: meillekin "to us too" is meille + kin, Senpä
 * "that's it" is sen + pä, kiinnikään is kiinni + kään, rovastinkin is rovastin + kin. Wiktionary has few of these
 * forms, so the word with the particle taken off is looked up (16 Dec 2026: they were most of the Finnish words with
 * no definition in a novel by Juhani Aho).
 */
const FINNISH_CLITICS = ['kohan', 'köhän', 'pahan', 'pähän', 'kaan', 'kään', 'kin', 'han', 'hän', 'pa', 'pä', 'ko', 'kö'];
/** The shortest word left once a particle is taken off: tässä|kin, but not ka|kin. */
const MIN_FINNISH_STEM = 3;

function finnishForms(word: string): string[] {
  const lower = word.toLocaleLowerCase('fi');
  const forms: string[] = [];
  let rest = lower;
  // Particles can stack (onneakin, Rankaisuksiko, ettehän): take each one off in turn.
  for (let found = true; found; ) {
    const clitic = FINNISH_CLITICS.find((ending) => rest.endsWith(ending) && rest.length - ending.length >= MIN_FINNISH_STEM);
    found = clitic !== undefined;
    if (clitic) {
      rest = rest.slice(0, -clitic.length);
      forms.push(rest);
    }
  }
  forms.push(...withoutFinnishOwner(rest));
  forms.push(...withoutOldThirdPerson(rest));
  return forms;
}

/**
 * Older books' third person in -pi (lyöpi, voipi, saapi, tuleepi, menepi): today's form is the word without -pi (lyö,
 * voi, saa, tulee), or with its last vowel doubled where only one is left (menepi is menee).
 */
function withoutOldThirdPerson(word: string): string[] {
  const match = /^(.*[^aeiouyäö]([aeiouyäö]+))pi$/u.exec(word);
  if (!match || word.length < 5) return [];
  const stem = match[1]!;
  const vowels = match[2]!;
  return vowels.length === 1 ? [stem + vowels, stem] : [stem];
}

/** Finnish endings for whose a thing is ("my", "your", "his or her", "our"...): aitta|nsa, koti|ni, talo|mme. */
const FINNISH_OWNERS = ['nsa', 'nsä', 'mme', 'nne', 'ni', 'si'];

/**
 * The word without its ending for whose it is: aittansa is aitta. The n of a case ending is dropped before it, so the
 * word is tried with an n too: puhuneensa "that they had spoken" is puhuneen, talouteensa "into their economy" is
 * talouteen (27 Dec 2026: that n finds 118 more words of UD Finnish TDT and FTB, read by eye). After a case ending
 * the ending is a long vowel and n (kolinallaan "with its clatter" is kolinalla, aittaansa "into his storehouse" is
 * aittaan), so that is taken off too.
 */
function withoutFinnishOwner(word: string): string[] {
  // -ksi is the case ending "into, as" (rankaisuksi "as punishment"), not "your".
  const owner = FINNISH_OWNERS.find((ending) => word.endsWith(ending) && !word.endsWith('ksi') && word.length - ending.length >= MIN_FINNISH_STEM);
  if (owner) {
    const owned = word.slice(0, -owner.length);
    return [owned, `${owned}n`];
  }
  const longVowel = /^(.{3,}([aeiouyäö]))\2n$/u.exec(word)?.[1];
  return longVowel ? [longVowel] : [];
}

/** The 's of an English possessive ("the bank's closure"), with either apostrophe. */
const ENGLISH_OWNER = /['’]s$/iu;

/** The word before an English possessive's 's, as printed (China's: China); null for any other word. */
export const englishOwner = (language: string, word: string): string | null =>
  primaryLanguage(language) === 'en' && ENGLISH_OWNER.test(word) ? word.replace(ENGLISH_OWNER, '') : null;

/** Wiktionary has pages for it's and who's, and none for bank's. */
function englishForms(word: string): string[] {
  const owner = englishOwner('en', word);
  return owner ? [owner] : [];
}

/** The fewest letters an Indonesian root has once a front or an ending is taken off (ber|temu, but not be|ras). */
const MIN_INDONESIAN_ROOT = 4;
/**
 * What Indonesian builds words with: the fronts ber- "having, doing", ter- "most, happens to be", se- "one, as … as",
 * pe- and me- (which change a verb's first letter: pemilih from pilih, penulis from tulis) and ke-, and the endings
 * -kan, -i and -an. Each front with the letters its word may have lost.
 */
const INDONESIAN_FRONTS: readonly (readonly [front: string, ...lost: string[]])[] = [
  ['memper', ''],
  ['diper', ''],
  ['pember', ''],
  ['meny', 's'],
  ['peny', 's'],
  ['meng', '', 'k'],
  ['peng', '', 'k'],
  ['mem', '', 'p'],
  ['pem', '', 'p'],
  ['men', '', 't'],
  ['pen', '', 't'],
  ['ber', ''],
  ['ter', ''],
  ['per', ''],
  ['me', ''],
  ['pe', ''],
  ['ke', ''],
  ['se', ''],
  ['di', ''],
];
const INDONESIAN_ENDINGS = ['kan', 'an', 'i'] as const;

/**
 * The words an Indonesian word may be built from, for one no dictionary and no table has: berkompetisi "to compete" is
 * built on kompetisi "competition", kebisingan "noise" on bising "noisy". The root's definition says most of what the
 * word means, where the reader otherwise got none. A word the table reads whole (kepalanya: kepala) is that word alone:
 * taking more off finds others (pala "nutmeg").
 */
function indonesianForms(word: string): string[] {
  const read = tableForm('id', word);
  if (read !== null) return [read];
  const lower = word.toLowerCase().replace(/(?:nya|ku|mu)?(?:lah|kah|pun)?$/u, '');
  const ending = INDONESIAN_ENDINGS.find((e) => lower.endsWith(e));
  const stems = ending ? [lower, lower.slice(0, -ending.length)] : [lower];
  const roots = stems.flatMap((stem) => {
    const front = INDONESIAN_FRONTS.find(([f]) => stem.startsWith(f));
    return front ? front.slice(1).map((lost) => lost + stem.slice(front[0].length)) : [];
  });
  return [...roots, ...stems.slice(1)].filter((root) => root.length >= MIN_INDONESIAN_ROOT && tableForm('id', root) !== null);
}

const FORMS: Record<string, (word: string) => string[]> = {
  id: indonesianForms,
  fi: finnishForms,
  ar: arabicForms,
  da: (word) => nordicForms('da', word),
  de: germanForms,
  en: englishForms,
  ko: koreanForms,
  nl: dutchForms,
  nb: (word) => nordicForms('nb', word),
  pt: portugueseForms,
  sv: (word) => nordicForms('sv', word),
  tr: turkishForms,
};

/**
 * A word joined by a hyphen is in its dictionary form when its last word is: Russian юго-восточной is юго-восточный
 * "south-eastern". The tables of forms have the last word, not the whole, which was shown as its parts (27 Dec 2026).
 */
function hyphenatedDictionaryForm(language: string, word: string): string | null {
  const lastStart = word.lastIndexOf('-') + 1;
  const last = word.slice(lastStart);
  const form = lastStart > 1 && last ? tableForm(language, last) : null;
  return form ? word.slice(0, lastStart) + form : null;
}

/** The most other forms to look up for a word; Arabic writes up to five things onto a word, each taken off in turn, and some have two dictionary forms to try. */
export function fallbackLimit(language: string): number {
  return language === 'ar' ? 8 : 3;
}

/** The forms to try after `word` itself, without repeats and without the word itself. Empty for a language without rules. */
export function fallbackForms(language: string, word: string): string[] {
  // The analyser's own reading of the word comes first: it knows 해님 is 해 + 님, where a list of endings guesses.
  const head = analysedHead(word, language);
  const joined = hyphenatedDictionaryForm(language, word);
  const forms = [...(head ? [head] : []), ...(joined ? [joined] : []), ...(FORMS[language]?.(word) ?? [])];
  return [...new Set(forms)].filter((form) => form !== word);
}
