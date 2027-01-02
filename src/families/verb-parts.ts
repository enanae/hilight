/**
 * What a Ukrainian, Russian or Polish verb is made of, as grammar: the finished (perfective) form of an ongoing verb,
 * and -ся where it says "yourself". випити is "ви- finished + пити", взяти is the finished form of брати.
 *
 * Only what the family file names (tools/verb-partners.mjs): a prefix alone is "finished" about one time in four, and
 * most verbs with -ся do not say "yourself". A verb with nothing to say here gets null, as does an ongoing one.
 */
import type { FamilyData } from './families';

/** `verb`: the ongoing verb, as its page is named. `pronoun`: the się a Polish verb stands with. */
export type VerbParts =
  /** Pieces that can be seen in the verb: "ви-" + "пити", "с-" + "ховати" + "-ся". */
  | { kind: 'built'; prefix: string | null; verb: string; pronoun: string | null; yourself: string | null }
  /** A finished form that is not the ongoing verb with something before it: взяти of брати, початися of починатися. */
  | { kind: 'form of'; word: string; verb: string; pronoun: string | null };

/** What is left of піти before іти: its prefix is по-, which cannot be seen in it. */
const NO_PREFIX = 'п';

export function verbParts(data: FamilyData, word: string): VerbParts | null {
  if (data.kind !== 'roots') return null;
  const [ongoing, pronoun = null] = data.finished?.[word]?.split(' ') ?? [];
  const prefix = ongoing && word.endsWith(ongoing) ? word.slice(0, -ongoing.length) : null;
  if (ongoing && (prefix === null || prefix === NO_PREFIX)) return { kind: 'form of', word, verb: ongoing, pronoun };
  const whole = ongoing ?? word;
  const without = data.yourself?.[whole];
  if (!ongoing && !without) return null;
  return {
    kind: 'built',
    prefix: prefix && `${prefix}-`,
    verb: without ?? whole,
    pronoun,
    yourself: without ? `-${whole.slice(without.length)}` : null,
  };
}

/** The same in plain text, without what each piece means: "ви- + пити", "form of брати". */
export function verbPartsText(parts: VerbParts): string {
  const verb = [parts.verb, parts.pronoun].filter(Boolean).join(' ');
  return parts.kind === 'form of' ? `form of ${verb}` : [parts.prefix, verb, parts.yourself].filter(Boolean).join(' + ');
}
