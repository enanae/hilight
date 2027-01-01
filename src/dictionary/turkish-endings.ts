/**
 * What is written onto Turkish words, taken off again: the words a form may belong to where the table of forms does not
 * know it (fallback-forms.ts, word-glosses.ts).
 */
import { formTable, tableForm } from '../forms/registry';

/**
 * Turkish endings written onto a noun or adjective, longest first: plural, then "my", "your", "our", "its" (first-page
 * check, 9 Dec: babam "my father" and meşguller "they are busy" had no definition while baba and meşgul had one).
 */
const TURKISH_ENDINGS = [
  'ımız', 'imiz', 'umuz', 'ümüz', 'ınız', 'iniz', 'unuz', 'ünüz', 'ları', 'leri', 'lar', 'ler',
  'sı', 'si', 'su', 'sü', 'ım', 'im', 'um', 'üm', 'm', 'ı', 'i', 'u', 'ü',
];
const MIN_TURKISH_STEM = 2;

/** The Turkish word without one ending, then without a plural before it (kitaplarım: kitaplar, kitap). */
function withoutTurkishEnding(word: string): string[] {
  const cut = (w: string) => {
    const ending = TURKISH_ENDINGS.find((e) => w.endsWith(e) && [...w].length - [...e].length >= MIN_TURKISH_STEM);
    return ending ? w.slice(0, -ending.length) : null;
  };
  const once = cut(word);
  if (once === null) return [];
  const twice = /l[ae]r$/u.test(once) && [...once].length - 3 >= MIN_TURKISH_STEM ? once.slice(0, -3) : null;
  return twice ? [once, twice] : [once];
}

/**
 * One step of what is written onto a Turkish word, from its end: "the one in" (evdeki), "while" (izlerken), a case
 * (kampına, golften), "with" (süreli, kablolu), "its" (kadrosu), the plural.
 */
const TURKISH_STEPS: readonly RegExp[] = [
  /(?<=[dt][ae]|ü)k[iü]$/u,
  /y?ken$/u,
  /(?:[ıiuü]?n[ıiuü]?|y)?[dt][ae]n?$/u,
  /(?:n[ıiuü]n|[ıiuü]n)$/u,
  /(?:y|n)?[aeıiuü]$/u,
  /y?l[ae]$/u,
  /s[ıiuü]$/u,
  /[ıiuü]$/u,
  /l[ıiuü]$/u,
  /l[ıiuü]k$/u,
  /l[ae]r$/u,
];
/**
 * What stands after the stem of a verb, up to the word's end: "-ing" and "who does" (ağırlaştıran), "is doing"
 * (esiyor), "did" (kavrulmuş, süzdü), "will" (haşlayacak), "can" (görebiliriz), "do …!" as in recipes (doğrayın).
 */
const TURKISH_VERB_ENDING =
  /(?:y?[ae]n|[ıiuü]yor\p{L}*|m[ıiuü]ş\p{L}*|[dt][ıiuü](?:m|n|k|l[ae]r|n[ıiuü]z)?|y?[ae]c[ae][kğ]\p{L}*|y?[ae]bil\p{L}*|y?[ıiuü]n(?:[ıiuü]z)?)$/u;
/** The fewest letters of a verb's stem: gör in görebiliriz. */
const MIN_TURKISH_VERB_STEM = 3;

/**
 * The verbs a Turkish word may be a form of, by their dictionary form: doğrayın is doğramak. "Is doing" takes the
 * stem's last vowel away (haşlıyor: haşlamak), so the stem is tried with one too.
 */
function turkishVerbs(word: string): string[] {
  const ending = TURKISH_VERB_ENDING.exec(word)?.[0];
  if (ending === undefined) return [];
  const stem = word.slice(0, -ending.length);
  if ([...stem].length < MIN_TURKISH_VERB_STEM) return [];
  const back = /[aıou][^aeıioöuü]*$/u.test(stem);
  const stems = /yor/u.test(ending) ? [stem + (back ? 'a' : 'e'), stem] : [stem];
  return stems.map((each) => each + (back ? 'mak' : 'mek'));
}

/** The most steps taken off one word: katılımcılarından is katılımcı + lar + ı + ndan. */
const MAX_TURKISH_STEPS = 4;
/** The fewest letters left of a word once steps are taken off it: shorter ones are found in names (Nevada is no nev + a + da). */
const MIN_TURKISH_ROOT = 4;
/** The end a stem has by itself, for the one it has before a vowel: desteği is destek, kitabı kitap. */
const TURKISH_HARD_END: Readonly<Record<string, string>> = { ğ: 'k', b: 'p', c: 'ç', d: 't' };

/** What an apostrophe parts from a name or another word written with a capital: Meclis'e, Festivali'nde. */
const TURKISH_AFTER_NAME = /['’]\p{L}+$/u;

/** The stems a Turkish word may be built on, longest first, whether they are words or not: the caller knows which are. */
export function turkishStems(word: string): string[] {
  const lower = word.toLocaleLowerCase('tr');
  if (TURKISH_AFTER_NAME.test(lower)) return beforeTurkishApostrophe(lower);
  const stems = new Set<string>();
  let last = [lower];
  for (let step = 0; step < MAX_TURKISH_STEPS && last.length > 0; step++) {
    last = last.flatMap((stem) => TURKISH_STEPS.filter((ending) => ending.test(stem)).map((ending) => stem.replace(ending, '')));
    last = [...new Set(last)].filter((stem) => [...stem].length >= MIN_TURKISH_ROOT && !stems.has(stem));
    for (const stem of last) stems.add(stem);
  }
  return [...turkishVerbs(lower), ...withHardEnds([...stems]).sort((a, b) => b.length - a.length)];
}

/** The fewest letters of a word before an apostrophe: shorter ones are mostly initials (AB'nin "of the EU", ab "water"). */
const MIN_BEFORE_APOSTROPHE = 3;

/**
 * The word before the apostrophe, with "its" taken off at most (Festivali'nde: festivali, festival), where that is a
 * word by itself. No form of another word: what is left of a name would be one (Martin'in is no mart, March).
 */
function beforeTurkishApostrophe(word: string): string[] {
  const name = word.replace(TURKISH_AFTER_NAME, '');
  const words = [...name].length >= MIN_BEFORE_APOSTROPHE ? [name] : [];
  const withoutIts = [/[ıiuü]$/u, /s[ıiuü]$/u].filter((its) => its.test(name)).map((its) => name.replace(its, ''));
  words.push(...withHardEnds(withoutIts.filter((stem) => [...stem].length >= MIN_TURKISH_ROOT)));
  return words.filter((stem) => tableForm('tr', stem) === stem);
}

/**
 * The name before the apostrophe as a name is written, for the page of a country, a town or initials: türkiye'nin is
 * Türkiye, ab'nin AB (the EU). None where the table makes the name a form of another word (Hitler is no plural of hit).
 * New text of 25 Dec 2026 had no definition for Amerika'nın, Fas'ın and Yunanistan'ın.
 */
function asNameWritten(word: string): string[] {
  const name = word.replace(TURKISH_AFTER_NAME, '').toLocaleLowerCase('tr');
  if ([...name].length < MIN_BEFORE_APOSTROPHE) return [name.toLocaleUpperCase('tr'), name];
  const form = tableForm('tr', name);
  return form === null || form === name ? [name.charAt(0).toLocaleUpperCase('tr') + name.slice(1)] : [];
}

/**
 * The dictionary word with a capital, for a name that only HiLight's own list of usual words has, in lower case: the
 * page of ermeniler "Armenians" is Ermeni. An everyday word is in the table itself: ülkeler "countries" is no Ülke.
 */
const asNationWritten = (listed: string): string[] =>
  formTable('tr')?.withoutUsual?.candidates(listed) === null ? [listed.charAt(0).toLocaleUpperCase('tr') + listed.slice(1)] : [];

/** Each stem, with its hard end first where it may have one. */
function withHardEnds(stems: readonly string[]): string[] {
  const both = stems.flatMap((stem) => {
    const hard = TURKISH_HARD_END[stem.slice(-1)];
    return hard ? [stem.slice(0, -1) + hard, stem] : [stem];
  });
  return [...new Set(both)];
}

/**
 * The word with one of its vowels under a circumflex, where the table of forms knows it so: zeka is zekâ, hükümeti
 * hükûmeti. Newspapers mostly leave the circumflex out, and the dictionary writes it.
 */
function withCircumflex(word: string): string[] {
  const marked: Readonly<Record<string, string>> = { a: 'â', i: 'î', u: 'û', ü: 'û' };
  return [...word].flatMap((letter, at) => {
    const circumflex = marked[letter];
    if (!circumflex) return [];
    const form = tableForm('tr', word.slice(0, at) + circumflex + word.slice(at + 1));
    return form === null ? [] : [form];
  });
}

/** Whether the spelling is the longer word with an ending, so that the shorter one is only its beginning. */
const isOnlyTheBeginning = (shorter: string, longer: string, spelling: string): boolean =>
  spelling.startsWith(longer) && longer.startsWith(shorter) && longer !== shorter;

/**
 * The words a Turkish word may be a form of: for one the table of forms lacks, those the table knows. For one it
 * lists, none that is only the beginning of the word it names: servisi is servis "service" + its, no form of servi
 * "cypress".
 */
export function turkishForms(word: string): string[] {
  const cut = withoutTurkishEnding(word);
  const listed = tableForm('tr', word);
  if (listed !== null) return [...cut.filter((form) => !isOnlyTheBeginning(form, listed, word)), ...asNationWritten(listed)];
  const spelled = withCircumflex(word.toLocaleLowerCase('tr'));
  if (spelled.length > 0) return spelled;
  if (TURKISH_AFTER_NAME.test(word)) return [...turkishStems(word), ...asNameWritten(word)];
  const known = turkishStems(word).flatMap((stem) => [tableForm('tr', stem), ...withCircumflex(stem)]).find((form) => form !== null);
  return known ? [known] : cut;
}
