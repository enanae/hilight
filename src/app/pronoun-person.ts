/**
 * Which person a pronoun is, by the verb beside it, where one spelling is several: German "sie" is she, they and
 * (written "Sie") the polite you; Dutch "ze" and "zij" are she and they. The verb says which: "sie geht" is she, "sie
 * gehen" they; "ze loopt" she, "ze lopen" they. The app's own short definitions list all of them (grammar-senses/), and
 * the sentence's translation chose among them only where it named the word's part: without a translation, or where
 * the engine left the pronoun unmarked, the reader saw "she" for every "sie" (language readiness, 14 Dec).
 *
 * The verb is the word right after the pronoun ("sie gingen"), or right before it where it opens its clause, maybe
 * after one grammar word ("Dann gingen sie", "Gingen sie?"). A pronoun after another subject in its clause ("er sah
 * sie") is the verb's object, and in a clause whose verb comes last ("dass sie nach Hause gingen") the next word is not
 * its verb: the verb says nothing there. A finite verb whose form is its dictionary form,
 * or ends in -en as a past ("gingen", "hatten"), is plural; any other finite form is singular. A participle
 * ("gesehen", "gemaakt") says nothing.
 */
import { forms } from '../phrases/forms';
import { grammarWords } from '../phrases/grammar-words';
import { grammarLists, type GrammarList } from '../text/grammar-lists';
import { formTable } from '../forms/registry';
import type { WordInSentence } from './sentence-help';
import { primaryLanguage } from '../text/word-key';

/** How a pronoun is meant here: the first English word of the app's own sense for that person. */
export type PersonSense = 'she' | 'they' | 'you';

interface PronounFacts {
  /** The spellings that are several persons, in lower case. */
  pronouns: ReadonlySet<string>;
  /** Subject pronouns: one of them before the pronoun in its clause makes it the verb's object. */
  subjects: ReadonlySet<string>;
  /**
   * Words that open a clause whose verb comes last ("dass sie nach Hause gingen", "die sie kannte"): there the word
   * after the pronoun is not its verb.
   */
  verbLast: ReadonlySet<string>;
  /** The plural of "to be", which ends in no -en ("sind"). */
  pluralBe: ReadonlySet<string>;
  /** Whether a capital inside the sentence makes it the polite "you" (German "Sie"). */
  politeCapital: boolean;
}

const FACTS: Readonly<Record<string, PronounFacts>> = {
  de: {
    pronouns: new Set(['sie']),
    subjects: new Set(['ich', 'du', 'er', 'es', 'wir', 'ihr', 'man']),
    verbLast: new Set(['dass', 'daß', 'weil', 'wenn', 'ob', 'als', 'obwohl', 'bevor', 'nachdem', 'damit', 'während', 'bis', 'seit', 'seitdem', 'falls', 'sobald', 'solange', 'da', 'wie', 'wo', 'der', 'die', 'das', 'den', 'dem', 'denen', 'dessen', 'deren', 'was', 'welche', 'welcher', 'welches', 'welchen', 'welchem']),
    pluralBe: new Set(['sind', 'seien']),
    politeCapital: true,
  },
  nl: {
    pronouns: new Set(['ze', 'zij']),
    subjects: new Set(['ik', 'jij', 'je', 'hij', 'het', 'we', 'wij', 'jullie', 'u', 'men']),
    verbLast: new Set(['dat', 'omdat', 'als', 'of', 'toen', 'wanneer', 'terwijl', 'hoewel', 'voordat', 'nadat', 'zodat', 'totdat', 'sinds', 'zodra', 'die', 'wat', 'waar']),
    pluralBe: new Set(['zijn']),
    politeCapital: false,
  },
};

/** Punctuation that ends a clause: the verb is looked for within the pronoun's clause only. */
const CLAUSE_END = /[,;:.!?¿¡…"“”„«»‹›()[\]{}—–]/u;

/** How the pronoun is meant by the verb beside it, or null where the verb does not tell or the word is no such pronoun. */
export function personByVerb(around: WordInSentence, language: string): PersonSense | null {
  const facts = FACTS[primaryLanguage(language)];
  const word = around.word.toLocaleLowerCase(language);
  if (!facts || !facts.pronouns.has(word)) return null;
  const before = wordsOf(around.before.split(CLAUSE_END).pop() ?? '');
  const after = wordsOf(around.after.split(CLAUSE_END)[0] ?? '');
  const startsSentence = around.before.trim() === '' || /[.!?…:"“„«]\s*$/u.test(around.before);
  if (facts.politeCapital && around.word[0] === around.word[0]!.toLocaleUpperCase(language) && !startsSentence) return 'you';
  const lower = before.map((other) => other.toLocaleLowerCase(language));
  if (lower.some((other) => facts.subjects.has(other) || facts.verbLast.has(other))) return null;
  // After a preposition it is its object ("durch sie setzt man sich"), whatever verb follows.
  if (lower.length > 0 && grammarLists(language).has('prepositions', lower.at(-1)!)) return null;
  const opening = before.length === 1 || (before.length === 2 && grammarWords(language)(before[0]!.toLocaleLowerCase(language)));
  // A verb that opens the clause before it is its verb for sure ("Außerdem unterstützen sie zwei neue Signale").
  const opener = opening ? numberOf(lower.at(-1)!, language, facts) : null;
  const number = opener ?? (after[0] !== undefined && after[0] === after[0].toLocaleLowerCase(language) ? numberOf(after[0], language, facts) : null);
  return number === 'plural' ? 'they' : number === 'singular' ? 'she' : null;
}

/** The words of a stretch of text, in order. */
function wordsOf(text: string): string[] {
  return text.split(/[^\p{L}\p{M}'’-]+/u).filter(Boolean);
}

/** Grammar lists whose words are never the verb beside the pronoun. */
const NOT_VERBS: readonly GrammarList[] = ['articles', 'articles-or-pronouns', 'prepositions', 'personal', 'negation', 'between', 'conjunctions'];

/** Whether a finite verb form is plural or singular, by its verb's dictionary form; null where it is no verb or does not tell. */
function numberOf(form: string, language: string, facts: PronounFacts): 'plural' | 'singular' | null {
  if (facts.pluralBe.has(form)) return 'plural';
  // An article or a preposition is no verb, though some end as one does ("een", "in": innen).
  const lists = grammarLists(language);
  if (NOT_VERBS.some((list) => lists.has(list, form))) return null;
  const isVerb = (lemma: string) => /\p{L}n$/u.test(lemma) && lemma === lemma.toLocaleLowerCase(language);
  // A dictionary form is no form of another word, but has forms of its own ("gehen": ging, gegangen).
  const itself = isVerb(form) && (formTable(language)?.formsOf(form)?.length ?? 0) > 0;
  if (itself) return 'plural';
  const verb = forms.candidates(language, form).find(isVerb);
  // Nor is a present participle ("leitend").
  if (verb === undefined || /end$/u.test(form)) return null;
  // A participle ("gesehen", "gemaakt") is no finite verb; "geht" is gehen's own ge-.
  if (form.startsWith('ge') && !(verb.startsWith('ge') && !form.startsWith('gege'))) return null;
  return form.endsWith('en') ? 'plural' : 'singular';
}

/**
 * Of the senses, the place of the one meant by the verb beside the word (personByVerb); -1 where the verb does not
 * tell, or no sense of the word starts with that person's English word.
 */
export function senseByVerb(senses: readonly { text: string }[], around: WordInSentence | null, language: string): number {
  const person = around ? personByVerb(around, language) : null;
  if (person === null) return -1;
  return senses.findIndex((sense) => new RegExp(`^${person}\\b`, 'iu').test(sense.text));
}

/** Whether a sense is one of the subject senses the verb chooses among ("she", "they", "you"), not an object's ("her, them"). */
export function isPersonSense(sense: { text: string } | undefined): boolean {
  return sense !== undefined && /^(?:she|they|you)\b/iu.test(sense.text);
}
