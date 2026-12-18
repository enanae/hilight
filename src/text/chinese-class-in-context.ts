/**
 * The class of a Chinese grammar character that is read two ways, from the characters around it (break test, 18 Dec
 * 2026). 得 after a verb links it to how it is done (跑得快), but after a subject or an adverb it is "must" (我得走);
 * 地 after a describing word makes an adverb (慢慢地走), but after 在 or before 上 it is "ground" (在地上); 过 after a
 * verb says it was done before (去过), but after a subject it is the verb "pass" (过马路). A sentence translation
 * chooses when it arrives; this reads the sentence alone, so that a card that cannot wait for the translation still
 * asks the sense its sentence uses.
 *
 * Pure.
 */

/** A subject or an adverb: what stands before a verb, never before a particle that follows one. */
const SUBJECT_OR_ADVERB = new Set([...'我你他她它们們咱您还還就也都总總非又可倒只才须須再不没沒要想能会會便']);

/** What the ground is before or after: 在地上, 一地, 地下, 地里. */
const BEFORE_GROUND = new Set([...'在到满滿一土草田这這那落倒等各']);
const AFTER_GROUND = new Set([...'上下里裡面方区區球']);

/** After 过 these make it the verb's direction, "over, past" (走过来, 转过身): the verb "pass, cross", not "has done before". */
const AFTER_ACROSS = new Set([...'去来來身头頭']);

/** Punctuation, a space or nothing: the start or end of a clause. */
const CLAUSE_EDGE = /^$|[\s\p{P}]/u;

/** Whether the text ends with a character said twice, as 慢慢 or 悄悄; not 一一 or 地地. */
function saidTwice(before: string): boolean {
  const [first, second] = [...before].slice(-2);
  return first !== undefined && first === second && /\p{Script=Han}/u.test(first) && first !== '一' && first !== '地';
}

/** The class (as sense-fit.ts names classes) of `word` between `before` and `after`; undefined when the word is not one of these. */
export function chineseClassInContext(word: string, before: string, after: string): string | undefined {
  const last = [...before].at(-1) ?? '';
  const next = [...after][0] ?? '';
  const startsClause = CLAUSE_EDGE.test(last);
  switch (word) {
    case '得':
      if (next === '了' || next === '到') return 'verb';
      return startsClause || SUBJECT_OR_ADVERB.has(last) ? 'auxiliary' : 'particle';
    case '地':
      // After a describing word said twice (慢慢地、悄悄地去) it makes an adverb whatever follows: a list of such
      // adverbs is parted by 、 (Ane, 18 Dec 2026: 慢慢地 showed "ground").
      if (saidTwice(before)) return 'particle';
      return startsClause || CLAUSE_EDGE.test(next) || BEFORE_GROUND.has(last) || AFTER_GROUND.has(next) ? 'noun' : 'particle';
    case '过':
    case '過':
      return startsClause || SUBJECT_OR_ADVERB.has(last) || AFTER_ACROSS.has(next) ? 'verb' : 'particle';
    default:
      return undefined;
  }
}
