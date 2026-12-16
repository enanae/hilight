/**
 * The dictionary form, word class and head noun of a Korean word, from its morphemes as Kiwi reads them
 * (korean-kiwi.ts).
 *
 * The word is saved under a dictionary form built from its first piece that
 * can carry meaning. Endings, particles and digits before it are passed over,
 * so 2024년에 is saved as 년 and a word that begins with an ending
 * (것이다, cut as ᆯ+것+이 + 다) as 것.
 *
 * - A verb or adjective stem, the copula 이 and 아니 included, gets 다:
 *   가서 → 가다, 만났다 → 만나다, 아름다웠다 → 아름답다, 싶어요 → 싶다.
 * - A noun, pronoun, numeral or root keeps its form, so the particles and the
 *   copula after it fall away: 해리는, 해리가, 해리의 → 해리; 학생이다,
 *   학생입니다 → 학생; 이건 → 이거.
 * - A noun-forming suffix (XSN) stays on the noun, since the learner's
 *   dictionary lists 선생님 and 역사적 as words of their own; the productive
 *   ones that a dictionary does not list with each noun (plural 들, 씩, 쯤,
 *   째, 끼리 ...) do not: 선생님들은 → 선생님, 하나씩 → 하나.
 * - A noun or root followed by a verb- or adjective-forming suffix (하, 되,
 *   also fused as in 했) is looked up as one verb: 공부했다 → 공부하다,
 *   시작되었다 → 시작되다, 깨끗한 → 깨끗하다.
 * - A prefix (XPN, or a determiner written against a noun with no space) stays
 *   on what follows: 맏아들 → 맏아들, 맨손으로 → 맨손. Digits between a
 *   prefix and the noun drop both: 제1장 → 장.
 * - Anything else (adverbs, conjunctions, interjections, a determiner on its
 *   own) is its own form: 빨리 → 빨리.
 * - A noun followed directly by a verb or adjective stem, with no ending
 *   between, is one compound verb: 환영받지 → 환영받다.
 * - A piece the dictionary does not know counts as a noun.
 */
import { longerHeadword } from './korean-headwords';

/** One morpheme of a word, with its Sejong tag: 만나/VV, 았/EP, 다/EF. */
export interface Morpheme {
  surface: string;
  tag: string;
}

const STEMS = new Set(['VV', 'VA', 'VX', 'VCP', 'VCN']);
const VERB_SUFFIXES = new Set(['XSV', 'XSA']);
const NOUN_LIKE = new Set(['NNG', 'NNP', 'NNB', 'NNBC', 'NR', 'NP', 'XR', 'SL', 'SH', 'UNKNOWN']);
const NOUNS = new Set(['NNG', 'NNP', 'NNB', 'NNBC', 'NR', 'NP']);
/** Noun suffixes a dictionary does not list with each noun. */
// 네 "and family, and the others" (더즐리네 "the Dursleys'", 철수네): a name with it is that name (Ane, 14 Dec 2026).
export const PRODUCTIVE_SUFFIXES = new Set(['들', '씩', '쯤', '째', '끼리', '짜리', '어치', '가량', '경', '별', '당', '내', '간', '네']);

/** Endings, particles and digits: nothing a word can be looked up under. */
function passedOver(tag: string): boolean {
  return tag.startsWith('E') || tag.startsWith('J') || tag === 'SN';
}

/** Where a word's dictionary form starts: the morpheme that carries it, and the prefixes before it. */
function headOf(parts: readonly Morpheme[]): { at: number; prefix: string } {
  let i = 0;
  let prefix = '';
  for (; i < parts.length; i++) {
    const { surface, tag } = parts[i]!;
    if (passedOver(tag)) {
      prefix = '';
    } else if (tag === 'XPN' || (tag === 'MM' && NOUNS.has(parts[i + 1]?.tag ?? ''))) {
      prefix += surface;
    } else {
      break;
    }
  }
  return { at: i, prefix };
}

/** After a noun at `at` and the noun suffixes kept on it, the morpheme that turns it into a verb or adjective (공부 + 하): undefined when none does. */
function verbAfterNoun(parts: readonly Morpheme[], at: number): { j: number; verb: Morpheme | undefined } {
  let j = at + 1;
  while (parts[j]?.tag === 'XSN' && !PRODUCTIVE_SUFFIXES.has(parts[j]!.surface)) j++;
  const next = parts[j];
  const joinsVerb = next && (VERB_SUFFIXES.has(next.tag) || next.tag === 'VV' || next.tag === 'VA');
  return { j, verb: joinsVerb ? next : undefined };
}

/** The dictionary form of a word from its morphemes (see the rule at the top of this file); undefined when none can carry it. */
export function koreanLemma(parts: readonly Morpheme[]): string | undefined {
  const { at, prefix } = headOf(parts);
  const head = parts[at];
  if (!head) return undefined;
  if (STEMS.has(head.tag) || VERB_SUFFIXES.has(head.tag)) return `${prefix}${head.surface}다`;
  // An adverb that a verb-forming suffix makes a verb or adjective (잘 + 하: 잘하다, 캄캄 + 하: 캄캄하다); not 안, which negates the verb.
  const suffix = parts[at + 1];
  if (head.tag === 'MAG' && head.surface !== '안' && suffix && VERB_SUFFIXES.has(suffix.tag)) return `${prefix}${head.surface}${suffix.surface}다`;
  if (!NOUN_LIKE.has(head.tag)) return prefix + head.surface;
  const { j, verb } = verbAfterNoun(parts, at);
  const base = prefix + parts.slice(at, j).map((part) => part.surface).join('');
  return verb ? `${base}${verb.surface}다` : base;
}

/**
 * The word's dictionary form as a reader looks it up: a headword the dictionary lists whole that starts at the word's
 * first stem (듯싶은 is 듯싶다, not 듯; korean-headwords.ts), else koreanLemma's. The prefix kept before the stem stays.
 */
export function koreanDictionaryLemma(parts: readonly Morpheme[]): string | undefined {
  return longerAtHead(parts)?.word ?? koreanLemma(parts);
}

/**
 * The listed headword that starts at the word's first stem, with the prefix kept before it; or one that starts at a
 * piece passed over before the stem: 듯싶은 read as the ending 듯 + 싶 + 은, where 듯 + 싶 is 듯싶다.
 */
function longerAtHead(parts: readonly Morpheme[]): { word: string; wordClass: string } | undefined {
  const { at, prefix } = headOf(parts);
  for (let start = 0; start <= at; start++) {
    const longer = longerHeadword(parts.slice(start));
    if (longer) return { word: (start === at ? prefix : '') + longer.word, wordClass: longer.wordClass };
  }
  return undefined;
}

/**
 * The word class of each Sejong tag that carries a word, as Wiktionary names its sections (see Token.wordClass). A
 * proper noun (NNP: 장동건, 동국대학교, 케이프) is a name: the word panel does not show its syllables as a compound's
 * parts (actions.ts), which read 장동건 as 장동 "nutation" + 건 "case" (first-page check, 16 Dec 2026).
 */
const WORD_CLASSES: Record<string, string> = {
  NNG: 'Noun', NNP: 'Proper noun', NNB: 'Noun', NNBC: 'Noun', NP: 'Pronoun', NR: 'Numeral',
  VV: 'Verb', VX: 'Verb', VA: 'Adjective', XSV: 'Verb', XSA: 'Adjective',
  MAG: 'Adverb', MAJ: 'Conjunction', MM: 'Determiner', IC: 'Interjection',
};

/**
 * The class of the word the morphemes make, as the analyser read it in its sentence (Token.wordClass): 이 before a
 * noun is a determiner ("this"), 그 alone a pronoun ("he"). Undefined when its tags do not say.
 */
export function koreanWordClass(parts: readonly Morpheme[]): string | undefined {
  const longer = longerAtHead(parts);
  if (longer) return longer.wordClass;
  const { at } = headOf(parts);
  const head = parts[at];
  if (!head) return parts.length > 0 && parts.every((part) => part.tag.startsWith('J')) ? 'Particle' : undefined;
  const suffix = parts[at + 1];
  if (head.tag === 'MAG' && head.surface !== '안' && suffix && VERB_SUFFIXES.has(suffix.tag)) return WORD_CLASSES[suffix.tag];
  if (!NOUN_LIKE.has(head.tag)) return WORD_CLASSES[head.tag];
  const { verb } = verbAfterNoun(parts, at);
  return WORD_CLASSES[verb ? verb.tag : head.tag];
}

/**
 * The noun under a noun-forming suffix that koreanLemma keeps on it: 해 for 해님 (해 + 님), 선생 for 선생님. The learner's
 * dictionary lists some such words whole and not others, so this is looked up when the whole has no entry (see
 * Token.head). Undefined when the word has no such suffix, or goes on as a verb.
 */
export function koreanHead(parts: readonly Morpheme[]): string | undefined {
  if (longerAtHead(parts)) return undefined;
  const lemma = koreanLemma(parts);
  const at = parts.findIndex((part, i) => part.tag === 'XSN' && i > 0 && NOUN_LIKE.has(parts[i - 1]!.tag));
  if (!lemma || at < 0 || lemma.endsWith('다')) return undefined;
  const suffixes = parts.slice(at).filter((part) => part.tag === 'XSN' && !PRODUCTIVE_SUFFIXES.has(part.surface)).map((part) => part.surface).join('');
  return suffixes && lemma.endsWith(suffixes) && lemma.length > suffixes.length ? lemma.slice(0, -suffixes.length) : undefined;
}
