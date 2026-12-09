/**
 * A phrase's own dictionary entry (story PD2): many idioms and set phrases have one ("echar de menos: to miss someone
 * or something"), which is a better definition than a machine translation. The phrase is looked up as printed, then
 * with its words as saved, then with each word in its dictionary form ("echo de menos" finds "echar de menos"); for a
 * Spanish reflexive verb the pronoun goes after it ("se dio cuenta" finds "darse cuenta"). Only an entry of the phrase
 * itself counts: no other forms, search or parts (lookupExact).
 */
import { wordKeyOf } from '../text/word-key';
import { writtenWithoutSpaces } from '../text/script';
import { lookupExact } from '../dictionary/lookup';
import type { DictionaryEntry } from '../types';
import type { PhraseDefinition } from './db';
import { forms } from './forms';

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
}

const GRAMMAR: Record<string, PhraseGrammar> = {
  es: {
    subjects: ['yo', 'tú', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'vosotros', 'vosotras', 'ellos', 'ellas', 'ustedes'],
    reflexives: ['me', 'te', 'se', 'nos', 'os'],
    infinitive: /(?:ar|er|ir|ír)$/,
    reflexive: (verb) => `${verb}se`,
    auxiliaries: ['haber'],
  },
  pt: {
    subjects: ['eu', 'tu', 'você', 'ele', 'ela', 'nós', 'vós', 'vocês', 'eles', 'elas'],
    reflexives: ['me', 'te', 'se', 'nos', 'vos'],
    infinitive: /(?:ar|er|ir|or|ôr)$/,
    reflexive: (verb) => `${verb}-se`,
    auxiliaries: ['ter', 'haver'],
  },
  it: {
    subjects: ['io', 'tu', 'lui', 'lei', 'noi', 'voi', 'loro'],
    reflexives: ['mi', 'ti', 'si', 'ci', 'vi'],
    infinitive: /(?:are|ere|ire|rre)$/,
    reflexive: (verb) => `${verb.slice(0, -1)}si`,
    auxiliaries: ['avere', 'essere'],
  },
  fr: {
    subjects: ['je', "j'", 'j', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles'],
    reflexives: ['me', "m'", 'm', 'te', "t'", 't', 'se', "s'", 's', 'nous', 'vous'],
    infinitive: /(?:er|ir|re)$/,
    reflexive: (verb) => (/^[aeiouhâéèêîôû]/.test(verb) ? `s'${verb}` : `se ${verb}`),
    auxiliaries: ['avoir', 'être'],
  },
  ru: {
    subjects: ['я', 'ты', 'он', 'она', 'оно', 'мы', 'вы', 'они'],
    reflexives: [],
    infinitive: /(?:ть|ться|ти|тись|чь|чься)$/,
  },
};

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
export function phraseCandidates(language: string, printed: string, words: readonly string[], formOf: (word: string) => string): string[] {
  const asPrinted = wordKeyOf(printed, language).replace(/\s+/g, ' ');
  const lemmas = words.map(formOf);
  // Japanese and Chinese write a phrase without spaces: "で雨やみを待つ", never "で 雨 やみ を 待つ" (R18).
  if (writtenWithoutSpaces(language)) return [...new Set([asPrinted.replace(/ /g, ''), words.join(''), lemmas.join('')])];
  const grammar = GRAMMAR[language];
  const joined = (parts: readonly string[]) => parts.join(' ').replace(/' /g, "'");
  const out = [asPrinted, joined(words)];
  if (grammar) {
    // Only the verbs in their dictionary form ("echo de menos": "echar de menos"), then as the dictionary lists it.
    out.push(joined(words.map((word) => (grammar.infinitive.test(formOf(word)) ? formOf(word) : word))));
    out.push(listedForm(grammar, words, formOf));
    // A verb before another verb's phrase ("Allons nous promener", "quiero darme cuenta"): the dictionary lists the
    // second one (se promener, darse cuenta).
    const rest = afterLeadingVerb(grammar, words, formOf);
    if (rest) out.push(listedForm(grammar, rest, formOf));
  } else {
    out.push(joined(lemmas));
  }
  // More than one word: "s'asseoir" counts, a lone "faim" never does.
  return [...new Set(out.filter((form) => /[ ']/.test(form)))];
}

/** The entry's first definition that is its own, not a pointer to another form. */
function firstDefinition(entry: DictionaryEntry): string | null {
  return entry.definitions.find((d) => !d.formOf)?.text ?? entry.lemmaDefinitions?.find((d) => !d.formOf)?.text ?? null;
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
  const candidates = phraseCandidates(language, printed, words, (word) => forms.formOf(language, word));
  const result = await lookupExact(language, candidates).catch(() => null);
  if (!result) return { kind: 'offline' };
  if (!result.ok) return result.reason === 'not-found' ? { kind: 'missing' } : { kind: 'offline' };
  const text = firstDefinition(result.entry);
  if (!text) return { kind: 'missing' };
  // Headed by the entry's form only when it is not the phrase as printed ("echar de menos" for "echo de menos").
  const head = result.entry.word.toLocaleLowerCase(language) === candidates[0] ? null : result.entry.word;
  return { kind: 'found', definition: { text, from: 'dictionary', ...(head && { head }) } };
}

/** Forget this session's answers, for tests. */
export function forgetPhraseLookups(): void {
  answers.clear();
}
