/**
 * What a Ukrainian, Russian or Polish verb is made of, as grammar: the finished (perfective) form of an ongoing verb,
 * and -ся where it says "yourself". випити is "ви- finished + пити", взяти is the finished form of брати.
 *
 * Only what the family file names (tools/verb-partners.mjs): a prefix alone is "finished" about one time in four, and
 * most verbs with -ся do not say "yourself". A verb with nothing to say here gets null, as does an ongoing one.
 */
import type { FamilyData } from './families';

export type VerbParts =
  /** Pieces that can be seen in the verb: "ви-" + "пити", "с-" + "ховати" + "-ся". */
  | { kind: 'built'; prefix: string | null; verb: string; yourself: string | null }
  /** A finished form that is not the ongoing verb with something before it: взяти of брати, початися of починатися. */
  | { kind: 'form of'; word: string; verb: string };

export function verbParts(data: FamilyData, word: string): VerbParts | null {
  if (data.kind !== 'roots') return null;
  const ongoing = data.finished?.[word];
  if (ongoing && !word.endsWith(ongoing)) return { kind: 'form of', word, verb: ongoing };
  const whole = ongoing ?? word;
  const without = data.yourself?.[whole];
  if (!ongoing && !without) return null;
  return {
    kind: 'built',
    prefix: ongoing ? `${word.slice(0, -ongoing.length)}-` : null,
    verb: without ?? whole,
    yourself: without ? `-${whole.slice(without.length)}` : null,
  };
}
