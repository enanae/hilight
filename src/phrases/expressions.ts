/**
 * Fixed expressions of several words: the entries English Wiktionary has for them ("a través de" through, "sin
 * embargo" however, "de repente" suddenly), each with its first definition, kept per language in
 * src/phrases/expressions/expressions-<lang>.txt (tools/build-expressions.mjs). A word read inside one is read as that expression
 * there: Practice asked "través" in "a través del vidrio" as "bend, turn", its own rare entry (Ane, 10 Dec).
 *
 * A word joined with an article is read as its two words ("del" is de + el), so "a través del vidrio" holds "a través
 * de". In Norwegian a verb's expression is found in any form of its first word, read through the table of forms:
 * "slår til" is "slå til", strike (Ane, 11 Dec 2026: the panel knew the phrase, but the page did not outline it), "ba
 * om" is "be om". Its verbs with a particle (slå til, stå opp, ta med) mean the expression in any form. Not in Spanish:
 * there a verb and the word after it are mostly their own words ("se fue de su casa" is not "ir de", to be about;
 * "se dio cuenta de" not "dar cuenta de", to finish off; "pasaba el tiempo", time went by, not "to hang out"); only
 * the expression as printed is found there.
 */
import { otherSpellings } from '../languages/words';
import { shortVowelsLeftOut } from '../languages/writing';
import { ARABIC_MARKS } from '../text/arabic-marks';
import { wordTypesNow } from '../dictionary/word-types';
import { wordLists } from '../text/word-lists';
import { watchedWordLists } from '../text/watched-word-lists';
import { formTable, modernForm } from '../forms/registry';
import { elidedAtEnd, elidedParts, tokenize, wordKey, type Token } from '../text/tokenizer';
import { partsOf } from '../text/joined-words';
import { isClauseEndParticle, separableParts } from '../text/particle-verbs';
import { readingDescriptionOf } from '../languages/reading/all';
import { known, type NotThisPhrase, type ReflexiveFacts, type ReflexivePronoun } from '../languages/shape';
import { expressionMatching, verbFacts } from '../text/verbs';
import { grammarLists, type GrammarLists } from '../text/grammar-lists';
import { verbsOf } from './english-verb-forms';
import { forms } from './forms';
import { grammarWords } from './grammar-words';
import { whenIdle } from '../browser-turns';

/** What may stand between the words of an expression: spaces only. */
export const ONLY_SPACES = /^[\s\u00a0]*$/u;

/**
 * Whether the gap between two words leaves them in one clause: spaces only, or spaces and an elided article or
 * pronoun that belongs to the next word ("à l'origine", "il s'est rendu compte": French and Italian expressions
 * with one were never found on the page, 14 Dec).
 */
export function inOneClause(gap: string, language: string): boolean {
  // A hyphen inside a word ("vis-à-vis", "qu'est-ce que") too: the page splits there, as the expressions are read.
  return ONLY_SPACES.test(gap) || gap === '-' || (elidedAtEnd(gap, language) !== null && ONLY_SPACES.test(gap.replace(/\S+$/u, '')));
}

/**
 * A printed word with the elided article or pronoun of the gap before it ("l'" and "origine"), as expressions are
 * written; after a hyphen, marked with it ("vis", "-à", "-vis"), so that "c'est ce que" is not "est-ce que".
 */
export function withElided(gap: string, printed: string, language: string): string {
  if (gap === '-') return `-${printed}`;
  const elided = elidedAtEnd(gap, language);
  return elided ? `${elided}${printed}` : printed;
}


/** How the language's expressions are matched (text/verbs.ts): any form of the first word, two words as printed... */
const matching = (language: string) => expressionMatching(language);

/** Where an expression's words stand together and are not the expression, in the language. */
const notThisPhrase = (language: string): NotThisPhrase => known(readingDescriptionOf(language)?.phrases?.notThisPhrase) ?? {};

/** A verb's dictionary form, by the language's ending (text/verbs.ts). */
const isInfinitive = (word: string, language: string) => verbFacts(language)?.infinitive.test(word) === true;
/**
 * Whether a printed word is an expression's word as written, also where a book leaves out the dots of ё (Russian
 * books mostly do: "все равно" is всё равно).
 */
function writtenAs(printed: string, word: string, language: string): boolean {
  return printed === word || (otherSpellings(language) === 'without the dots of ё' && printed === word.replaceAll('ё', 'е'));
}

/**
 * An Arabic word with the hamza on its alifs left out and a final ى for ي: news text writes من اجل and قبل ان for
 * من أجل and قبل أن (held-out Arabic, 17 Dec 2026, both missed by two judges). Only the words after an expression's
 * first are compared so; the first is read through its forms, which already try the spelling with hamza.
 */
const bareArabic = (word: string) => word.replace(/[أإآ]/gu, 'ا').replace(/ى$/u, 'ي');

/**
 * Languages whose dictionary writes a verb's expression with the verb last ("zur Verfügung stellen", "in Kauf nehmen"),
 * where a sentence puts the verb first, then maybe a few words, then the rest ("stellt ihm das Geld zur Verfügung"),
 * or the rest first and the verb last in any form ("..., die zur Verfügung stehen"; "in Kauf genommen"). A verb
 * with its particle apart ("nimmt ... in Kauf") is the same: the particle-free verb is the expression's.
 */
const isVerbLast = (language: string) => verbFacts(language)?.verbLast === true;

/**
 * The reflexive facts of a language whose dictionaries write a reflexive verb with its pronoun ("darse cuenta de",
 * "rendersi conto", "lembrar-se de", "se rendre compte"), while a book puts the pronoun before the verb as often ("me
 * he dado cuenta de"): found in any person, as Norwegian "seg" is (text/verbs.ts).
 */
function reflexiveVerbs(language: string): ReflexiveFacts | null {
  return matching(language).reflexiveVerbs ? (verbFacts(language)?.reflexive ?? null) : null;
}

/**
 * The verb of an expression that starts with a reflexive verb ("darse cuenta": dar; "se rendre compte": rendre), and
 * how many of its words it takes; null for any other expression.
 */
function reflexiveStart(pattern: readonly string[], language: string): { verb: string; words: number } | null {
  const rule = reflexiveVerbs(language);
  if (rule?.apart) return pattern[0] === rule.dictionary && pattern.length > 1 ? { verb: pattern[1]!, words: 2 } : null;
  const verb = reflexiveVerb(pattern[0]!, language);
  return verb ? { verb, words: 1 } : null;
}

/** The verb of a reflexive verb written joined ("darse": dar), or null. */
function reflexiveVerb(word: string, language: string): string | null {
  return reflexiveVerbs(language)?.verbOf(word) ?? null;
}

/**
 * A gerund, a participle or a command with its reflexive pronoun joined ("dándose", "mettendosi", "messosi",
 * "pónganse"). A form that only ends in the same letters has no pronoun: "messi a punto", "puse a" (26 Dec).
 */
const WITH_JOINED_PRONOUN = /(?:nd[oó]s[ei]|[ts][oaei]si|\p{L}{3}[ae]nse)$/u;

/** Whether the verb right after a reflexive pronoun can be in the pronoun's person (text/verbs.ts personEndings). */
function agrees(pronoun: string, verb: string, language: string): boolean {
  return verbFacts(language)?.reflexive?.personEndings?.[pronoun]?.test(verb) ?? true;
}

/** The most words between a reflexive pronoun and its verb: other pronouns and helping verbs ("se lo había dado"). */
const MAX_BEFORE_VERB = 2;

/** The most words an expression has, its own and those that stand for any words ("be * om"), a joined word read as two ("al": a + el). */
const MAX_WORDS = 8;
/** The most words that may stand between two of an expression's words: "så seg ikke for", "vil ikke bare gi seg". */
const MAX_INSERTED = 2;
/** The most words a "*" in an expression stands for: "be * om" in "ba den gamle mannen om hjelp". */
const MAX_ANY = 3;
/**
 * In an expression, the dictionary's reflexive pronoun ("seg") for the reflexive in any person ("være lei seg", found
 * in "er lei meg"), in a language that writes it so (text/verbs.ts reflexiveInAnyPerson).
 */
function isReflexive(word: string, language: string): boolean {
  return matching(language).reflexiveInAnyPerson === true && verbFacts(language)?.reflexive?.dictionary === word;
}
/**
 * Whether a printed pronoun can be the one the dictionary writes: any reflexive, but only "się" itself in Polish, where
 * it is the same for every person ("daje mi", gives me, is not "dać się").
 */
function canStandForReflexive(printed: string, language: string): boolean {
  const reflexive = verbFacts(language)?.reflexive;
  if (!reflexive) return false;
  const sameForEveryone = Object.keys(reflexive.pronouns).length === 1;
  return !sameForEveryone || printed === reflexive.dictionary;
}
const ANY = '*';
/** At an expression's end: no object follows ("være på #"; see tools/build-expressions.mjs). */
const NO_OBJECT = '#';

/** The lines of a file: expression to definition. */
export function parseExpressions(text: string): ReadonlyMap<string, string> {
  const found = new Map<string, string>();
  for (const line of text.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab > 0) found.set(line.slice(0, tab), line.slice(tab + 1).trim());
  }
  return found;
}

const files = wordLists(import.meta.glob('./expressions/*.txt', { query: '?raw', import: 'default' }), (text, language) => {
  const expressions = parseExpressions(text);
  indexWhenIdle(expressions, language);
  return expressions;
});

/** The language's expressions; an empty map when it has none, or they cannot be read. Never rejects. */
export async function loadExpressions(language: string): Promise<ReadonlyMap<string, string>> {
  return (await files.load(language)) ?? new Map<string, string>();
}

/** Whether the language's expressions are read, or it has none: until then an empty map may only mean they could not be read. */
export const expressionsSettled = files.settled;

/**
 * Builds the index of the expressions by first word in a pause, not at the reader's first tap: on a phone slowed
 * four times it took 15 to 35 ms of the tap (lookups:fetchAheadTargetOnASlowedPhone, 20 Dec 2026).
 */
function indexWhenIdle(expressions: ReadonlyMap<string, string>, language: string): void {
  if (expressions.size > 0) void whenIdle(5000).then(() => indexed(expressions, language));
}

/** The language's expressions as far as they have arrived (starting their load), or null; a screen draws again once they do. */
export const knownExpressions: (language: string) => ReadonlyMap<string, string> | null = watchedWordLists(files).watch;

/** An expression a word is read inside: its text and definition, and the first and last of the words it takes. */
export interface ExpressionAt {
  text: string;
  /** Its definition; with "(not)" before it when a word for "not" stands inside it ("så seg ikke for"). */
  definition: string;
  /** Indexes of the printed words it starts and ends in. */
  first: number;
  last: number;
  /** The printed words it takes, from first to last, as they stand ("fikk ikke lov til å gå"). */
  printed: string;
  /**
   * Set when the definition is a machine translation of another dictionary's explanation (Bokmålsordboka's, written
   * "~ " before it in the file): the expression's own part of its sentence's translation is better where there is one
   * (expression-meaning.ts).
   */
  machine?: true;
  /**
   * Set while it may be meant word by word, as an idiom whose words also make a plain phrase can be ("bajó la cabeza":
   * lowered her head, not followed orders): its words' own meanings come before it (expression-meaning.ts).
   */
  uncertain?: true;
  /** Set when it is a grammar pattern (grammar-patterns.ts): the pattern's id, which it is saved under as one phrase. */
  pattern?: string;
}

/** How a machine-translated definition starts in an expressions file. */
export const MACHINE = '~ ';
/**
 * How the definition of an expression whose words are mostly meant one by one starts in an expressions file (before
 * MACHINE, where both are there): "más que" is far more often "more than" than "except", "es más" "is more" than
 * "what's more", "var i" "was in" than "lasted". Counted by reading its uses in real text (tools/expression-usage.mjs).
 * Such an expression is found only where it stands alone between punctuation, maybe after "and" or "but" ("Es más,",
 * "¡A ver!", "Pues bien."), where it is the expression; a reader who selects its words still gets it.
 */
export const ALONE = '^ ';

/** Expressions with their verb turned to the front (isVerbLast), each with the expression as written. */
const turnedFrom = new Map<string, string>();
/** Those of them that end in a joined verb's particle, which ends its clause ("sah sich im Zimmer um"). */
const particleLast = new Set<string>();

/** The verb an expression ends in, in a language that writes it last (isVerbLast), where its definition is a verb's. */
function verbLast(text: string, expressions: ReadonlyMap<string, string>, language: string): string | null {
  if (!isVerbLast(language) || !text.includes(' ') || text.includes(ANY)) return null;
  const last = text.slice(text.lastIndexOf(' ') + 1);
  const definition = (expressions.get(text) ?? '').replace(ALONE, '').replace(MACHINE, '');
  if (!isInfinitive(last, language) || !/^to\s/iu.test(definition)) return null;
  // With "sein" (to be), two words of its own besides: "ist das letzte Gebiet" is no das letzte sein, "ist am Boden
  // zerstört" is am Boden zerstört sein (held-out UD German, 14 Dec).
  const grammar = grammarWords(language);
  // A verb spelt as an article ("sich einen": to agree) is the article far more often ("einen Schatz mit sich").
  if (grammarLists(language).has('articles', last)) return null;
  if (last === 'sein' && text.split(' ').slice(0, -1).filter((word) => !grammar(word)).length < 2) return null;
  // The infinitive's own marker alone before it makes no verb's expression: Dutch "te weten" (to wit) is not "weet te".
  // Nor does a pronoun alone, which is an expression only as written, as "Ha det!" is: "het gedaan" is no "het doen".
  const rest = text.split(' ').slice(0, -1);
  const marker = verbFacts(language)?.infinitiveMarker;
  if (rest.every((word) => word === marker)) return null;
  if (rest.length === 1 && !isReflexive(rest[0]!, language) && grammarLists(language).has('personal', rest[0]!)) return null;
  return last;
}

/** Whether an expression ends in a verb that is found in any form: German "zur Verfügung stehen", Turkish "devam etmek", Hindi "काम करना". */
function endsInVerb(text: string, expressions: ReadonlyMap<string, string>, language: string): boolean {
  if (verbLast(text, expressions, language) !== null) return true;
  return matching(language).anyFormOfLastVerb?.test(text) === true && isVerbs(expressions.get(text) ?? '');
}

/** Whether the word at `last` stands where it is no form of a verb: Hindi "की" before a noun is "of" (lastVerbOnlyBefore). */
function lastVerbIsAnotherWord(words: readonly string[], last: number, expression: string, language: string): boolean {
  if (expression.endsWith(` ${words[last]!}`)) return false;
  const before = matching(language).lastVerbOnlyBefore?.[words[last]!];
  const next = words[last + 1];
  return before !== undefined && next !== undefined && !before.has(next);
}

/** A reflexive verb with other words between its own, as a clause that ends in its verb has them: "sich sehr freut", "sich auf den Urlaub freut". */
function spreadOut(pronoun: string, others: readonly string[], verb: string, language: string): string[] {
  if (!isReflexive(pronoun, language)) return [];
  if (others.length === 0) return [`${pronoun} ${ANY} ${verb}`];
  const rest = others.join(' ');
  return [`${pronoun} ${rest} ${ANY} ${verb}`, `${pronoun} ${ANY} ${rest} ${verb}`, `${pronoun} ${ANY} ${rest} ${ANY} ${verb}`];
}

/**
 * An expression of a language that writes the verb last, as a sentence with the verb first may print it, each with
 * the verb it starts with: "zur Verfügung stellen" as "stellen zur verfügung" or with words between ("stellt ihm das
 * Geld zur Verfügung"); a reflexive verb with its pronoun after it ("sich setzen": "setzte sich"), also
 * with words between it and the rest ("sich lustig machen": "macht sich über sie lustig"); a joined verb with
 * its particle at the end of the clause ("sich umsehen": "sah sich im Zimmer um"); and a reflexive verb with more
 * words after it ("sich handeln um": "es handelte sich um").
 */
function turnedExpressions(text: string, expressions: ReadonlyMap<string, string>, language: string): { verb: string; turned: string; particle: boolean }[] {
  const turned: { verb: string; turned: string; particle: boolean }[] = [];
  const last = verbLast(text, expressions, language);
  if (last) {
    const rest = text.slice(0, text.lastIndexOf(' '));
    const [pronoun, ...others] = rest.split(' ');
    const afterPronoun = isReflexive(pronoun!, language) && others.length > 0 ? [`${last} ${pronoun} ${ANY} ${others.join(' ')}`] : [];
    for (const form of [`${last} ${rest}`, `${last} ${ANY} ${rest}`, ...afterPronoun]) turned.push({ verb: last, turned: form, particle: false });
    for (const form of spreadOut(pronoun!, others, last, language)) turned.push({ verb: underPronounAndVerb(pronoun!, last), turned: form, particle: false });
    const apart = separableParts(last, language);
    if (apart) {
      const { particle, verb } = apart;
      for (const form of [`${verb} ${rest} ${particle}`, `${verb} ${rest} ${ANY} ${particle}`, `${verb} ${ANY} ${rest} ${particle}`]) turned.push({ verb, turned: form, particle: true });
    }
    return turned;
  }
  const [first, second, ...more] = text.split(' ');
  if (isVerbLast(language) && first && second && more.length > 0 && !more.includes(ANY) && isReflexive(first, language) && isInfinitive(second, language) && isVerbs(expressions.get(text) ?? '')) {
    const rest = [first, ...more].join(' ');
    for (const form of [`${second} ${rest}`, `${second} ${ANY} ${rest}`]) turned.push({ verb: second, turned: form, particle: false });
  }
  return turned;
}

/** What a reflexive verb written last is listed under: German has more than a thousand that begin with "sich". */
const underPronounAndVerb = (pronoun: string, verb: string): string => `${pronoun} ${verb}`;

/** The expressions by their first word, for finding those that start at a word. Built once per file. */
const byFirstWord = new WeakMap<ReadonlyMap<string, string>, ReadonlyMap<string, readonly string[]>>();

function indexed(expressions: ReadonlyMap<string, string>, language: string): ReadonlyMap<string, readonly string[]> {
  let index = byFirstWord.get(expressions);
  if (!index) {
    const built = new Map<string, string[]>();
    const turnedHere = new Map<string, string>();
    const add = (first: string, text: string) => {
      const list = built.get(first);
      if (list) list.push(text);
      else built.set(first, [text]);
    };
    for (const text of expressions.keys()) {
      const first = text.slice(0, text.indexOf(' ') < 0 ? text.length : text.indexOf(' '));
      const lastVerb = isReflexive(first, language) ? verbLast(text, expressions, language) : null;
      add(lastVerb ? underPronounAndVerb(first, lastVerb) : first, text);
      // "n'importe quoi" starts with n' on the page, "vis-à-vis de" with vis.
      const lead = elidedParts(first, language)[0]!.split('-')[0]!;
      if (lead !== first) add(lead, text);
      // "darse cuenta de" is also found from "dado", whose dictionary form is dar; "se rendre compte" from "rendu".
      const verb = reflexiveStart(text.split(' '), language)?.verb;
      if (verb) add(verb, text);
      // "zur Verfügung stellen" is also found from "stellt", as "stellen zur verfügung" or with words between.
      for (const { verb, turned, particle } of turnedExpressions(text, expressions, language)) {
        // "sich anhängen" with its particle apart reads as "sich an hängen" turned: the one written apart wins. Decided
        // within this file: a turned form met in another file before (a second German list) is still indexed here.
        const before = turnedHere.get(turned);
        if (before !== undefined && before !== text && (particle || !particleLast.has(turned))) continue;
        if (before === undefined) add(verb, turned);
        turnedHere.set(turned, text);
        turnedFrom.set(turned, text);
        if (particle) particleLast.add(turned);
        else particleLast.delete(turned);
      }
    }
    byFirstWord.set(expressions, (index = built));
  }
  return index;
}

/** The dictionary forms a word may be a form of, in a language without a table of forms by its verbs' spelling too. */
function dictionaryForms(word: string, language: string, formsOf: (word: string) => string | readonly string[]): readonly string[] {
  const found = formsOf(word);
  const forms = typeof found === 'string' ? [found] : found;
  return matching(language).verbFormsFromSpelling ? [...forms, ...verbsOf(word)] : forms;
}

/** A word read one by one: the word (lower case), the printed word it comes from, and its dictionary form. */
interface Part {
  word: string;
  from: number;
  /** The printed word (lower case) when this part begins one joined from two ("al": a + el), whose expressions are listed under it. */
  joined?: string;
  /** The dictionary forms it may be a form of ("så": så, se, så the verb "sow"). */
  forms: readonly string[];
}

/** What the expressions with a reflexive that may begin at `start` are listed under: the dictionary's "sich" for "mich", with each verb after it. */
function reflexiveListsFrom(parts: readonly Part[], start: number, language: string): string[] {
  const reflexive = verbFacts(language)?.reflexive;
  if (!reflexive || !isReflexive(reflexive.dictionary, language) || !(parts[start]!.word in reflexive.pronouns)) return [];
  const after = parts.slice(start + 1).flatMap((part) => [part.word, ...part.forms]);
  return [reflexive.dictionary, ...after.map((verb) => underPronounAndVerb(reflexive.dictionary, verb))];
}

/** How an expression's words were found: the parts that are its own words (or the reflexive), and whether "not" stood inside. */
interface Found {
  own: number[];
  end: number;
  negated: boolean;
}

/**
 * Whether `pattern` (an expression's words) is found in `parts` from `at`: each word as printed or (`anyForm`) as the
 * dictionary form of the printed word, "seg" as the reflexive in any person, "*" as one to MAX_ANY words; up to
 * MAX_INSERTED short adverbs, a "not" or an object pronoun may stand before any but the first word.
 */
function match(pattern: readonly string[], parts: readonly Part[], at: number, anyForm: boolean, language: string, i = 0, own: number[] = [], negated = false, lastAny = false): Found | null {
  if (i === pattern.length) return { own, end: at - 1, negated };
  const lists = grammarLists(language);
  const word = pattern[i]!;
  if (word === NO_OBJECT) return at >= parts.length || !startsNounPhrase(parts[at]!.word, lists) ? { own, end: at - 1, negated } : null;
  // An object after the expression: one word at least, not taken into it.
  if (word === ANY && i === pattern.length - 1) return at < parts.length ? { own, end: at - 1, negated } : null;
  if (word === ANY) {
    for (let length = 1; length <= MAX_ANY && at + length <= parts.length; length++) {
      const found = match(pattern, parts, at + length, anyForm, language, i + 1, own, negated, lastAny);
      if (found) return found;
    }
    return null;
  }
  const beforeVowel = matching(language).beforeVowel;
  const fits = (part: Part, where: number) =>
    part.word === word || (i > 0 && beforeVowel?.[part.word] === word) || (i > 0 && otherSpellings(language) === 'without hamza' && bareArabic(part.word) === bareArabic(word)) || (isReflexive(word, language) && canStandForReflexive(part.word, language) && reflexiveHere(part.word, parts, where, own[0] ?? where, lists, language)) || (((i === 0 && anyForm) || (lastAny && i > 0 && i === pattern.length - 1 && !lists.has('personal', part.word))) && part.forms.includes(word));
  for (let skipped = 0; skipped <= (i === 0 ? 0 : MAX_INSERTED) && at + skipped < parts.length; skipped++) {
    const part = parts[at + skipped]!;
    if (fits(part, at + skipped)) {
      const inserted = parts.slice(at, at + skipped);
      const not = negated || inserted.some((p) => lists.has('negation', p.word));
      return match(pattern, parts, at + skipped + 1, anyForm, language, i + 1, [...own, at + skipped], not, lastAny);
    }
    // An object pronoun may stand inside ("ba meg om"), but not the reflexive: "vendte seg til" is vende seg til,
    // never vende til (Undset's Jenny, 14 Dec: "styrte sig over" read as styre over, to rule over).
    const pronoun = lists.has('reflexive', part.word);
    if (pronoun && reflexiveHere(part.word, parts, at + skipped, own[0] ?? at, lists, language)) return null;
    // A "not" inside an expression negates its verb ("får ikke lov": (not) allowed; "for ikke å", "det ikke finnes").
    // An expression with no word that inflects has no verb to negate, and a "not" there makes another phrase: "noch
    // nicht einmal" is not even, never noch einmal (again); "dies nicht und das" is no dies und das.
    if (lists.has('negation', part.word) && !inflects(pattern, language)) return null;
    // That object pronoun is the verb's, so it stands after the expression's verb: "el paso del tiempo nos ha dejado"
    // (time has left us) has no "tiempo ha" (long ago) in it (held-out Spanish, 14 Dec).
    const verbBefore = pattern.slice(0, i).some((before) => isInfinitive(before, language)) || verbFacts(language) === null;
    const insertable = lists.has('between', part.word) || lists.has('negation', part.word) || (pronoun && verbBefore);
    if (!insertable || lists.has('infinitive-before', part.word)) return null;
  }
  return null;
}

/** Whether one of an expression's words inflects (its form table lists forms for it); true without a table. */
function inflects(pattern: readonly string[], language: string): boolean {
  const table = formTable(language);
  return table === null || pattern.some((word) => (table.formsOf(word)?.length ?? 0) > 1);
}

/**
 * Whether `word` at `where` stands for an expression's "seg": the reflexive itself, or a pronoun of another person
 * whose subject is in the clause before it ("jeg er lei meg"), the person spoken to in an order with the verb first
 * ("Skynd deg!"), or the speaker, left out ("Gleder meg til helgen"). "Hun ga meg" and "Gi meg boken" are not "gi seg"
 * (to give up).
 */
function reflexiveHere(word: string, parts: readonly Part[], where: number, verbAt: number, lists: GrammarLists, language: string): boolean {
  if (!lists.has('reflexive', word)) return false;
  const subject = lists.subjectOf(word);
  if (subject === undefined) return true;
  const pronoun = verbFacts(language)?.reflexive?.pronouns[word];
  const before = parts.slice(0, where).map((part) => part.word);
  // Dutch "je" is also "you": beginning the expression, it is reflexive only right after that ("als je je vergist").
  if (word === subject && verbAt === where) return before.at(-1) === subject;
  const ordered = verbAt === 0 && where > 0 && pronoun?.persons.some((person) => person.startsWith('2'));
  return ordered || before.includes(subject) || leavesOutSubject(before, pronoun?.subjectLeftOut);
}

/** Whether these words, right before a reflexive pronoun, begin a sentence that has left out its subject ("Har gledet meg"). */
function leavesOutSubject(before: string[], leftOut: ReflexivePronoun['subjectLeftOut']): boolean {
  if (!leftOut) return false;
  return leftOut.verbs.has(before.at(-1) ?? '') && before.slice(0, -1).every((word) => leftOut.after.has(word));
}

/**
 * Whether the words before `at` say a noun stands there: right after an article or a preposition, or after an article
 * and an adjective ("en liten trap"), or after a word other than a grammar word that real text nearly always follows
 * with a noun ("finne spor av" is a trace, not spore av; "dra nytte av" is use, not nyte av; counted in
 * src/text/grammar/<lang>.txt). Grammar words on that list are left out: "litt fik øinene op for" was right.
 */
function inNounPlace(words: readonly string[], at: number, language: string, lists: GrammarLists): boolean {
  const before = (k: number) => (at - k >= 0 ? modernForm(language, words[at - k]!.toLocaleLowerCase(language)) : '');
  const last = before(1);
  // French "en" before a verb's -ant form makes the gerund ("en jetant un coup d'œil"), no noun; so does an English
  // preposition before -ing ("by taking part in", "without giving up").
  const verb = notThisPhrase(language).verbAfterPreposition;
  const afterIt = verb !== undefined && (verb.preposition === undefined ? lists.has('prepositions', last) : last === verb.preposition);
  if (afterIt && verb.ending.test(words[at]!.toLocaleLowerCase(language))) return false;
  if (lists.has('articles', last) || lists.has('prepositions', last)) return true;
  if (lists.has('noun-after', last) && !lists.has('grammar', last)) return true;
  return lists.has('articles', before(2)) && lists.has('before-noun', last);
}

/** Whether the word at `at` follows a word after which a word that is also a noun is one (ExpressionMatching.noVerbAfter). */
function afterNounMarker(words: readonly string[], at: number, language: string): boolean {
  const before = matching(language).noVerbAfter;
  return at > 0 && before !== undefined && before.includes(words[at - 1]!.toLocaleLowerCase(language));
}

/** Whether a definition, as stored, defines a verb ("To constitute, to compose."). */
const isVerbs = (stored: string): boolean => /^to\s/iu.test(stored.replace(ALONE, '').replace(MACHINE, ''));

/**
 * Whether an expression starts with a verb: by the ending of its first word, or, in a language whose verbs have no
 * ending of their own (English), by its definition ("take place": to happen; not "more or less" or "to the end").
 */
function startsWithVerb(first: string, text: string, expressions: ReadonlyMap<string, string>, language: string): boolean {
  if (verbFacts(language)) return isInfinitive(first, language);
  return isVerbs(expressions.get(text) ?? '');
}

/**
 * Whether the reflexive at `end` follows a verb that takes a bare infinitive (la, late: grammar list
 * "bare-infinitive") and comes before an infinitive: the next word, past a "not" or a short adverb, that is its own
 * dictionary form, no grammar word and a verb ("lot seg ikke imponere", "lot seg falle"; not "la seg ned", "la seg
 * bakover"). The present tense in -r is Norwegian's: the rule is for the languages whose list names la/late.
 */
function beforeInfinitive(parts: readonly Part[], end: number, first: string, verb: Part, language: string): boolean {
  const lists = grammarLists(language);
  if (![first, verb.word, ...verb.forms].some((word) => lists.has('bare-infinitive', word))) return false;
  let next = end + 1;
  while (parts[next] && (lists.has('negation', parts[next]!.word) || lists.has('between', parts[next]!.word))) next++;
  const after = parts[next];
  if (after === undefined || lists.has('grammar', after.word) || !after.forms.includes(after.word)) return false;
  // A verb: its infinitive ends in a vowel and has a present tense in -r ("gjette": gjetter, "se": ser), unlike an
  // adverb ("la seg bakover", "la seg straks", whose "strakser" is a noun's plural).
  const own = formTable(language)?.formsOf(after.word) ?? [];
  return /[aeiouyæøå]$/u.test(after.word) && (own.includes(`${after.word}r`) || own.includes(`${after.word}er`));
}

/** Whether a word after a preposition starts its object: any word but a short adverb, a "not" or a conjunction-like grammar word. */
function startsNounPhrase(word: string, lists: GrammarLists): boolean {
  if (lists.has('between', word) || lists.has('negation', word)) return false;
  if (!lists.has('grammar', word)) return true;
  return lists.has('articles', word) || lists.has('articles-or-pronouns', word) || lists.has('personal', word) || lists.has('prepositions', word) || lists.has('reflexive', word);
}

/**
 * The words of each expression as read through joined words, per language, worked out once: an expression's text and
 * the language's lists of joined and reflexive words are all they depend on, and the same expressions were split again
 * for every word the panel opened (Next word included: a twentieth of a second at a phone's speed).
 */
const readsThroughJoined = new Map<string, { lists: GrammarLists; facts: ReturnType<typeof verbFacts>; reads: Map<string, readonly string[]> }>();

/** An expression's words, with a word joined from two read as its two ("al principio": a, el, principio), as the page's words are. */
function readThroughJoined(text: string, language: string): readonly string[] {
  const lists = grammarLists(language);
  const facts = verbFacts(language);
  let kept = readsThroughJoined.get(language);
  if (!kept || kept.lists !== lists || kept.facts !== facts) {
    kept = { lists, facts, reads: new Map() };
    readsThroughJoined.set(language, kept);
  }
  let read = kept.reads.get(text);
  if (read === undefined) {
    read = splitThroughJoined(text, language);
    kept.reads.set(text, read);
  }
  return read;
}

function splitThroughJoined(text: string, language: string): string[] {
  return text
    .split(' ')
    .flatMap((word) => (word === ANY || word === NO_OBJECT || isReflexive(word, language) ? [word] : elidedParts(word, language).flatMap(hyphenPieces).flatMap((piece) => partsOf(piece, language))));
}

/** A hyphenated word's pieces as the page gives them: "vis-à-vis" is vis, -à, -vis (see withElided). */
function hyphenPieces(word: string): string[] {
  return word.split('-').map((piece, i) => (i === 0 ? piece : `-${piece}`)).filter((piece) => piece !== '' && piece !== '-');
}

/** An expression as a reader sees it: "*" for any words as "…", and none for the object after it ("be om *": be om). */
export function shown(text: string): string {
  return text.replace(/ [*#]$/u, '').replaceAll(' * ', ' … ');
}

/**
 * The expression that holds the printed word at `index` among `words` (a sentence's or a paragraph's words, in order)
 * as one of its own words, or null: of several, the one with the most own words, then the one that starts first. A
 * joined word counts as its two words, and the expression may take either of them ("a través del": the "de" of del).
 */
export function expressionAt(...asked: Parameters<typeof expressionWithOwnWords>): ExpressionAt | null {
  return expressionWithOwnWords(...asked)?.expression ?? null;
}

/** As expressionAt, with the indexes of the printed words that are the expression's own ("kam keiner ums Leben": not keiner). */
function expressionWithOwnWords(
  words: readonly string[],
  index: number,
  language: string,
  expressions: ReadonlyMap<string, string>,
  formsOf: (word: string) => string | readonly string[] = (word) => forms.candidates(language, word),
  spellingOf: (word: string) => string = (word) => modernForm(language, word),
): { expression: ExpressionAt; ownWords: ReadonlySet<number> } | null {
  if (expressions.size === 0 || index < 0 || index >= words.length) return null;
  const { anyFormOfFirstWord: anyForm = false, anyFormOfLastVerb } = matching(language);
  const parts: Part[] = [];
  words.forEach((printed, from) => {
    // A book in an older spelling is read in today's ("satte sig ned" is sette seg ned): the lists are in today's.
    // One word then may be two today ("istand": i stand).
    // Arabic books often have every vowel mark; the list, like saved words, is written without vowel marks.
    const lower = printed.toLocaleLowerCase(language).replace('’', "'");
    const word = spellingOf(shortVowelsLeftOut(language) ? lower.replace(ARABIC_MARKS, '') : lower);
    word.split(' ').flatMap((one) => elidedParts(one, language)).flatMap((piece) => partsOf(piece, language)).forEach((part, k, all) => {
      parts.push({ word: part, from, forms: anyForm || anyFormOfLastVerb ? dictionaryForms(part, language, formsOf) : [], ...(k === 0 && all.length > 1 && { joined: word }) });
    });
  });
  const byFirst = indexed(expressions, language);
  let best: { expression: ExpressionAt; ownWords: ReadonlySet<number>; own: number } | null = null;
  let longestNotAlone = 0;
  for (let start = 0; start < parts.length && parts[start]!.from <= index; start++) {
    const part = parts[start]!;
    // Never from the second half of a printed word whose first half is a preposition joined to an article ("do que":
    // de + o, "nello stesso": in + lo) or an elided article ("l'altro che"): that half belongs to the word after it
    // ("mais preocupante do que" is than, not "o que", what; held-out Portuguese and Italian, 15 Dec).
    if (startsInsideWord(parts, start, language)) continue;
    // An expression that starts with a joined word is listed under it ("al principio"), and read through it as the
    // page is: "Al principio" never matched (Ane, 12 Dec), nor did "al menos", "au moins" or "zum Beispiel".
    const candidates = new Set([part.word, ...part.forms, ...(part.joined ? [part.joined] : []), ...reflexiveListsFrom(parts, start, language)].flatMap((form) => byFirst.get(form) ?? []));
    for (const text of candidates) {
      let pattern = readThroughJoined(text, language);
      if (pattern.length > MAX_WORDS) continue;
      // A reflexive verb written joined ("darse cuenta de"): its pronoun joined to the printed verb ("dándose"), or
      // standing before it ("me he dado cuenta de"), which then begins the expression.
      let pronounAt: number | null = null;
      const reflexiveExpression = reflexiveStart(pattern, language) !== null;
      const reflexive = part.word === pattern[0] ? null : reflexiveExpression ? reflexiveStart(pattern, language) : null;
      const verb = reflexive?.verb;
      if (reflexive) {
        if (!part.forms.includes(reflexive.verb) && part.word !== reflexive.verb) continue;
        if (reflexive.words === 2 || (reflexiveVerb(part.word, language) === null && !WITH_JOINED_PRONOUN.test(part.word))) {
          pronounAt = reflexivePronounBefore(parts, start, language);
          if (pronounAt === null) continue;
        }
        pattern = [part.word, ...pattern.slice(reflexive.words)];
      }
      // A verb-last expression as written ("zur Verfügung stehen") takes its verb in any form at its end.
      const asWritten = turnedFrom.get(text) ?? text;
      const verbAtEnd = (asWritten === text || isReflexive(pattern[0]!, language)) && endsInVerb(asWritten, expressions, language);
      const matched = match(pattern, parts, start, anyForm, language, 0, [], false, verbAtEnd);
      const found = matched && pronounAt !== null ? { ...matched, own: [pronounAt, ...matched.own] } : matched;
      if (!found || !found.own.some((at) => parts[at]!.from === index)) continue;
      // "mich" for "sich" is no other form: it stands for the pronoun itself.
      const anotherForm = !writtenAs(part.word, pattern[0]!, language) && !isReflexive(pattern[0]!, language);
      // A verb with a pronoun is an expression in its own form only: "Ha det!" is goodbye, "Hadde det vært" is not.
      // The reflexive is the exception: "satte sig" is sette seg in any form (Undset's Jenny, 14 Dec).
      const ownWords = pattern.filter((word) => word !== ANY && word !== NO_OBJECT);
      const pronoun = ownWords[1];
      if (ownWords.length === 2 && anotherForm && !isReflexive(pronoun!, language) && grammarLists(language).has('personal', pronoun!)) continue;
      // "la seg" / "late seg" before an infinitive lets oneself be done to ("lot seg ikke lure": would not be fooled):
      // the reflexive belongs to the infinitive, not to "late seg" (to idle) or legge seg (Ane's modern books, 14 Dec).
      if (ownWords.length === 2 && isReflexive(pronoun!, language) && beforeInfinitive(parts, found.end, pattern[0]!, part, language)) continue;
      // A word met only as a form of the expression's first word, where a noun stands ("en liten trap ned" is a
      // staircase, not trappe ned; "med lys ut" is light, not lyse ut), is not that word (Undset's Jenny, 14 Dec).
      const lists = grammarLists(language);
      if (anotherForm && !lists.has('grammar', pattern[0]!) && inNounPlace(words, part.from, language, lists)) continue;
      if (part.word === pattern[0] && afterNounMarker(words, part.from, language) && isVerbs(expressions.get(asWritten) ?? '')) continue;
      if (anotherForm && !verb && matching(language).twoWordsAsPrinted && ownWords.length === 2 && grammarWords(language)(ownWords[1]!)) continue;
      if (!verb && anotherForm && matching(language).onlyVerbsInAnyForm && !startsWithVerb(pattern[0]!, asWritten, expressions, language)) continue;
      // A "not" that is a verb (Finnish "ei", which takes the person: en, et, emme) is an expression in its own form
      // only: "ei käy" is no way, "toista kertaa en käy" is I won't go a second time (held-out Finnish, 14 Dec).
      if (anotherForm && lists.has('negation', pattern[0]!)) continue;
      // A pronoun is itself, never a form of another word ("nos importa" is not "no importa"); so is a preposition
      // ("för sig själv" is for himself, not föra sig, to behave; held-out Swedish novel, 15 Dec).
      if (anotherForm && pronounAt === null && (lists.has('personal', part.word) || lists.has('prepositions', part.word))) continue;
      // Nor is a spelling that real text never uses as a form of the expression's first word (counted word types,
      // src/dictionary/word-types.ts): "før dere" is before you, never føre seg, though "før!" is føre's command.
      // Where it begins the sentence it may be a command, which real text seldom has: "Sett deg!" is sette seg.
      if (anotherForm && pronounAt === null && start > 0 && neverFormOf(part.word, pattern[0]!, language)) continue;
      // An expression takes whole printed words, but for an article joined to its last ("a través del": de + el):
      // "bragt istand" (i stand, older spelling) is no bringe i, to bring into (Markens grøde, 14 Dec).
      if (endsInsideWord(parts, found.end, language)) continue;
      // Nor where its last word begins a longer expression, with two words of its own that are no grammar words, that
      // goes on past it ("stare all'aria aperta" is all'aria aperta, not stare a; "sett på år och dag" is for ages,
      // not se på). "je n'ai besoin de rien" stays avoir besoin de: "de rien" is grammar words only.
      // Nor where a word of its own inside a clause is printed with a capital the expression does not have: a name
      // ("à la Place des Victoires", "membro da GEMA") or the polite "De" of Danish ("Bliver De her" is not "de her").
      if (namedInside(words, found.own.map((at) => parts[at]!.from), asWritten, language)) continue;
      if (nounForVerb(words, found.own.map((at) => parts[at]!), asWritten, expressions.get(asWritten) ?? '', language)) continue;
      if (particleAtEnd(words, parts[found.end]!.from, particleLast.has(text) ? text : asWritten, language)) continue;
      if (particleLast.has(text) && !endsClause(words, parts[found.end]!.from, language)) continue;
      if (isVerbLast(language) && verbLookalike(words, found.own.map((at) => parts[at]!), pattern, asWritten, language)) continue;
      if ((turnedFrom.has(text) || verbAtEnd) && reflexiveOfAnother(words, found.own.map((at) => parts[at]!.from), language)) continue;
      if (turnedFrom.has(text) && !particleLast.has(text) && joinedVerbAtEnd(words, found.end, language)) continue;
      if (turnedFrom.has(text) && joinsClauses(words, parts[found.own[0]!]!.from, parts[found.end]!.from, found.own.map((at) => parts[at]!.from), language)) continue;
      if (passiveBy(words, found.own.map((at) => parts[at]!), pattern, expressions.get(asWritten) ?? '', language)) continue;
      if (anotherVerbsForm(words, parts[found.own[0]!]!, pattern[0]!, language)) continue;
      if (participleBeforeParticle(found.own.map((at) => parts[at]!), pattern, language)) continue;
      if (part.word !== pattern[0] && prefixedForm(part.word, pattern[0]!, language)) continue;
      const tail = found.own.at(-1)!;
      if (tail > found.own[0]! && longerFrom(parts, tail, found.end, byFirst, anyForm, language)) continue;
      // Where a reflexive verb is found with its pronoun, it beats the verb alone ("me he dado cuenta de" is darse
      // cuenta, to realise, not dar cuenta de, to finish off), also where the verb alone takes one more word of its own
      // ("al darse cuenta de su soledad": held-out Spanish novel, 15 Dec).
      const own = found.own.length + (reflexiveExpression ? 1.5 : 0);
      if (best && own <= best.own) continue;
      const stored = expressions.get(asWritten)!;
      const first = parts[found.own[0]!]!.from;
      const last = parts[found.end]!.from;
      // A command or exclamation ("au pied": to heel!) is no command where it begins a longer phrase with "of" ("au
      // pied de l'escalier", "une bonne chance de s'en tirer"; Harry Potter in French, 14 Dec).
      const next = words[last + 1]?.toLocaleLowerCase(language).replace('’', "'") ?? '';
      if (/!\s*$/u.test(stored) && [next, next.replace(/'.*/u, "'")].some((word) => notThisPhrase(language).exclamationNotBefore?.has(word))) continue;
      if (wantsMoodAfter(asWritten, words.slice(last + 1, last + 3), language)) continue;
      if (wrongAfter(asWritten, words.slice(0, first), language) || wrongBefore(asWritten, words[last + 1], language)) continue;
      if (anotherWithCapital(words, first, last, asWritten, language) || lastVerbIsAnotherWord(words, last, asWritten, language)) continue;
      const alone = stored.startsWith(ALONE);
      // A longer one found only standing alone still keeps the shorter ones inside it away: "så godt som ingenting" is
      // as good as nothing, not "så som", such as (held-out Norwegian novel, 15 Dec).
      if (alone && !standsAlone(words, first, last, language)) {
        longestNotAlone = Math.max(longestNotAlone, own);
        continue;
      }
      const written = alone ? stored.slice(ALONE.length) : stored;
      const machine = written.startsWith(MACHINE);
      const definition = machine ? written.slice(MACHINE.length) : written;
      best = {
        expression: {
          text: shown(asWritten),
          definition: found.negated ? `(not) ${definition}` : definition,
          first,
          last,
          printed: words.slice(first, last + 1).join(' ').replaceAll(' -', '-'),
          ...(machine ? { machine: true as const } : {}),
        },
        ownWords: new Set(found.own.map((at) => parts[at]!.from)),
        own,
      };
    }
  }
  return best && best.own >= longestNotAlone ? best : null;
}

/**
 * Whether a verb + "by" expression ("skrive af", to copy) was found where the verb is a passive with the word for "by"
 * right after it: "skrevet af komponister" is written by composers, "skrives av" is written by, for every verb (held-out
 * Danish and Norwegian, 15 Dec). An expression whose definition is itself a passive with "by" ("fascinere av": to be
 * fascinated by) is kept.
 */
function passiveBy(words: readonly string[], own: readonly Part[], pattern: readonly string[], definition: string, language: string): boolean {
  const { passive } = notThisPhrase(language);
  const [verb, by] = own;
  if (!passive || !verb || !by || pattern[1] !== passive.by || by.word !== passive.by || by.from !== verb.from + 1) return false;
  if (verb.word === pattern[0] || /\bby\b/u.test(definition)) return false;
  if (verb.word.endsWith('s') && !pattern[0]!.endsWith('s')) return true;
  if (!passive.participle.test(verb.word)) return false;
  const before = words.slice(Math.max(0, verb.from - 4), verb.from).map((word) => word.toLocaleLowerCase(language));
  return before.some((word) => passive.helpers.has(word));
}

/**
 * Whether, in a Scandinavian language, the printed word does not begin as the expression's verb does and so is a longer
 * verb ending in one of its forms: "mottogs vid" is motta (received), not ta vid (held-out Swedish novel, 15 Dec).
 */
function prefixedForm(printed: string, verb: string, language: string): boolean {
  const others = notThisPhrase(language).verbsWithOtherFirstLetter;
  if (!others || others.has(verb)) return false;
  return printed[0] !== verb[0];
}

/**
 * Whether a Swedish verb + particle expression ("slå på", to turn on) was found with the verb as a strong past
 * participle (-en, -na) and the particle right after it: Swedish writes the participle of a particle verb as one word
 * ("påslagen"), so "slagen på den marken" is beaten on that ground (held-out Swedish novel, 15 Dec).
 */
function participleBeforeParticle(own: readonly Part[], pattern: readonly string[], language: string): boolean {
  const { strongParticiple } = notThisPhrase(language);
  if (!strongParticiple) return false;
  const [verb, particle] = own;
  if (!verb || !particle || own.length !== 2 || particle.from !== verb.from + 1 || verb.word === pattern[0]) return false;
  return strongParticiple.test(verb.word) && !strongParticiple.test(pattern[0]!) && grammarLists(language).has('prepositions', particle.word);
}

/** Whether the printed form of the expression's verb is another verb's here: "satt på" is sat on, not sätta på (formOnlyAfter). */
function anotherVerbsForm(words: readonly string[], printed: Part, verb: string, language: string): boolean {
  const needed = notThisPhrase(language).formOnlyAfter?.[verb]?.[printed.word];
  return needed !== undefined && !words.slice(0, printed.from).some((word) => needed.has(word.toLocaleLowerCase(language)));
}

/** Whether the expression is meant only before a verb of a shape that no word right after it has. */
function wantsMoodAfter(expression: string, after: readonly string[], language: string): boolean {
  const shape = notThisPhrase(language).onlyBeforeVerb?.[expression];
  if (!shape) return false;
  return !after.some((word) => shape.test(word.toLocaleLowerCase(language)));
}

/** Whether the words before an expression in its clause show that it is not meant. */
function wrongAfter(expression: string, before: readonly string[], language: string): boolean {
  const { onlyAtStart, notAfter, onlyWithEarlier } = notThisPhrase(language);
  if (before.length > 0 && onlyAtStart?.has(expression)) return true;
  const earlier = before.map((word) => word.toLocaleLowerCase(language));
  if (earlier.length > 0 && notAfter?.[expression]?.has(earlier.at(-1)!)) return true;
  const needed = onlyWithEarlier?.[expression];
  return needed !== undefined && !earlier.some((word) => needed.has(word));
}

/** Whether the word after an expression, if any, shows that it is not meant. */
function wrongBefore(expression: string, next: string | undefined, language: string): boolean {
  const { onlyAtEnd, notBefore } = notThisPhrase(language);
  if (next === undefined) return false;
  const word = next.toLocaleLowerCase(language);
  if (notBefore?.[expression]?.has(word)) return true;
  if (!onlyAtEnd?.has(expression)) return false;
  return grammarLists(language).has('articles', word) || !grammarWords(language)(word);
}

/** Whether the last word is printed with a capital that makes it another expression: German "ein Paar" is a pair. */
function anotherWithCapital(words: readonly string[], first: number, last: number, expression: string, language: string): boolean {
  return last > first && notThisPhrase(language).notWithCapital?.[expression] === words[last];
}

/** Whether the counted word types know the spelling, and never as a form of `word` (nor as `word` itself). */
function neverFormOf(spelling: string, word: string, language: string): boolean {
  const uses = wordTypesNow(language)?.get(spelling);
  return uses !== undefined && !uses.some((use) => use.endsWith(`@${word}`));
}

/** Whether the part at `start` is the second half of a contraction ("do": de + o) or follows an elided article ("l'"). */
function startsInsideWord(parts: readonly Part[], start: number, language: string): boolean {
  const before = parts[start - 1];
  if (!before || before.from !== parts[start]!.from) return false;
  // An elided word ("qu'", "d'", "l'") is marked joined too: of those, only the article "l'" keeps the next to itself.
  if (!before.word.endsWith("'")) return before.joined !== undefined;
  return grammarLists(language).has('articles-or-pronouns', before.word);
}

/**
 * Whether a word of an expression's own, after the first word of its clause, is printed with a capital that the
 * expression as written does not have: then it is a name, or a word the capital sets apart. Where nouns take a capital,
 * only the polite "you" does ("De", "Sie"). Not in a clause written all or mostly in capitals (a heading, a shout), nor
 * for one letter.
 */
function namedInside(words: readonly string[], own: readonly number[], written: string, language: string): boolean {
  if (written !== written.toLocaleLowerCase(language)) return false;
  const lower = (word: string) => word.toLocaleLowerCase(language);
  const polite = notThisPhrase(language).politeYou;
  const capital = (word: string) => word.length > 1 && word[0] !== lower(word[0]!);
  if (words.every((word) => word === word.toLocaleUpperCase(language))) return false;
  const capitals = words.slice(1).filter(capital).length;
  if (capitals >= 2 && capitals * 2 > words.length - 1) return false;
  const apart = (word: string) => capital(word) && (polite === undefined || lower(word) === polite);
  return own.some((at) => at > 0 && apart(words[at]!));
}

/**
 * Whether, in a language that writes nouns with a capital, a word of the expression's own printed with one inside its
 * clause is no such word: it was read as a form of another ("Arbeit an" is work on, a noun, not an arbeiten, to work
 * on), or it is the noun spelt as the verb the expression ends in ("das Abkommen von Paris" is an agreement, not von
 * abkommen, to stray from).
 */
function nounForVerb(words: readonly string[], own: readonly Part[], written: string, definition: string, language: string): boolean {
  if (notThisPhrase(language).politeYou === undefined) return false;
  const listed = written.split(' ');
  const verb = isVerbs(definition) && isInfinitive(listed.at(-1)!, language) ? listed.at(-1) : undefined;
  return own.some(({ from, word }) => from > 0 && words[from]![0] !== words[from]![0]!.toLocaleLowerCase(language) && (word === verb || !listed.includes(word)));
}

/**
 * Whether a German expression written with its verb last ends, as found, in its preposition with no word for it to
 * govern after it: then it is the verb's separable part ("stand gleich auf und": aufstehen, to get up, not auf stehen,
 * to fancy). Held-out German novel, 15 Dec.
 */
function particleAtEnd(words: readonly string[], last: number, written: string, language: string): boolean {
  const { particleEndsClause } = notThisPhrase(language);
  if (!particleEndsClause || written.split(' ').length < 2) return false;
  const lists = grammarLists(language);
  const word = words[last]!.toLocaleLowerCase(language);
  if (!lists.has('prepositions', word) || written.split(' ').at(-1) === word) return false;
  const next = words[last + 1]?.toLocaleLowerCase(language);
  return next === undefined || lists.has('conjunctions', next) || particleEndsClause.has(next);
}

/**
 * Whether, in a language that writes the verb last, the word found as the expression's verb in another form is no verb
 * there (held-out German novels, 17 Dec): a noun, printed with a capital inside the clause ("Arbeit ist für uns" is no
 * sich arbeiten); or a word spelt as the verb's bare stem, which is a command only at the start of the clause before
 * its pronoun ("Setz dich!", "halt Sie das Maul", but "sich schon", "weit von sich", "gleich wendete er sich" are
 * no schonen, weiten, gleichen).
 */
function verbLookalike(words: readonly string[], own: readonly Part[], pattern: readonly string[], written: string, language: string): boolean {
  const writtenWords = written.split(' ');
  const verb = writtenWords.at(-1)!;
  const found = own.find((part) => part.word !== verb && part.forms.includes(verb) && !pattern.includes(part.word));
  if (!found) return false;
  const printed = words[found.from]!;
  if (found.from > 0 && printed !== printed.toLocaleLowerCase(language)) return true;
  const bareStem = found.word === verb.replace(/e?n$/u, '');
  const following = words[found.from + 1] ?? '';
  const next = following.toLocaleLowerCase(language);
  // After its pronoun it is never a command, and right before a noun an adjective: "mir die gleiche Tasse" is no sich gleichen.
  if (found === own.at(-1)) return bareStem || following !== next;
  if (!bareStem) return false;
  const lists = grammarLists(language);
  return !lists.has('reflexive', next) && !lists.has('personal', next);
}

/**
 * Whether the reflexive pronoun a verb's expression takes belongs to another word: a preposition right before it
 * ("sprach er vor sich hin" is vor sich hin, not sich sprechen; "für mich gefunden" is not sich finden), or the infinitive
 * after it at the end of the clause ("fühlte nur Ahnung sich regen" is sich regen, not sich fühlen).
 */
function reflexiveOfAnother(words: readonly string[], own: readonly number[], language: string): boolean {
  const lists = grammarLists(language);
  const at = own.find((k) => lists.has('reflexive', words[k]!.toLocaleLowerCase(language)));
  if (at === undefined) return false;
  const before = words[at - 1]?.toLocaleLowerCase(language);
  if (before !== undefined && !own.includes(at - 1) && lists.has('prepositions', before)) return true;
  const after = words[at + 1]?.toLocaleLowerCase(language);
  return after !== undefined && at + 2 === words.length && !own.includes(at + 1) && isInfinitive(after, language);
}

/**
 * Whether an expression found with its verb turned to the front takes in "and", "or" or "but" between its words: it
 * then reaches into the next clause ("sich zu freuen und beschäftigte sich" is no freuen … sich).
 */
function joinsClauses(words: readonly string[], first: number, last: number, own: readonly number[], language: string): boolean {
  const lists = grammarLists(language);
  for (let at = first + 1; at < last; at++) if (!own.includes(at) && lists.has('conjunctions', words[at]!.toLocaleLowerCase(language))) return true;
  return false;
}

/**
 * Whether a German clause whose verb an expression found turned to the front goes on to end in a joined verb's
 * particle: the verb is then the joined one, and the expression of the verb alone is not in the sentence ("Ich lese mir
 * selbst vor" is vorlesen, to read aloud, not sich lesen; word panel check, 20 Dec 2026).
 */
function joinedVerbAtEnd(words: readonly string[], end: number, language: string): boolean {
  if (!notThisPhrase(language).particleEndsClause) return false;
  for (let at = end + 1; at < words.length; at++) {
    // Printed in lower case: "in einem illiberalen Zustande" ends in a noun, not zustande.
    if (endsClause(words, at, language)) return words[at] === words[at]!.toLocaleLowerCase(language) && isClauseEndParticle(words[at]!, language);
  }
  return false;
}

/**
 * Whether the printed word at `last` ends its clause: the last of the words, or before "and", "but" and the like.
 * A joined verb's particle stands there ("Er sah sich im Zimmer um"); "setzte sich auf den Bettrand" has none.
 */
function endsClause(words: readonly string[], last: number, language: string): boolean {
  const next = words[last + 1]?.toLocaleLowerCase(language);
  return next === undefined || grammarLists(language).has('conjunctions', next);
}

/**
 * Whether an expression that begins at `at` (the last word of a shorter one), with two words of its own that are no
 * grammar words, goes on past `end`: "sett på år och dag" is "på år och dag", for ages, not se på (held-out Swedish
 * novel, 15 Dec); "stare all'aria aperta" is all'aria aperta, not stare a.
 */
function longerFrom(parts: readonly Part[], at: number, end: number, byFirst: ReadonlyMap<string, readonly string[]>, anyForm: boolean, language: string): boolean {
  const part = parts[at]!;
  const grammarWord = grammarWords(language);
  for (const text of new Set([part.word, ...(part.joined ? [part.joined] : []), ...reflexiveListsFrom(parts, at, language)].flatMap((word) => byFirst.get(word) ?? []))) {
    const pattern = readThroughJoined(text, language);
    if (pattern.length > MAX_WORDS) continue;
    const found = match(pattern, parts, at, anyForm, language);
    // Two words of its own that are no grammar words: "al aire" in "frente al aire" leaves frente a as it was.
    if (found && found.end > end && found.own.filter((k) => !grammarWord(parts[k]!.word)).length >= 2) return true;
  }
  return false;
}

/**
 * Whether the part at `end` is not its printed word's last and the word goes on with a word of its own: "istand" is
 * i stand, so "i" alone is half of it. An article joined to it is not ("del": de + el), nor is what follows an elided
 * article, a word of its own ("dell'usufruttuario": di, l', usufruttuario; "a carico di" ends at di).
 */
function endsInsideWord(parts: readonly Part[], end: number, language: string): boolean {
  const grammar = grammarWords(language);
  // Nor before a hyphen that joins the next word to its last ("with a bullet-hole" is no "with a bullet"), unless
  // what the hyphen joins is a grammar word ("dis-moi").
  const next = parts[end + 1]?.word;
  if (next?.startsWith('-') && !grammar(next.slice(1))) return true;
  for (let k = end + 1; k < parts.length && parts[k]!.from === parts[end]!.from; k++) {
    if (grammar(parts[k]!.word)) continue;
    return !parts[k - 1]!.word.endsWith("'");
  }
  return false;
}

/** Where a reflexive pronoun stands before the verb at `verbAt`, with at most other pronouns or helping verbs between. */
function reflexivePronounBefore(parts: readonly Part[], verbAt: number, language: string): number | null {
  const { pronouns, helping, between } = reflexiveVerbs(language)!;
  const lists = grammarLists(language);
  for (let at = verbAt - 1; at >= 0 && at >= verbAt - 1 - MAX_BEFORE_VERB; at--) {
    const { word, forms: read } = parts[at]!;
    const next = parts[at + 1]!.word;
    const helps = helping.some((verb) => read.includes(verb));
    // The pronoun before the verb, or joined to its helping verb ("haberse dado cuenta").
    const pronoun = Object.hasOwn(pronouns, word) ? pronouns[word] : undefined;
    // "se", "me" before lo, la, ne only ("se ne andò"): alone, Italian "se" is "if", as is French "s'" before "il".
    if (pronoun && (!pronoun.pairedOnly || between.includes(next)) && !pronoun.notBefore?.has(next)) {
      const alone = pronoun.doubled && parts[at - 1]?.word !== word;
      return !alone && agrees(word, next, language) ? at : null;
    }
    if (helps && reflexiveVerb(word, language) !== null) return at;
    if (helps) continue;
    if (!lists.has('grammar', word) || lists.has('conjunctions', word) || lists.has('prepositions', word)) return null;
  }
  return null;
}

/** Whether the printed words from `first` to `last` are the whole clause `words`, but for an "and" or "but" before them. */
function standsAlone(words: readonly string[], first: number, last: number, language: string): boolean {
  if (last !== words.length - 1) return false;
  return first === 0 || (first === 1 && grammarLists(language).has('conjunctions', words[0]!.toLocaleLowerCase(language)));
}

/** A word of a clause: as expressions are written, with the elided word before it ("s'est"), and where that stands in the sentence. */
interface ClauseWord {
  token: Token;
  printed: string;
  start: number;
  end: number;
}

/** The sentence's words, cut into clauses at anything but a space between them. */
function clausesOf(sentence: string, language: string): ClauseWord[][] {
  const clauses: ClauseWord[][] = [[]];
  let gap = '';
  let end = 0;
  for (const token of tokenize(sentence, language)) {
    end += token.text.length;
    if (!token.isWord) {
      gap += token.text;
      continue;
    }
    if (!inOneClause(gap, language)) clauses.push([]);
    const printed = withElided(gap, token.text, language);
    clauses.at(-1)!.push({ token, printed, start: end - printed.length, end });
    gap = '';
  }
  return clauses;
}

/** The expression the word `word` is read inside in `sentence` (a Practice card's), or null. */
export function expressionInSentence(sentence: string, word: string, language: string, matches: (key: string) => boolean): ExpressionAt | null {
  const expressions = knownExpressions(language);
  if (!expressions || expressions.size === 0) return null;
  for (const clause of clausesOf(sentence, language)) {
    const index = clause.findIndex(({ token }) => matches(wordKey(token, language)) || token.text === word);
    if (index >= 0) return expressionAt(clause.map(({ printed }) => printed), index, language, expressions);
  }
  return null;
}

/**
 * Where the own words of the expression that takes the sentence from `start` to `end` stand, those side by side as one
 * place: "kam" and "ums Leben" of "kam keiner ums Leben". Null when no expression takes exactly that part.
 */
export function ownWordPlaces(sentence: string, start: number, end: number, language: string): { start: number; end: number }[] | null {
  const clause = clausesOf(sentence, language).find((words) => words.some((word) => word.start === start));
  const expressions = knownExpressions(language);
  if (!clause || !expressions) return null;
  const index = clause.findIndex((word) => word.start === start);
  const found = expressionWithOwnWords(clause.map(({ printed }) => printed), index, language, expressions);
  if (found?.expression.first !== index || clause[found.expression.last]!.end !== end) return null;
  const places: { start: number; end: number }[] = [];
  for (const at of [...found.ownWords].sort((a, b) => a - b)) {
    if (found.ownWords.has(at - 1)) places.at(-1)!.end = clause[at]!.end;
    else places.push({ start: clause[at]!.start, end: clause[at]!.end });
  }
  return places;
}
