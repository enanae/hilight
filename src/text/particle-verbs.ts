/**
 * Verbs whose particle stands apart from them in the sentence (RC4). German "Sie fängt morgen an" is a form of
 * anfangen ("to begin"), not of fangen ("to catch"); Dutch "hij belt me op" of opbellen; Norwegian "han tok på seg
 * jakka" of "ta på seg". A word alone cannot tell, so the word's dictionary form is decided with its clause:
 *
 * - German and Dutch: the particle stands alone at the end of the clause, after the verb. The joined verb is the
 *   particle and the infinitive written as one word (an + fangen).
 * - Swedish, Norwegian and Danish: the particle comes right after the verb, with a reflexive pronoun after it for some
 *   verbs. The dictionary lists the joined verb as words with spaces ("ta på seg", "tycka om").
 *
 * Which words of the clause make a joined verb is learned from the dictionary (see app/particle-verbs.ts): only a joined
 * verb the dictionary has as an entry is ever used. A preposition that is not at the end of the clause ("Er wartet auf
 * den Bus") is never taken for a particle.
 */
import type { Token } from './tokenizer';
import { formTable } from '../forms/registry';
import { tableKey } from '../forms/table';
import { grammarLists } from './grammar-lists';
import { verbFacts } from './verbs';
import { primaryLanguage } from './word-key';


/** The particles that stand alone at the end of the clause, after the verb. */
const CLAUSE_END: Record<string, ReadonlySet<string>> = {
  de: new Set(
    'ab an auf aus bei dar davon durch ein empor entgegen fest fort heim her herab heran herauf heraus herbei herein herum herunter hervor hin hinab hinauf hinaus hinein hinterher hinüber hinunter los mit nach nieder statt teil um vor voran voraus vorbei vorüber weg weiter wieder zu zurecht zurück zusammen hinzu zustande zugrunde dran drauf drin rein raus rüber runter rum auseinander aufeinander beisammen entlang gegenüber abhanden übrig dazwischen'.split(' '),
  ),
  nl: new Set(
    'aan af achter achterna bij binnen buiten dicht door in langs mee mis na neer om op open over samen tegen terug thuis toe uit vast voor voorbij weg'.split(' '),
  ),
};

/** The particles that come right after the verb. */
const AFTER_VERB: Record<string, ReadonlySet<string>> = {
  sv: new Set('av bort efter emot fast fram från för hem ifrån igen ihop in iväg kvar med ner om på sönder till tillbaka undan upp ut åt över'.split(' ')),
  nb: new Set('av bort etter fast fra fram frem hjem igjen igjennom inn løs med ned om opp over på sammen til tilbake unna ut vekk'.split(' ')),
  da: new Set('af bort efter fast fra frem hjem igen ind løs med ned om op over på sammen til tilbage ud væk'.split(' ')),
};

/** Reflexive pronouns after a Nordic particle ("tok på seg"), and the one the dictionary writes the verb with (text/verbs.ts). */
function reflexivesOf(language: string): { forms: ReadonlySet<string>; lemma: string } | undefined {
  const reflexive = verbFacts(language)?.reflexive;
  return reflexive ? { forms: new Set(Object.keys(reflexive.pronouns)), lemma: reflexive.dictionary } : undefined;
}

/**
 * Dutch words that a stranded preposition belongs to ("Waar wacht je op?", "Ik denk er niet aan"): with one of them in
 * the clause, the last word is a preposition, not a particle.
 */
const STRANDING: Record<string, ReadonlySet<string>> = {
  nl: new Set(['er', 'daar', 'hier', 'waar']),
};

/** Verbs never joined with a particle: "Die Tür ist zu" is sein, not "zusein". */
const NEVER_JOINED: Record<string, ReadonlySet<string>> = {
  de: new Set(['sein']),
  nl: new Set(['zijn']),
};

/** A gap that ends a clause: punctuation that closes a sentence or a clause, a dash, a bracket, a quotation mark. */
const CLAUSE_BREAK = /[.,;:!?…–—()[\]{}"«»„“”‹›]/u;

/** Numbers in a gap whose marks end nothing: "0,5", "10:0", "1.000", an ordinal before a lower-case word. */
const NUMBER = /\d+(?:[.,:]\d+)+|\d+\.(?=\s*\p{Ll})/gu;

/** Whether a gap between words ends a clause (numbers are gaps: "fiel um 0,5 Prozent" is one clause). */
const endsClause = (text: string) => CLAUSE_BREAK.test(text.replace(NUMBER, ''));

/** A gap that ends a sentence, after which a word is capitalised whatever it is. */
const SENTENCE_START = /[.!?:…"«»„“”‹›¿¡]\s*$/u;

/**
 * A joined verb's particle and the verb after it, in a language whose particle stands alone at the end of the clause
 * ("umsehen": um + sehen, "opbellen": op + bellen), or null. The verb after the particle must be a verb of three
 * letters or more ("anen" is no an + en).
 */
export function separableParts(verb: string, language: string): { particle: string; verb: string } | null {
  const particles = CLAUSE_END[primaryLanguage(language)];
  const facts = verbFacts(language);
  if (!particles || !facts) return null;
  for (let length = Math.min(verb.length - 3, 12); length >= 2; length--) {
    const particle = verb.slice(0, length);
    const rest = verb.slice(length);
    if (particles.has(particle) && facts.infinitive.test(rest) && rest.length >= 3) return { particle, verb: rest };
  }
  return null;
}

/** Whether a word is one a joined verb leaves at the end of its clause in this language ("vor" of vorlesen). */
export function isClauseEndParticle(word: string, language: string): boolean {
  return CLAUSE_END[primaryLanguage(language)]?.has(word) ?? false;
}

/** Whether the language has verbs whose particle stands apart from them. */
export function hasParticleVerbs(language: string): boolean {
  const code = primaryLanguage(language);
  return code in CLAUSE_END || code in AFTER_VERB;
}

/**
 * How a particle that ends its clause may be printed with what follows it, spaces left out, for the languages whose
 * joined verbs the table of word forms gives ("an.", "an,", "anund"): the blocks to split again once the table is in.
 * Empty for a language with none.
 */
export function particleEndings(language: string): string[] {
  const code = primaryLanguage(language);
  const particles = CLAUSE_END[code];
  if (!particles || !verbFacts(code)) return [];
  const after = ['.', ',', ';', ':', '!', '?', '…', ')', '"', '“', '”', '«', '»', ...(COORDINATING[code] ?? [])];
  return [...particles].flatMap((particle) => after.map((end) => particle + end));
}

/** A particle found for a verb in its clause: the particle's token, and for a Nordic verb its reflexive pronoun's. */
export interface FoundParticle {
  /** The particle, normalised ("an"). */
  particle: string;
  /** The particle's token index. */
  at: number;
  /** The reflexive pronoun as the dictionary writes it ("seg"), when one follows a Nordic particle. */
  reflexive?: string;
  /** The reflexive pronoun's token index. */
  reflexiveAt?: number;
}

/** The index of the word token after `index` within the gaps that do not end a clause; -1 at the clause's end. */
function nextWord(tokens: readonly Token[], index: number, breaks: (text: string) => boolean): number {
  let gap = '';
  for (let i = index + 1; i < tokens.length; i++) {
    const token = tokens[i]!;
    // The gap is judged whole: a number is split into pieces ("8", ":", "00").
    if (token.isWord) return breaks(gap) ? -1 : i;
    gap += token.text;
  }
  return -1;
}

/** The text between the word at `index` and the next word (or the end). */
function gapAfter(tokens: readonly Token[], index: number): string {
  let gap = '';
  for (let i = index + 1; i < tokens.length && !tokens[i]!.isWord; i++) gap += tokens[i]!.text;
  return gap;
}

/**
 * The particle that may belong to the word at `index` (a word token) in its clause, or null. German and Dutch: the
 * clause's last word, when it is a particle and comes after the word. Nordic: the word right after it, when it is a
 * particle, with the reflexive pronoun after that if there is one. `normalize` is the language's normalizeWord.
 */
export function clauseParticle(tokens: readonly Token[], index: number, language: string, normalize: (text: string) => string): FoundParticle | null {
  const code = primaryLanguage(language);
  const word = tokens[index];
  if (!word?.isWord) return null;
  const atEnd = CLAUSE_END[code];
  if (atEnd) return particleAtClauseEnd(tokens, index, atEnd, STRANDING[code], COORDINATING[code], normalize);
  const afterVerb = AFTER_VERB[code];
  if (afterVerb) return particleAfterVerb(tokens, index, afterVerb, reflexivesOf(code), normalize, BETWEEN[code], PREPOSITIONS[code]);
  return null;
}

function particleAtClauseEnd(
  tokens: readonly Token[],
  index: number,
  particles: ReadonlySet<string>,
  stranding: ReadonlySet<string> | undefined,
  joining: ReadonlySet<string> | undefined,
  normalize: (text: string) => string,
): FoundParticle | null {
  const breaks = endsClause;
  const joins = (i: number) => joining?.has(normalize(tokens[i]!.text)) === true;
  let last = index;
  for (let next = nextWord(tokens, index, breaks); next >= 0 && !joins(next); next = nextWord(tokens, next, breaks)) last = next;
  if (last === index) return null;
  return particleAt(tokens, last, particles, stranding, normalize);
}

/** The particle that the word at `last`, the last of its clause, is; null when it is no particle. */
function particleAt(
  tokens: readonly Token[],
  last: number,
  particles: ReadonlySet<string>,
  stranding: ReadonlySet<string> | undefined,
  normalize: (text: string) => string,
): FoundParticle | null {
  const printed = tokens[last]!.text;
  const particle = normalize(printed);
  // Capitalised inside its clause, the word is a noun: "erklärt den Weg" has no particle weg.
  if (!particles.has(particle) || capitalised(printed)) return null;
  // Before a number it is a preposition: "stieg auf 219 und".
  if (/^[^.,;:!?…]*\d/u.test(gapAfter(tokens, last))) return null;
  // Two particles joined are a phrase of their own: "ab und zu", "auf und davon", "hin und her".
  const after = nextWord(tokens, last, endsClause);
  const second = after >= 0 ? nextWord(tokens, after, endsClause) : -1;
  if (second >= 0 && particles.has(normalize(tokens[second]!.text))) return null;
  if (stranding && clauseWords(tokens, last, endsClause).some((i) => stranding.has(normalize(tokens[i]!.text)))) return null;
  return { particle, at: last };
}

/** The word tokens of the clause that ends with the word at `last`. */
function clauseWords(tokens: readonly Token[], last: number, breaks: (text: string) => boolean): number[] {
  const words: number[] = [];
  let gap = '';
  for (let i = last; i >= 0; i--) {
    const token = tokens[i]!;
    if (!token.isWord) {
      gap = token.text + gap;
      continue;
    }
    if (breaks(gap)) break;
    words.push(i);
    gap = '';
  }
  return words;
}

/**
 * Short words that stand between a Nordic verb and its particle: an object pronoun ("slipper dem inn", let them in)
 * and "not" or another short adverb ("slipper ikke inn"). At most two of them.
 */
const BETWEEN: Record<string, ReadonlySet<string>> = {
  nb: new Set('meg deg ham han henne hun den det oss dere dem seg ikke ikkje aldri også alltid bare jo nok vel'.split(' ')),
  sv: new Set('mig dig honom henne den det oss er dem sig inte aldrig också alltid bara ju nog väl'.split(' ')),
  da: new Set('mig dig ham hende den det os jer dem sig ikke aldrig også altid bare jo nok vel'.split(' ')),
};
const MOST_BETWEEN = 2;

/**
 * Particles that are also prepositions. After a word in between, one of these is the verb's particle only where it
 * ends the clause ("kjente ham ikke igjen", "får det til."): followed by more words it starts a phrase of its own
 * ("fikk ham til å", "dro han til Oslo", "sto han på ski"). Measured on the Bokmål, Talbanken and DDT treebanks
 * (18 Dec 2026): about half of the joins across a pronoun were such phrases.
 */
const PREPOSITIONS: Record<string, ReadonlySet<string>> = {
  nb: new Set('av etter fra med om over på til'.split(' ')),
  sv: new Set('av efter emot från för med om på till åt över'.split(' ')),
  da: new Set('af efter fra med om over på til'.split(' ')),
};

function particleAfterVerb(
  tokens: readonly Token[],
  index: number,
  particles: ReadonlySet<string>,
  reflexives: { forms: ReadonlySet<string>; lemma: string } | undefined,
  normalize: (text: string) => string,
  between: ReadonlySet<string> = new Set(),
  prepositions: ReadonlySet<string> = new Set(),
): FoundParticle | null {
  // Only a space between them: "tok på", not "tok, på".
  const breaks = (text: string) => text.trim() !== '';
  let at = nextWord(tokens, index, breaks);
  const isBetween = (i: number) => between.has(normalize(tokens[i]!.text)) && !particles.has(normalize(tokens[i]!.text));
  let skipped = 0;
  for (; at >= 0 && skipped < MOST_BETWEEN && isBetween(at); skipped++) at = nextWord(tokens, at, breaks);
  if (at < 0) return null;
  const particle = normalize(tokens[at]!.text);
  if (!particles.has(particle)) return null;
  const after = nextWord(tokens, at, breaks);
  if (skipped > 0 && prepositions.has(particle) && after >= 0) return null;
  if (after >= 0 && reflexives?.forms.has(normalize(tokens[after]!.text))) return { particle, at, reflexive: reflexives.lemma, reflexiveAt: after };
  return { particle, at };
}

/**
 * The joined verbs to ask the dictionary for, likeliest first, for a verb's dictionary form and the particle found
 * with it: "anfangen"; "ta på seg", then "ta på". Empty for a verb never joined (sein).
 */
export function joinedVerbForms(language: string, infinitive: string, found: Pick<FoundParticle, 'particle' | 'reflexive'>): string[] {
  const code = primaryLanguage(language);
  if (NEVER_JOINED[code]?.has(infinitive)) return [];
  if (code in CLAUSE_END) return [found.particle + infinitive];
  const plain = `${infinitive} ${found.particle}`;
  return found.reflexive ? [`${plain} ${found.reflexive}`, plain] : [plain];
}

/** The key a joined verb is kept under: the verb as printed (normalised), its particle and its reflexive pronoun. */
export function particleVerbKey(verb: string, found: Pick<FoundParticle, 'particle' | 'reflexive'>): string {
  return [verb, found.particle, found.reflexive ?? ''].join('\n');
}

/** Per language: the joined verbs known, by particleVerbKey. */
const known = new Map<string, ReadonlyMap<string, string>>();

/** Use these joined verbs for a language from now on (by particleVerbKey); an empty map drops them. */
export function setParticleVerbs(language: string, verbs: ReadonlyMap<string, string>): void {
  if (verbs.size > 0) known.set(primaryLanguage(language), verbs);
  else known.delete(primaryLanguage(language));
}

/** The language's joined verbs as one text (for splitting-key.ts). */
export const particleVerbsKey = (language: string): string => JSON.stringify([...(known.get(primaryLanguage(language)) ?? [])].sort());

/**
 * The tokens with each verb whose particle is in its clause, and whose joined verb is known, saved under the joined
 * verb: the verb, its particle and its reflexive pronoun all take the joined verb as their dictionary form, and
 * `joined` says how the verb is printed with its particle ("fängt … an"). A word with a dictionary form already (from
 * an analyser or the reader's correction) is left as it is. The same array comes back when nothing changed.
 */
export function withParticleVerbs(tokens: Token[], language: string, normalize: (text: string) => string): Token[] {
  const verbs = known.get(primaryLanguage(language));
  const fromTable = tableJoins(tokens, language, normalize);
  if (!verbs && !fromTable) return tokens;
  let result: Token[] | null = null;
  tokens.forEach((token, i) => {
    if (!token.isWord || token.lemma !== undefined || token.isName || result?.[i]?.lemma !== undefined) return;
    const found = clauseParticle(tokens, i, language, normalize);
    const joined = found && (verbs?.get(particleVerbKey(normalize(token.text), found)) ?? fromTable?.get(i));
    if (!found || !joined) return;
    result ??= [...tokens];
    // The pronoun is part of the verb only when the dictionary's verb has it ("ta på seg", not "tycka om" in "tycker om dig").
    const withPronoun = found.reflexiveAt !== undefined && joined.endsWith(` ${found.reflexive}`);
    const pieces = [i, found.at, ...(withPronoun ? [found.reflexiveAt!] : [])];
    const printed = printedTogether(tokens, pieces);
    for (const at of pieces) {
      const { lemma: _lemma, ...plain } = tokens[at]!;
      result[at] = { ...plain, lemma: joined, joined: printed };
    }
  });
  return result ?? tokens;
}

/** Words that join two clauses with no mark between them: the particle belongs to the verb after the last of them. */
const COORDINATING: Record<string, ReadonlySet<string>> = {
  de: new Set(['und', 'oder', 'aber', 'sondern']),
  nl: new Set(['en', 'of', 'maar']),
};

/**
 * A verb's dictionary form (text/verbs.ts), in lower case: German nouns are capitalised ("Essen" is no verb here), and
 * a capitalised dictionary form is a noun's.
 */
function infinitiveOf(language: string): ((word: string) => boolean) | null {
  const ending = verbFacts(language)?.infinitive;
  return ending ? (word) => /^\p{Ll}/u.test(word) && ending.test(word) : null;
}

/**
 * The joined verbs the language's table of word forms knows, by the verb's token index: for each particle at the end
 * of its clause, the nearest word before it in the clause that is a form of a verb whose joined verb (particle and
 * infinitive written as one word) the table lists as a dictionary form with forms of its own: "fängt … an" is
 * anfangen. The nearest, because a clause holds one verb that the particle belongs to ("nahm das Buch und legte es
 * weg" is weglegen, not wegnehmen). Null when the language has no table or nothing is joined.
 */
function tableJoins(tokens: readonly Token[], language: string, normalize: (text: string) => string): Map<number, string> | null {
  const code = primaryLanguage(language);
  const particles = CLAUSE_END[code];
  const infinitive = infinitiveOf(code);
  const table = particles && infinitive ? formTable(code) : null;
  if (!table || !particles || !infinitive) return null;
  const breaks = endsClause;
  let joins: Map<number, string> | null = null;
  tokens.forEach((token, last) => {
    if (!token.isWord || token.isName) return;
    const next = nextWord(tokens, last, breaks);
    if (next >= 0 && !COORDINATING[code]?.has(normalize(tokens[next]!.text))) return;
    const found = particleAt(tokens, last, particles, STRANDING[code], normalize);
    if (!found) return;
    // After a preposition it is an adverb of place ("naar binnen"), not a particle; a particle may follow another ("mit ein").
    const words = clauseWords(tokens, last, breaks);
    const before = words[1] === undefined ? '' : normalize(tokens[words[1]]!.text);
    if (grammarLists(language).has('prepositions', before) && !particles.has(before)) return;
    for (let k = 1; k < words.length; k++) {
      const i = words[k]!;
      const verb = tokens[i]!;
      const text = normalize(verb.text);
      if (verb.lemma !== undefined || verb.isName || (capitalised(verb.text) && !startsSentence(tokens, i)) || neverTheVerb(language, text)) continue;
      // After an article the word is a noun or an adjective ("einen hellen Fleck auf"), not a verb.
      const before = words[k + 1];
      if (before !== undefined && !startsSentence(tokens, before) && afterArticle(language, normalize(tokens[before]!.text))) continue;
      const joined = joinedFromTable(table, language, text, found, infinitive);
      if (!joined) continue;
      (joins ??= new Map()).set(i, joined);
      return;
    }
  });
  return joins;
}

/** The joined verb for a printed verb and its particle, when the table lists it as a dictionary form with forms; else null. */
function joinedFromTable(
  table: NonNullable<ReturnType<typeof formTable>>,
  language: string,
  printed: string,
  found: Pick<FoundParticle, 'particle' | 'reflexive'>,
  infinitive: (word: string) => boolean,
): string | null {
  const candidates = table.candidates(tableKey(language, printed));
  // A word that is first of all a word of its own ("weit", "gegen", "mal") is not read as a verb's rare form.
  if (candidates === null) return null;
  // A plural present is printed as the infinitive ("Die sehen gut aus"), which the table lists as a word of its own.
  const plural = infinitive(printed) && table.formsOf(printed).length > 0;
  if (!plural && candidates[0] === printed) return null;
  const lemmas = plural ? [printed, ...candidates] : candidates;
  for (const lemma of lemmas) {
    // A past participle never stands apart from its particle ("ausgesehen"): "in die Jahre gekommen aus" is aussehen's.
    if (!infinitive(lemma) || isParticiple(printed, lemma)) continue;
    for (const joined of joinedVerbForms(language, lemma, found)) {
      if (table.candidates(tableKey(language, joined)) !== null && table.formsOf(joined).length > 0) return joined;
    }
  }
  return null;
}

/** Words of these grammar lists are never the verb of a particle ("tegen" is not a form of tijgen, "meer" not of meren). */
const NEVER_THE_VERB = ['prepositions', 'articles', 'conjunctions', 'degree', 'pronouns'] as const;

function neverTheVerb(language: string, word: string): boolean {
  const lists = grammarLists(language);
  return NEVER_THE_VERB.some((list) => lists.has(list, word));
}

/** Whether a word before another makes it a noun or an adjective: an article, or a word that stands before nouns. */
function afterArticle(language: string, word: string): boolean {
  const lists = grammarLists(language);
  return lists.has('articles', word) || lists.has('before-noun', word);
}

const capitalised = (text: string) => text[0] !== text[0]!.toLowerCase();

/** Whether the word at `index` is the first of its sentence (a capital there says nothing of what it is). */
function startsSentence(tokens: readonly Token[], index: number): boolean {
  for (let i = index - 1; i >= 0; i--) {
    const token = tokens[i]!;
    if (token.isWord) return false;
    if (token.text.trim() !== '') return SENTENCE_START.test(token.text);
  }
  return true;
}

/** Whether a printed form is the past participle of the verb (German ge-…-t/-en, where the verb has no ge- of its own). */
function isParticiple(printed: string, lemma: string): boolean {
  const word = printed.toLowerCase();
  // A present participle ("hängend", "huilend") neither.
  return (word.startsWith('ge') && !lemma.startsWith('ge') && /(?:t|d|n)$/u.test(word)) || (word.endsWith('end') && word !== lemma);
}

/** The verb and its particle as printed, "…" where words stand between them ("fängt … an", "tok på seg"). */
function printedTogether(tokens: readonly Token[], pieces: number[]): string {
  let text = tokens[pieces[0]!]!.text;
  for (let k = 1; k < pieces.length; k++) {
    const between = tokens.slice(pieces[k - 1]! + 1, pieces[k]!);
    text += between.some((token) => token.isWord) ? ' … ' : between.map((token) => token.text).join('');
    text += tokens[pieces[k]!]!.text;
  }
  return text;
}
