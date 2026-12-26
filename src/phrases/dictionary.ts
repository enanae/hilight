/**
 * A phrase's own dictionary entry (story PD2): many idioms and set phrases have one ("echar de menos: to miss someone
 * or something"), which is a better definition than a machine translation. The phrase is looked up as printed, then
 * with its words as saved, then with each word in its dictionary form ("echo de menos" finds "echar de menos"); for a
 * Spanish reflexive verb the pronoun goes after it ("se dio cuenta" finds "darse cuenta"). Only an entry of the phrase
 * itself counts: no other forms, search or parts (lookupExact).
 */
import { reflexiveListLine, verbFacts } from '../text/verbs';
import { wordKeyOf } from '../text/word-key';
import { writtenWithoutSpaces } from '../text/script';
import { lookupExact } from '../dictionary/lookup';
import type { Definition, DictionaryEntry } from '../types';
import type { PhraseDefinition } from './db';
import { forms } from './forms';
import { expressionAt, loadExpressions } from './expressions';

/**
 * What a language's phrases are listed under in a dictionary: a verb in its dictionary form, without the subject
 * pronoun, with a reflexive pronoun where the dictionary puts it. "J'ai faim" is listed as "avoir faim", "машет
 * рукой" as "махать рукой", "se dio cuenta" as "darse cuenta" (first-page check, 8 Dec 2026: of 66 French,
 * Russian and Chinese phrases only 5 found their entry).
 */
interface PhraseGrammar {
  /** Subject pronouns a listed phrase leaves out, as saved (an elided one with its apostrophe and without). */
  readonly subjects: readonly string[];
  /** Reflexive pronouns written before the verb. */
  readonly reflexives: readonly string[];
  /** How the language's verbs end in their dictionary form. */
  readonly infinitive: RegExp;
  /** The listed form of a reflexive verb: "darse", "se promener", "s'asseoir". */
  readonly reflexive?: (verb: string) => string;
  /** Verbs that make compound tenses with a participle ("s'est assis": être + assis), left out of the listed form. */
  readonly auxiliaries?: readonly string[];
  /** Whether a phrase is also looked up with every word in its dictionary form (Polish declines a phrase's nouns). */
  readonly allForms?: true;
}

/**
 * formOf, except for the phrase's first word (after a subject): a word that is a dictionary word itself and also a form
 * of a verb is taken as the verb there, as a phrase most often starts with its verb ("dit que": dire que, not the
 * adjective "dit"; "a peur": avoir peur).
 */
function leadVerbForm(grammar: PhraseGrammar, words: readonly string[], formOf: (word: string) => string, formsOf: (word: string) => readonly string[]) {
  const lead = grammar.subjects.includes(words[0] ?? '') ? words[1] : words[0];
  if (lead === undefined || grammar.infinitive.test(formOf(lead))) return formOf;
  const verb = formsOf(lead).find((form) => form !== lead && grammar.infinitive.test(form));
  return verb ? (word: string) => (word === lead ? verb : formOf(word)) : formOf;
}

/**
 * The language's verb facts as the phrase lookup reads them (text/verbs.ts), for a language whose verb does not stand
 * second (those are verbSecondOf's). An elided pronoun is also met without its apostrophe in a saved phrase ("m", "s").
 */
function phraseGrammar(language: string): PhraseGrammar | null {
  const facts = verbFacts(language);
  if (!facts || facts.verbSecond) return null;
  const written = (words: readonly string[]) => [...new Set(words.flatMap((word) => (word.endsWith("'") ? [word, word.slice(0, -1)] : [word])))];
  const pronouns = Object.entries(facts.reflexive?.pronouns ?? {}).filter(([, pronoun]) => !pronoun.pairedOnly).map(([word]) => word);
  return {
    subjects: written(facts.subjects),
    reflexives: written(pronouns),
    infinitive: facts.infinitive,
    ...(facts.reflexive ? { reflexive: facts.reflexive.name } : {}),
    ...(facts.auxiliaries.length > 0 ? { auxiliaries: facts.auxiliaries } : {}),
    ...(facts.allForms ? { allForms: true as const } : {}),
  };
}

/**
 * Languages whose verb stands second in a sentence (9 Dec, phrase check): a selected phrase most often starts with
 * its verb ("bryr sig inte om", "faldt i søvn", "hatte Spaß"), whatever it is, so the first word is taken as the
 * verb without knowing its kind. Swedish, Danish and Norwegian list the phrase in that order (bry sig om); German and
 * Dutch put the verb last, with the reflexive pronoun first (sich auf den Weg machen, Spaß haben).
 */
interface VerbSecond {
  /** Object pronouns that are the verb's reflexive in a book ("bryr mig"); the first is the one an entry writes. */
  readonly reflexives: readonly string[];
  /** "Not", which a book puts inside a phrase ("bryr sig inte om") and its entry leaves out. */
  readonly not: readonly string[];
  readonly verbLast: boolean;
}

/** The language's verb-second facts (text/verbs.ts): its reflexive pronouns, the dictionary's first, and its "not". */
function verbSecondOf(language: string): VerbSecond | null {
  const facts = verbFacts(language);
  if (!facts?.verbSecond) return null;
  return { reflexives: reflexiveListLine(language)?.map((entry) => entry.split('=')[0]!) ?? [], not: facts.not ?? [], verbLast: facts.verbLast === true };
}

/** The phrase as a verb-second language lists it, from a selection that starts with its verb (see verbSecondOf). */
function verbSecondForms(rule: VerbSecond, words: readonly string[], formsOf: (word: string) => readonly string[]): string[] {
  const [first, ...rest] = words;
  if (first === undefined || rest.length === 0) return [];
  const reflexive = rule.reflexives.includes(rest[0]!) ? rule.reflexives[0]! : null;
  // "not" only inside the phrase: "inte alls" and "ikke desto mindre" keep theirs.
  const others = (reflexive ? rest.slice(1) : rest).filter((word, i, all) => !(rule.not.includes(word) && i < all.length - 1));
  // Each word the first could be a form of: Swedish "var" is a word ("where") and a form of vara, Danish "var" of være and vare.
  const verbs = formsOf(first).filter((form) => form !== first).slice(0, MAX_VERBS);
  if (!rule.verbLast) return verbs.map((verb) => [verb, ...(reflexive ? [reflexive] : []), ...others].join(' '));
  return [
    ...verbs.map((verb) => [...(reflexive ? [reflexive] : []), ...others, verb].join(' ')),
    // A phrase listed with its verb as printed, the other way round: "gibt es" is "es gibt".
    [...rest, first].join(' '),
    // A clause that ends with its verb: "auf den Weg machte".
    ...formsOf(words.at(-1)!).slice(0, 1).map((verb) => [...words.slice(0, -1), verb].join(' ')),
  ];
}

/** At most this many words a phrase's first word may be a form of, each one more lookup. */
const MAX_VERBS = 2;

/** The phrase as a dictionary lists it (see PhraseGrammar). */
function listedForm(grammar: PhraseGrammar, words: readonly string[], formOf: (word: string) => string): string {
  const isVerb = (word: string | undefined) => word !== undefined && grammar.infinitive.test(formOf(word));
  const isAuxiliary = (word: string) => grammar.auxiliaries?.includes(formOf(word)) === true;
  const subjectless = words.length > 2 && grammar.subjects.includes(words[0]!) ? words.slice(1) : [...words];
  // A compound tense is listed under its participle's verb: "s'est assis" as s'asseoir, "se ha dado cuenta" as darse cuenta.
  const body = subjectless.filter((word, i) => !(isAuxiliary(word) && isVerb(subjectless[i + 1]) && !isAuxiliary(subjectless[i + 1]!)));
  const out: string[] = [];
  for (let i = 0; i < body.length; i++) {
    const word = body[i]!;
    const lemma = formOf(word);
    const verb = grammar.infinitive.test(lemma) ? lemma : null;
    const next = body[i + 1];
    const nextVerb = next !== undefined && grammar.infinitive.test(formOf(next)) ? formOf(next) : null;
    if (grammar.reflexive && grammar.reflexives.includes(word) && nextVerb) {
      out.push(grammar.reflexive(nextVerb));
      i++;
    } else {
      // Only a verb takes its dictionary form: "ma mère" stays, never "mon mère".
      out.push(verb ?? word);
    }
  }
  return out.join(' ').replace(/' /g, "'");
}

/** The words after the phrase's first verb, when another verb follows it (with a reflexive or "a"/"de" between); else null. */
function afterLeadingVerb(grammar: PhraseGrammar, words: readonly string[], formOf: (word: string) => string): string[] | null {
  const start = grammar.subjects.includes(words[0] ?? '') ? 1 : 0;
  const first = words[start];
  if (first === undefined || !grammar.infinitive.test(formOf(first)) || grammar.auxiliaries?.includes(formOf(first))) return null;
  const rest = words.slice(start + 1);
  const next = rest.findIndex((word) => grammar.infinitive.test(formOf(word)));
  // Only a reflexive pronoun may stand between: "a", "de" and the like make another phrase ("aller à pied").
  if (next < 0 || rest.slice(0, next).some((word) => !grammar.reflexives.includes(word)) || rest.length < 2) return null;
  return rest;
}

/** The forms a phrase is looked up under, in order, each once. */
export function phraseCandidates(
  language: string,
  printed: string,
  words: readonly string[],
  formOf: (word: string) => string,
  formsOf: (word: string) => readonly string[] = (word) => [formOf(word)],
): string[] {
  const asPrinted = wordKeyOf(printed, language).replace(/\s+/g, ' ');
  const lemmas = words.map(formOf);
  // Japanese and Chinese write a phrase without spaces: "で雨やみを待つ", never "で 雨 やみ を 待つ" (R18).
  if (writtenWithoutSpaces(language)) return [...new Set([asPrinted.replace(/ /g, ''), words.join(''), lemmas.join('')])];
  const grammar = phraseGrammar(language);
  const joined = (parts: readonly string[]) => parts.join(' ').replace(/' /g, "'");
  const out = [asPrinted, joined(words)];
  if (grammar) {
    const verbOf = leadVerbForm(grammar, words, formOf, formsOf);
    // Only the verbs in their dictionary form ("echo de menos": "echar de menos"), then as the dictionary lists it.
    out.push(joined(words.map((word) => (grammar.infinitive.test(verbOf(word)) ? verbOf(word) : word))));
    out.push(listedForm(grammar, words, verbOf));
    // A verb before another verb's phrase ("Allons nous promener", "quiero darme cuenta"): the dictionary lists the
    // second one (se promener, darse cuenta).
    const rest = afterLeadingVerb(grammar, words, verbOf);
    if (rest) out.push(listedForm(grammar, rest, verbOf));
    // A reflexive verb selected without its pronoun ("dio cuenta", "rendit compte"): darse cuenta, se rendre compte.
    const [lead, ...after] = grammar.subjects.includes(words[0] ?? '') ? words.slice(1) : words;
    if (grammar.reflexive && lead !== undefined && after.length > 0 && grammar.infinitive.test(verbOf(lead)) && !grammar.reflexives.includes(after[0]!)) {
      out.push(joined([grammar.reflexive(verbOf(lead)), ...after]));
    }
    // Polish lists a phrase's nouns and adjectives in their dictionary form too ("porą dnia": pora dnia).
    if (grammar.allForms) out.push(joined(lemmas));
  } else {
    const verbSecond = verbSecondOf(language);
    if (verbSecond) out.push(...verbSecondForms(verbSecond, words, formsOf));
    out.push(joined(lemmas));
  }
  // More than one word: "s'asseoir" counts, a lone "faim" never does.
  const phrases = out.filter((form) => /[ ']/.test(form));
  return [...new Set(NOUN_CAPITALS.has(language) ? phrases.map(withNounCapitals(printed, words, formsOf)) : phrases)];
}

/** Languages that write a noun with a capital, which its phrase's entry keeps: "nach Hause", "Spaß haben" (9 Dec). */
const NOUN_CAPITALS = new Set(['de', 'lb']);

/**
 * A phrase's form with its nouns written with their capital, as a dictionary titles it; a lookup of "nach hause" finds
 * nothing. A noun is a word printed with a capital after the phrase's first word (the first may have one only because
 * it starts the sentence: "Eines Tages"), or a first word that is a form of nouns only.
 */
function withNounCapitals(printed: string, words: readonly string[], formsOf: (word: string) => readonly string[]) {
  const printedWords = printed.split(/[\s,]+/u).filter(Boolean);
  const nouns = new Set<string>();
  printedWords.forEach((word, i) => {
    if (i > 0 && /^\p{Lu}/u.test(word)) nouns.add(word.toLowerCase());
  });
  // The first word printed with a capital is a noun only when every word it could be a form of is one ("Tages", not "Es").
  const first = words[0];
  const firstForms = first === undefined || !/^\p{Lu}/u.test(printedWords[0] ?? '') ? [] : formsOf(first);
  if (firstForms.length > 0 && firstForms.every((form) => /^\p{Lu}/u.test(form))) {
    nouns.add(first!.toLowerCase());
    for (const form of firstForms) nouns.add(form.toLowerCase());
  }
  // A noun's dictionary form keeps the capital its printed form has (Tages: Tag).
  for (const word of words) {
    if (nouns.has(word.toLowerCase())) for (const form of formsOf(word)) nouns.add(form.toLowerCase());
  }
  const capital = (word: string) => (nouns.has(word.toLowerCase()) ? word.charAt(0).toUpperCase() + word.slice(1) : word);
  return (phrase: string) => phrase.split(' ').map(capital).join(' ');
}

/**
 * Whether the phrase begins as a sentence does, with a pronoun and a verb after it ("me gusta", "se dio cuenta"). Its
 * entry's noun is then another use of the same words: Wiktionary's Spanish "me gusta" is only the "like, thumbs up"
 * of the internet, so "Me gusta leer" was defined as that (26 Dec 2026).
 */
function beginsAsSentence(language: string, words: readonly string[], formsOf: (word: string) => readonly string[]): boolean {
  const grammar = phraseGrammar(language);
  const [pronoun, verb] = words;
  if (!grammar || pronoun === undefined || verb === undefined) return false;
  return [...grammar.subjects, ...grammar.reflexives].includes(pronoun) && formsOf(verb).some((form) => grammar.infinitive.test(form));
}

/** The entry's first definition that is its own, not a pointer to another form; of a sentence's beginning, none that is a noun's. */
function firstDefinition(entry: DictionaryEntry, isSentence: boolean): string | null {
  const defines = (d: Definition) => !d.formOf && !(isSentence && /\bnoun$/iu.test(d.partOfSpeech.trim()));
  return entry.definitions.find(defines)?.text ?? entry.lemmaDefinitions?.find(defines)?.text ?? null;
}

export type PhraseLookup = { kind: 'found'; definition: PhraseDefinition } | { kind: 'missing' } | { kind: 'offline' };

/** Answers of this session, by language and phrase: a phrase is asked for once. Failed lookups are not kept. */
const answers = new Map<string, Promise<PhraseLookup>>();

/** Look a phrase up in the dictionary. Its words are the saved forms of its words, in order. */
export function lookUpPhrase(language: string, printed: string, words: readonly string[]): Promise<PhraseLookup> {
  const key = `${language}\n${words.join(' ')}`;
  let answer = answers.get(key);
  if (!answer) {
    answer = find(language, printed, words);
    answers.set(key, answer);
    void answer.then((found) => {
      if (found.kind === 'offline') answers.delete(key);
    });
  }
  return answer;
}

async function find(language: string, printed: string, words: readonly string[]): Promise<PhraseLookup> {
  await forms.load(language).catch(() => {});
  const formsOf = (word: string) => [...new Set([forms.formOf(language, word), ...forms.candidates(language, word)])];
  const candidates = phraseCandidates(language, printed, words, (word) => forms.formOf(language, word), formsOf);
  const result = await lookupExact(language, candidates).catch(() => null);
  const text = result?.ok ? firstDefinition(result.entry, beginsAsSentence(language, words, formsOf)) : null;
  if (!result?.ok || !text) {
    // Wiktionary lacks most fixed expressions in a form of their own ("gikk seg vill"); the language's list of them
    // has their definition ("gå seg vill": get lost), and is on this device, so it answers offline too.
    const expression = await wholeExpression(language, printed, words);
    if (expression) return { kind: 'found', definition: expression };
    if (!result || (!result.ok && result.reason !== 'not-found')) return { kind: 'offline' };
    return { kind: 'missing' };
  }
  // Headed by the entry's form only when it is not the phrase as printed ("echar de menos" for "echo de menos").
  const head = result.entry.word.toLocaleLowerCase(language) === candidates[0] ? null : result.entry.word;
  return { kind: 'found', definition: { text, from: 'dictionary', ...(head && { head }) } };
}

/**
 * The fixed expression the phrase is, in any of its forms (expressions.ts: "gikk seg vill" is "gå seg vill"), as a
 * dictionary definition headed by the expression; null unless one expression takes every word of the phrase. A
 * machine-translated definition is not a dictionary's, so it does not count.
 */
async function wholeExpression(language: string, printed: string, saved: readonly string[]): Promise<PhraseDefinition | null> {
  const expressions = await loadExpressions(language);
  if (expressions.size === 0) return null;
  const words = printed.split(/\s+/u).filter(Boolean);
  // Each printed word's dictionary forms, with the form it was saved under (gikk: gå).
  const savedAs = new Map(words.map((word, i) => [word.toLocaleLowerCase(language), saved[i]]));
  const formsOf = (word: string) => {
    const as = savedAs.get(word);
    return [...new Set([...forms.candidates(language, word), ...(as ? [as] : [])])];
  };
  const found = expressionAt(words, 0, language, expressions, formsOf);
  if (!found || found.machine || found.first !== 0 || found.last !== words.length - 1) return null;
  const same = found.text.toLocaleLowerCase(language) === printed.toLocaleLowerCase(language);
  return { text: found.definition, from: 'dictionary', ...(!same && { head: found.text }) };
}

/** Forget this session's answers, for tests. */
export function forgetPhraseLookups(): void {
  answers.clear();
}
