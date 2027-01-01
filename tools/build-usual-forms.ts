/**
 * Writes src/forms/usual/<lang>.txt: for spellings the language's table of forms lists as a dictionary form of their
 * own and also as a form of another word, the other word, where real text uses the spelling as that word more often
 * (Spanish "van" is the noun van in the table, and a form of ir; in text it is almost always ir). The app puts that
 * word first among the spelling's dictionary forms (src/forms/registry.ts), so its level and the word panel follow it.
 *
 *   TOOL=build-usual-forms npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/build-usual-forms.mjs es public/forms/forms.es.txt.gz <treebank .conllu files...>
 *   node /tmp/build-usual-forms.mjs nb public/forms/forms.nb.wiktionary.txt.gz public/forms/forms.nb.ordbank.txt.gz <.conllu...>
 *
 * A changed list also needs a line in src/forms/usual-lists.ts: marks readers gave with the list before stay as they are.
 *
 * A language with several tables (Norwegian) gives them in the order of public/forms/tables.json: they are read
 * together, as the app reads them.
 *
 * Counts come from Universal Dependencies treebanks (https://universaldependencies.org), each token's form and lemma:
 * for Spanish, UD_Spanish-AnCora and UD_Spanish-GSD; for Norwegian Bokmål, UD_Norwegian-Bokmaal (credited in
 * public/forms/NOTICE.txt). A token of a name is not
 * counted. A token that is an article or a pronoun counts for the spelling itself (the article "la" keeps its own
 * level, though the treebank's lemma for it is "el"). Another word wins only when it is at least MIN_COUNT tokens and
 * more than the spelling's own; otherwise the spelling stays out of the file and the table decides as before.
 *
 * A spelling that is only other words' forms ("botas": the adjective boto, the verb botar, the noun bota) and that the
 * treebanks hardly know as itself follows the word the treebanks use most in forms ending as it does, counted by
 * lemma: bota before botar and boto. A verb is common, but seldom as a form ending in -as ("fundas", "vendas"): those
 * are mostly nouns' plurals. A past participle is left to the rule below. The table's own order there says nothing about which is usual, and
 * "botas con tacón" was read as boto, "blunt" (Ane, 10 Dec). That word wins only with at least MIN_LEMMA_COUNT tokens
 * and more than twice the next one's.
 *
 * A past participle follows its verb (Ane, 10 Dec: "pegado" stayed New after she marked "pegar"): pegado, pegada,
 * cansada, cubierta, also where the table lists the adjective first and the treebanks hardly know the spelling. Its
 * uses as an adjective count for the verb. Only where text uses it mostly as a noun of its own, at least
 * MIN_NOUN_COUNT times (estado "state", partido "party", helado "ice cream", resultado), does it keep its own word.
 *
 * A spelling the table lists first as a word of its own, but that the treebanks hardly know as that word, follows the
 * word it is a regular form of: a verb's gerund or a noun's plural (Ane, 12 Dec 2026: "examinando", which Wiktionary
 * also has as a noun, "exam candidate", and "alfileres", also a plant, lost the level of examinar and alfiler as soon
 * as the word panel moved on). The panel offers the verb's or the noun's meaning for them first, and their level is
 * now that word's on the page too. Real text decides wherever it knows the spelling (MIN_COUNT tokens as itself).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { joinTables, parseFormTable, tableKey, type FormTable } from '../src/forms/table';

const MIN_COUNT = 5;
/** How many times more tokens the usual word needs than the next, where the table does not list the spelling as a word of its own. */
const DIRECT_MARGIN = 3;
/**
 * Spellings left as their own word, though the treebanks give them to another: "gracias" is tagged as the plural of
 * gracia ("gracias a"), but a reader meets it as "thank you", the meaning its own entry gives.
 */
const KEEP_OWN_BY_LANGUAGE: Readonly<Record<string, readonly string[]>> = {
  es: ['gracias'],
  // Nouns the Norwegian treebank (news and blogs) hardly has, though stories have them often: sukker "sugar" is
  // only the verb sukke there, lærer "teacher" mostly the verb lære.
  // "ett" is the article "a" (en) as often as the number "one" (én): the news treebank tags it as the number.
  nb: ['sukker', 'lærer', 'ett'],
};
let KEEP_OWN: ReadonlySet<string> = new Set();
/** Spellings that are a word of their own though the treebanks give them to another: "people" is tagged as the plural of person, but is a word a reader learns by itself. */
const OWN_WORDS_BY_LANGUAGE: Readonly<Record<string, readonly string[]>> = { en: ['people'] };
/**
 * How many times more often than as another word a spelling must be used as itself to come before that word. In English
 * a noun in -ing is spelled as its verb's form ("building", "feeling"), so there the more frequent of the two decides.
 */
const OWN_MARGIN_BY_LANGUAGE: Readonly<Record<string, number>> = { en: 1 };
const DEFAULT_OWN_MARGIN = 2;
/** A participle used as a noun this often in the treebanks, and more than as the verb, keeps its own word. */
const MIN_NOUN_COUNT = 2;
/** Participles that are not the verb's stem + -ado or -ido, by the verb's ending (descubrir: descubierto). */
const IRREGULAR_PARTICIPLES: Readonly<Record<string, string>> = {
  abrir: 'abierto', cubrir: 'cubierto', decir: 'dicho', escribir: 'escrito', hacer: 'hecho', morir: 'muerto',
  poner: 'puesto', romper: 'roto', ver: 'visto', volver: 'vuelto', solver: 'suelto', imprimir: 'impreso', freír: 'frito',
};
/** Tokens a dictionary form needs, over all its forms, to be a spelling's usual word by lemma count alone. */
const MIN_LEMMA_COUNT = 3;
/**
 * Word classes whose tokens count for the spelling itself, whatever their lemma. In Norwegian also adjectives: the
 * Norwegian treebank gives an adverb made from an adjective the adjective's lemma ("helt alene", completely alone:
 * hel, "whole"; videre, snart, godt, tidligere), and a comparative its positive (bedre: god), where the dictionary
 * has an entry for the spelling itself with the meaning a reader needs.
 */
const OWN_CLASSES_BY_LANGUAGE: Readonly<Record<string, readonly string[]>> = { nb: ['DET', 'PRON', 'ADJ'] };
const OWN_CLASSES_ANYWHERE = ['DET', 'PRON'];

type Counts = Map<string, Map<string, number>>;

/** Per spelling (as the table keys it), how many tokens each lemma had, for the classes that count. */
interface TokenCounts {
  own: Map<string, number>;
  /** Tokens whose lemma is the spelling itself (the possessive "hans"), whatever their class. */
  self: Map<string, number>;
  /** Tokens of the spelling as a comparative or superlative (UD Degree=Cmp or Sup), by the lemma the treebank gives. */
  compared: Counts;
  other: Counts;
  /** Tokens of the spelling used as a determiner or pronoun, in every language. */
  ownClass: Map<string, number>;
  /** The treebanks' dictionary forms of those tokens, per spelling (esta: este; eso: ese). */
  ownClassLemmas: Counts;
  /** Tokens of the spelling used as a noun (lemma the spelling itself or another of its forms). */
  nouns: Map<string, number>;
  /** Tokens of the spelling used as a verb or an adjective. */
  verbOrAdjective: Map<string, number>;
  /** Tokens of each lemma, over all its forms, by the forms' last two letters ("bota as": botas). */
  lemmas: Map<string, number>;
  /** The same, of tokens used as nouns. */
  nounLemmas: Map<string, number>;
}

const add = (counts: Map<string, number>, key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);

function countTokens(language: string, files: readonly string[]): TokenCounts {
  const ownClasses = new Set(OWN_CLASSES_BY_LANGUAGE[language] ?? OWN_CLASSES_ANYWHERE);
  const own = new Map<string, number>();
  const ownClass = new Map<string, number>();
  const ownClassLemmas: Counts = new Map();
  const self = new Map<string, number>();
  const compared: Counts = new Map();
  const other: Counts = new Map();
  const nouns = new Map<string, number>();
  const verbOrAdjective = new Map<string, number>();
  const lemmaTokens = new Map<string, number>();
  const nounLemmas = new Map<string, number>();
  for (const file of files) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (line === '' || line.startsWith('#')) continue;
      const [id = '', form = '', lemma = '', wordClass = '', , feats = ''] = line.split('\t');
      if (id.includes('-') || id.includes('.') || wordClass === 'PROPN') continue;
      const spelling = tableKey(language, form.toLowerCase());
      const lemmaKey = tableKey(language, lemma.toLowerCase());
      add(lemmaTokens, `${lemmaKey} ${spelling.slice(-2)}`);
      if (wordClass === 'NOUN') add(nounLemmas, `${lemmaKey} ${spelling.slice(-2)}`);
      if (wordClass === 'NOUN') add(nouns, spelling);
      if (wordClass === 'VERB' || wordClass === 'AUX' || wordClass === 'ADJ') add(verbOrAdjective, spelling);
      if (lemmaKey === spelling) add(self, spelling);
      if (/Degree=(?:Cmp|Sup)/u.test(feats)) {
        if (!compared.has(spelling)) compared.set(spelling, new Map());
        add(compared.get(spelling)!, lemmaKey);
      }
      if (OWN_CLASSES_ANYWHERE.includes(wordClass)) {
        add(ownClass, spelling);
        if (!ownClassLemmas.has(spelling)) ownClassLemmas.set(spelling, new Map());
        add(ownClassLemmas.get(spelling)!, lemmaKey);
      }
      if (lemmaKey === spelling || ownClasses.has(wordClass)) {
        own.set(spelling, (own.get(spelling) ?? 0) + 1);
        continue;
      }
      let lemmas = other.get(spelling);
      if (!lemmas) other.set(spelling, (lemmas = new Map()));
      lemmas.set(lemmaKey, (lemmas.get(lemmaKey) ?? 0) + 1);
    }
  }
  return { own, ownClass, ownClassLemmas, self, compared, other, nouns, verbOrAdjective, lemmas: lemmaTokens, nounLemmas };
}

/** The spellings whose usual word is another of their table's dictionary forms, with that word, sorted. */
function usualForms(language: string, table: FormTable, counts: TokenCounts): Map<string, string> {
  const found = new Map<string, string>();
  for (const [spelling, lemmas] of counts.other) {
    const candidates = table.candidates(spelling);
    if (!candidates || candidates[0] !== spelling || KEEP_OWN.has(spelling)) continue;
    const ranked = [...lemmas].filter(([lemma]) => candidates.includes(lemma)).sort((a, b) => b[1] - a[1]);
    const best = ranked[0];
    if (best && best[1] >= MIN_COUNT && best[1] > (counts.own.get(spelling) ?? 0)) found.set(spelling, best[0]);
  }
  // The other way round: a spelling the treebanks mostly give itself as its lemma (the possessive "hans"), where the
  // tables put another word first ("han"): itself, so that it keeps its own level (story N7). Only tokens whose lemma
  // is the spelling count here, not the classes that count for it above ("gule" is still gul), and they must be more
  // than twice the tokens of any other word (OWN_MARGIN_BY_LANGUAGE).
  const margin = OWN_MARGIN_BY_LANGUAGE[language] ?? DEFAULT_OWN_MARGIN;
  for (const [spelling, own] of counts.self) {
    const candidates = table.candidates(spelling);
    if (!candidates || candidates.length === 0 || candidates[0] === spelling || !candidates.includes(spelling) || own < MIN_COUNT) continue;
    const other = Math.max(0, ...[...(counts.other.get(spelling) ?? new Map<string, number>()).values()]);
    if (own > margin * other) found.set(spelling, spelling);
  }
  for (const spelling of OWN_WORDS_BY_LANGUAGE[language] ?? []) if (table.candidates(spelling)?.[0] !== spelling) found.set(spelling, spelling);
  return found;
}

/**
 * Spellings the table lists only as other words' forms, that the treebanks use as one of those words far more than
 * any other: creo, cree, crea (creer "believe", not crear "create"), vive and viven (vivir, not the rare vivar),
 * suele (soler, not solar), fueron (ser, not ir). The table's order there is the order of its source, not of use (story
 * "Polish Norwegian and Spanish further", 12 Dec 2026). The word needs MIN_COUNT tokens and more than
 * DIRECT_MARGIN times any other dictionary form's.
 *
 * Also a determiner or pronoun the table lists only in other words' rows: "eso" is in the rows of esto, ése and
 * aquél (Wiktionary prints the whole set of "this", "that" and "that over there" with each), "os" in that of
 * vosotros. Where the treebanks mostly use the spelling as a determiner or pronoun, it is its own word, as articles
 * and pronouns are everywhere else (withUsualFirst puts it first though the table does not list it).
 */
function usualByDirectCount(table: FormTable, counts: TokenCounts): Map<string, string> {
  const found = new Map<string, string>();
  for (const [spelling, lemmas] of counts.other) {
    const candidates = table.candidates(spelling);
    if (!candidates || candidates.length < 2 || candidates.includes(spelling) || KEEP_OWN.has(spelling)) continue;
    const ranked = candidates.map((lemma) => [lemma, lemmas.get(lemma) ?? 0] as const).sort((a, b) => b[1] - a[1]);
    const [best, next] = ranked;
    if (!best || best[0] === candidates[0] || best[1] < MIN_COUNT || best[1] <= DIRECT_MARGIN * (next?.[1] ?? 0)) continue;
    if ((counts.ownClass.get(spelling) ?? 0) * DIRECT_MARGIN >= best[1]) continue;
    // A past participle follows its verb (participleVerbs) unless text uses it mostly as a noun (estados, impuestos).
    const participle = candidates.some((lemma) => isVerb(lemma) && participlesOf(lemma).includes(spelling));
    const noun = counts.nouns.get(spelling) ?? 0;
    if (participle && !isVerb(best[0]) && (noun < MIN_NOUN_COUNT || noun <= (counts.verbOrAdjective.get(spelling) ?? 0))) continue;
    found.set(spelling, best[0]);
  }
  for (const [spelling, own] of counts.ownClass) {
    const candidates = table.candidates(spelling);
    if (!candidates || candidates.length === 0 || candidates.includes(spelling) || own < MIN_COUNT || KEEP_OWN.has(spelling)) continue;
    const other = [...(counts.other.get(spelling) ?? new Map<string, number>()).values()].reduce((a, b) => a + b, 0);
    if (own <= 2 * other) continue;
    // Where the table's first word is the one the treebanks give it ("esta": este, "otra": otro), it stays: the
    // spelling shares that word's level, as a noun's plural does.
    const lemmas = [...(counts.ownClassLemmas.get(spelling) ?? new Map<string, number>())].sort((a, b) => b[1] - a[1]);
    if (lemmas[0] && withoutAccents(lemmas[0][0]) === withoutAccents(candidates[0]!)) continue;
    found.set(spelling, spelling);
  }
  return found;
}

/**
 * Comparatives and superlatives the table lists under several words, with the word the treebanks give them where it
 * is far the most used: "lenger" (any more, longer) is lenge's comparative 53 times and never langt's ("far"), which
 * the table put first, so "Hun bodde ikke der lenger" offered "far" (Norwegian leftovers, 14 Dec). Its own entry is
 * only "comparative degree of langt; of lenge", so the word it compares is the one to show. The word needs MIN_COUNT
 * tokens and more than DIRECT_MARGIN times any other dictionary form's.
 */
function usualComparedWord(table: FormTable, counts: TokenCounts): Map<string, string> {
  const found = new Map<string, string>();
  for (const [spelling, lemmas] of counts.compared) {
    const candidates = table.candidates(spelling);
    // Where the table puts the spelling's own entry first ("bedre", "videre", "tidligere"), that entry gives the
    // meaning a reader needs, and stays (OWN_CLASSES_BY_LANGUAGE).
    // Only one the table also lists as a word of its own, behind others: those are the entries that say no more than
    // "comparative degree of ..." (a comparative listed only under its positive follows the table's order).
    if (!candidates || candidates.length < 2 || candidates[0] === spelling || !candidates.includes(spelling) || KEEP_OWN.has(spelling)) continue;
    const ranked = candidates.map((lemma) => [lemma, lemmas.get(lemma) ?? 0] as const).sort((a, b) => b[1] - a[1]);
    const [best, next] = ranked;
    if (!best || best[0] === candidates[0] || best[1] < MIN_COUNT || best[1] <= DIRECT_MARGIN * (next?.[1] ?? 0)) continue;
    found.set(spelling, best[0]);
  }
  return found;
}

/**
 * Spellings that are only other words' forms, one of them a noun, with that noun where the treebanks use it far more
 * than the others in forms ending as the spelling does ("botas": the noun bota, not the adjective boto the table puts
 * first, nor botar). Only a noun is moved first this way: the treebanks' lemmas of verbs are not always right (AnCora
 * gives "crea" to creer), and a noun's plural is where the table's order went wrong (rocas, botas).
 */
function usualNounByLemma(table: FormTable, spellings: readonly string[], counts: TokenCounts): Map<string, string> {
  const found = new Map<string, string>();
  for (const spelling of spellings) {
    const candidates = table.candidates(spelling);
    if (!candidates || candidates.length < 2 || candidates.includes(spelling) || KEEP_OWN.has(spelling)) continue;
    if (candidates.some((lemma) => isVerb(lemma) && participlesOf(lemma).includes(spelling))) continue;
    const ending = spelling.slice(-2);
    const asNoun = (lemma: string) => counts.nounLemmas.get(`${lemma} ${ending}`) ?? 0;
    const atAll = (lemma: string) => counts.lemmas.get(`${lemma} ${ending}`) ?? 0;
    const noun = candidates.slice().sort((a, b) => asNoun(b) - asNoun(a))[0];
    if (!noun || noun === candidates[0] || asNoun(noun) < MIN_LEMMA_COUNT) continue;
    if (candidates.some((other) => other !== noun && 2 * atAll(other) >= asNoun(noun))) continue;
    found.set(spelling, noun);
  }
  return found;
}

/** Every form the table lists (its lines' forms, spelled out from their edits). */
function formsOf(text: string): string[] {
  const forms: string[] = [];
  for (const line of text.split('\n').slice(1)) {
    const [lemma = '', ...edits] = line.split(' ');
    for (const edit of edits) {
      const shared = parseInt(edit[0] ?? '0', 36);
      const rest = edit.slice(1).split('|')[0] ?? '';
      forms.push(lemma.slice(0, shared) + rest);
    }
  }
  return [...new Set(forms)];
}

/** The verb's past participles, masculine and feminine, singular and plural (pegar: pegado, pegada, pegados, pegadas). */
function participlesOf(verb: string): string[] {
  const irregular = Object.keys(IRREGULAR_PARTICIPLES).find((ending) => verb.endsWith(ending));
  const ending = verb.slice(-2);
  const stem = verb.slice(0, -2);
  const masculine = irregular
    ? verb.slice(0, -irregular.length) + IRREGULAR_PARTICIPLES[irregular]
    : ending === 'ar'
      ? `${stem}ado`
      : ending === 'er' || ending === 'ir' || ending === 'ír'
        ? `${stem}${/[aeo]$/u.test(stem) ? 'í' : 'i'}do`
        : null;
  if (!masculine) return [];
  const base = masculine.slice(0, -1);
  return [masculine, `${base}a`, `${base}os`, `${base}as`];
}

const withoutAccents = (word: string) => word.normalize('NFD').replace(/\u0301/gu, '').normalize('NFC');

const isVerb = (word: string) => /(?:ar|er|ir|ír)$/u.test(word);

/** Each participle whose table puts another word first, with its verb, unless text uses it mostly as a noun. */
function participleVerbs(table: FormTable, verbs: readonly string[], counts: TokenCounts): Map<string, string> {
  const found = new Map<string, string>();
  for (const verb of verbs) {
    for (const participle of participlesOf(verb)) {
      const candidates = table.candidates(participle);
      if (!candidates || !candidates.includes(verb) || isVerb(candidates[0] ?? verb) || KEEP_OWN.has(participle)) continue;
      const noun = counts.nouns.get(participle) ?? 0;
      if (noun >= MIN_NOUN_COUNT && noun > (counts.verbOrAdjective.get(participle) ?? 0)) continue;
      found.set(participle, verb);
    }
  }
  return found;
}

/**
 * Endings that make a regular form of a word: a verb's gerund, a noun's plural (the noun "examinando", the gerund of
 * examinar), an adjective's feminine and plural forms (the noun "redonda", a whole note in music, and redondo's
 * feminine: Ane, 13 Dec 2026, "chico de cara redonda" wore redondo's level only while the panel was on it).
 */
const REGULAR_FORMS: Readonly<Record<string, (spelling: string, word: string) => boolean>> = {
  es: (spelling, word) =>
    (isVerb(word) && gerundsOf(word).includes(spelling)) ||
    [`${word}s`, `${word}es`, `${word.replace(/z$/u, 'c')}es`].includes(spelling),
};

/**
 * An adjective's other forms (REGULAR_FORMS' kin), which need some use in the treebanks as that word, more than as
 * the spelling itself: many are nouns of their own that the treebanks simply never met (lavadora, a washing machine,
 * is not lavador's feminine to a reader; pata, a paw, is not pato's).
 */
const ADJECTIVE_FORMS: Readonly<Record<string, (spelling: string, word: string) => boolean>> = {
  es: (spelling, word) => genderFormsOf(word).includes(spelling),
};
/** Tokens of the adjective a gender form needs in the treebanks (redonda: 3 as redondo, 2 as the noun). */
const MIN_ADJECTIVE_COUNT = 2;

/** Endings of a Spanish adjective's masculine form, each with its feminine (redondo: redonda; trabajador: trabajadora). */
const FEMININE_ENDINGS: readonly (readonly [string, string])[] = [
  ['o', 'a'], ['or', 'ora'], ['ón', 'ona'], ['án', 'ana'], ['ín', 'ina'], ['és', 'esa'], ['ote', 'ota'],
];

/** A Spanish adjective's feminine forms and masculine plural, from its masculine (redondo: redonda, redondas, redondos). */
function genderFormsOf(word: string): string[] {
  const found = FEMININE_ENDINGS.find(([masculine]) => word.endsWith(masculine));
  if (!found) return [];
  const feminine = word.slice(0, -found[0].length) + found[1];
  return word.endsWith('o') ? [feminine, `${feminine}s`, `${word}s`] : [feminine, `${feminine}s`];
}

/** A Spanish verb's gerunds, with and without the accent a pronoun after it adds (examinar: examinando). */
function gerundsOf(verb: string): string[] {
  const stem = verb.slice(0, -2);
  if (verb.endsWith('ar')) return [`${stem}ando`];
  return [`${stem}iendo`, `${stem}yendo`];
}

/**
 * Spellings the table lists first as words of their own that the treebanks hardly know as such (fewer than MIN_COUNT
 * tokens), with the one word they are a regular form of (REGULAR_FORMS).
 */
function rareOwnWords(language: string, table: FormTable, spellings: readonly string[], counts: TokenCounts): Map<string, string> {
  const regular = REGULAR_FORMS[language];
  const found = new Map<string, string>();
  if (!regular) return found;
  for (const spelling of spellings) {
    const candidates = table.candidates(spelling);
    if (!candidates || candidates[0] !== spelling || KEEP_OWN.has(spelling)) continue;
    if ((counts.own.get(spelling) ?? 0) >= MIN_COUNT) continue;
    const words = candidates.filter((word) => word !== spelling && regular(spelling, word));
    if (words.length === 1) found.set(spelling, words[0]!);
  }
  return found;
}

/**
 * Spellings the table lists first as words of their own that the treebanks use more often as an adjective they are a
 * form of, though too seldom for usualForms (fewer than MIN_COUNT tokens): "redonda", a whole note, and redondo's
 * feminine, "cara redonda" (Ane, 13 Dec 2026).
 */
function rareOwnAdjectiveForms(language: string, table: FormTable, spellings: readonly string[], counts: TokenCounts): Map<string, string> {
  const adjective = ADJECTIVE_FORMS[language];
  const found = new Map<string, string>();
  if (!adjective) return found;
  for (const spelling of spellings) {
    const candidates = table.candidates(spelling);
    if (!candidates || candidates[0] !== spelling || KEEP_OWN.has(spelling)) continue;
    const own = counts.own.get(spelling) ?? 0;
    const words = candidates.filter((word) => word !== spelling && adjective(spelling, word));
    const uses = (word: string) => counts.other.get(spelling)?.get(word) ?? 0;
    if (words.length === 1 && uses(words[0]!) >= MIN_ADJECTIVE_COUNT && uses(words[0]!) > own) found.set(spelling, words[0]!);
  }
  return found;
}

/** The dictionary forms a table file lists, one a line after its header. */
function lemmasOf(text: string): string[] {
  return text.split('\n').slice(1).map((line) => line.slice(0, line.indexOf(' ') < 0 ? line.length : line.indexOf(' '))).filter(Boolean);
}

/** Languages whose tables keep a noun's capital (Haar) while treebank lemmas are compared in lower case here. */
const CAPITAL_NOUNS = new Set(['de']);

/** The table with its dictionary forms in lower case, as this tool compares lemmas. */
function inLowerCase(table: FormTable): FormTable {
  return { ...table, candidates: (key) => table.candidates(key)?.map((lemma) => lemma.toLowerCase()) ?? null };
}

/** The table's own spelling of a lower-case dictionary form for the spelling (haar: Haar), the exact one first. */
function asTableSpells(table: FormTable, spelling: string, lemma: string): string {
  const candidates = table.candidates(spelling) ?? [];
  return candidates.find((found) => found === lemma) ?? candidates.find((found) => found.toLowerCase() === lemma) ?? lemma;
}

function main(): void {
  const [language, ...files] = process.argv.slice(2);
  const tablePaths = files.filter((file) => file.endsWith('.txt.gz'));
  const treebanks = files.filter((file) => file.endsWith('.conllu'));
  if (!language || tablePaths.length === 0 || treebanks.length === 0) throw new Error('usage: build-usual-forms <lang> <forms tables .txt.gz...> <.conllu files...>');
  KEEP_OWN = new Set(KEEP_OWN_BY_LANGUAGE[language] ?? []);
  const texts = tablePaths.map((path) => gunzipSync(readFileSync(path)).toString('utf8'));
  const asWritten = joinTables(texts.map(parseFormTable));
  const capitals = CAPITAL_NOUNS.has(language);
  const table = capitals ? inLowerCase(asWritten) : asWritten;
  const counts = countTokens(language, treebanks);
  const verbs = language === 'es' ? texts.flatMap(lemmasOf).filter(isVerb) : [];
  const spellings = [...new Set(texts.flatMap(formsOf))];
  const usual = new Map([
    ...usualComparedWord(table, counts),
    ...usualByDirectCount(table, counts),
    ...rareOwnWords(language, table, spellings, counts),
    ...rareOwnAdjectiveForms(language, table, spellings, counts),
    ...usualNounByLemma(table, spellings, counts),
    ...usualForms(language, table, counts),
    ...participleVerbs(table, verbs, counts),
  ]);
  const pairs = [...usual]
    .map(([spelling, lemma]) => [spelling, capitals ? asTableSpells(asWritten, spelling, lemma) : lemma] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const out = `src/forms/usual/${language}.txt`;
  writeFileSync(out, pairs.map(([spelling, lemma]) => `${spelling} ${lemma}\n`).join(''));
  console.log(`${out}: ${pairs.length} spellings`);
}

main();
