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

const primary = (language: string) => language.toLowerCase().split('-')[0] ?? '';

/** The particles that stand alone at the end of the clause, after the verb. */
const CLAUSE_END: Record<string, ReadonlySet<string>> = {
  de: new Set(
    'ab an auf aus bei dar davon durch ein empor entgegen fest fort heim her herab heran herauf heraus herbei herein herum herunter hervor hin hinab hinauf hinaus hinein hinterher hinüber hinunter los mit nach nieder statt teil um vor voran voraus vorbei vorüber weg weiter wieder zu zurecht zurück zusammen'.split(' '),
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

/** Reflexive pronouns after a Nordic particle ("tok på seg"), and the one the dictionary writes the verb with. */
const REFLEXIVES: Record<string, { forms: ReadonlySet<string>; lemma: string }> = {
  sv: { forms: new Set(['mig', 'mej', 'dig', 'dej', 'sig', 'sej', 'oss', 'er']), lemma: 'sig' },
  nb: { forms: new Set(['meg', 'deg', 'seg', 'oss', 'dere']), lemma: 'seg' },
  da: { forms: new Set(['mig', 'dig', 'sig', 'os', 'jer']), lemma: 'sig' },
};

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

/** Whether the language has verbs whose particle stands apart from them. */
export function hasParticleVerbs(language: string): boolean {
  const code = primary(language);
  return code in CLAUSE_END || code in AFTER_VERB;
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
  for (let i = index + 1; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token.isWord) return i;
    if (breaks(token.text)) return -1;
  }
  return -1;
}

/**
 * The particle that may belong to the word at `index` (a word token) in its clause, or null. German and Dutch: the
 * clause's last word, when it is a particle and comes after the word. Nordic: the word right after it, when it is a
 * particle, with the reflexive pronoun after that if there is one. `normalize` is the language's normalizeWord.
 */
export function clauseParticle(tokens: readonly Token[], index: number, language: string, normalize: (text: string) => string): FoundParticle | null {
  const code = primary(language);
  const word = tokens[index];
  if (!word?.isWord) return null;
  const atEnd = CLAUSE_END[code];
  if (atEnd) return particleAtClauseEnd(tokens, index, atEnd, STRANDING[code], normalize);
  const afterVerb = AFTER_VERB[code];
  if (afterVerb) return particleAfterVerb(tokens, index, afterVerb, REFLEXIVES[code], normalize);
  return null;
}

function particleAtClauseEnd(
  tokens: readonly Token[],
  index: number,
  particles: ReadonlySet<string>,
  stranding: ReadonlySet<string> | undefined,
  normalize: (text: string) => string,
): FoundParticle | null {
  const breaks = (text: string) => CLAUSE_BREAK.test(text);
  let last = index;
  for (let next = nextWord(tokens, index, breaks); next >= 0; next = nextWord(tokens, next, breaks)) last = next;
  if (last === index) return null;
  const particle = normalize(tokens[last]!.text);
  if (!particles.has(particle)) return null;
  if (stranding && clauseWords(tokens, last, breaks).some((i) => stranding.has(normalize(tokens[i]!.text)))) return null;
  return { particle, at: last };
}

/** The word tokens of the clause that ends with the word at `last`. */
function clauseWords(tokens: readonly Token[], last: number, breaks: (text: string) => boolean): number[] {
  const words: number[] = [];
  for (let i = last; i >= 0; i--) {
    const token = tokens[i]!;
    if (token.isWord) words.push(i);
    else if (breaks(token.text)) break;
  }
  return words;
}

function particleAfterVerb(
  tokens: readonly Token[],
  index: number,
  particles: ReadonlySet<string>,
  reflexives: { forms: ReadonlySet<string>; lemma: string } | undefined,
  normalize: (text: string) => string,
): FoundParticle | null {
  // Only a space between them: "tok på", not "tok, på".
  const breaks = (text: string) => text.trim() !== '';
  const at = nextWord(tokens, index, breaks);
  if (at < 0) return null;
  const particle = normalize(tokens[at]!.text);
  if (!particles.has(particle)) return null;
  const after = nextWord(tokens, at, breaks);
  if (after >= 0 && reflexives?.forms.has(normalize(tokens[after]!.text))) return { particle, at, reflexive: reflexives.lemma, reflexiveAt: after };
  return { particle, at };
}

/**
 * The joined verbs to ask the dictionary for, likeliest first, for a verb's dictionary form and the particle found
 * with it: "anfangen"; "ta på seg", then "ta på". Empty for a verb never joined (sein).
 */
export function joinedVerbForms(language: string, infinitive: string, found: Pick<FoundParticle, 'particle' | 'reflexive'>): string[] {
  const code = primary(language);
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
  if (verbs.size > 0) known.set(primary(language), verbs);
  else known.delete(primary(language));
}

/**
 * The tokens with each verb whose particle is in its clause, and whose joined verb is known, saved under the joined
 * verb: the verb, its particle and its reflexive pronoun all take the joined verb as their dictionary form, and
 * `joined` says how the verb is printed with its particle ("fängt … an"). A word with a dictionary form already (from
 * an analyser or the reader's correction) is left as it is. The same array comes back when nothing changed.
 */
export function withParticleVerbs(tokens: Token[], language: string, normalize: (text: string) => string): Token[] {
  const verbs = known.get(primary(language));
  if (!verbs) return tokens;
  let result: Token[] | null = null;
  tokens.forEach((token, i) => {
    if (!token.isWord || token.lemma !== undefined || token.isName || result?.[i]?.lemma !== undefined) return;
    const found = clauseParticle(tokens, i, language, normalize);
    const joined = found && verbs.get(particleVerbKey(normalize(token.text), found));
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
