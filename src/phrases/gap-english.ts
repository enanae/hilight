/**
 * What the sentence's translation has for the words inside a grammar pattern, made fit to stand in the pattern's
 * definition, or nothing. A card read "neither [corners not filled dirt] nor" for "etteivät nurkat täyty liasta enkä"
 * (Finnish, 25 Dec 2026): the engine says which English words came from the gap's words, and those were joined as they
 * came, though they stood apart in "that the corners were not filled with dirt", and one was the "not" that the
 * definition says itself. Showing less is better than showing words that make no English, so a gap is filled only with
 *
 * 1. one unbroken piece of the translation (markedRun in translate/marked.ts), without the small words left hanging at
 *    its ends;
 * 2. no second "not" where the definition has one;
 * 3. a verb in the form its place asks for ("can (do)", "has (done)", "stop (doing)"), where the place is a verb's.
 *
 * A gap that gets nothing here is filled with its word's own definition, or the card shows the definition unfilled.
 * Pure.
 */
import { englishBase, startingInBaseForm } from '../dictionary/english-forms';
import { isIrregularBase, isParticiple, verbFor, type VerbPlace } from './english-verb-forms';

/** Words that cannot end a piece of English cut out of its sentence: "made the", "products and". */
const NEVER_LAST = new Set(['a', 'an', 'the', 'and', 'or', 'but', 'nor', 'of', 'my', 'your', 'his', 'our', 'their', 'its', 'that', 'than', 'because', 'if', 'as']);
/** Words that cannot start one inside a definition: "and services", "that were doing". */
const NEVER_FIRST = new Set(['and', 'or', 'but', 'nor', 'that', 'which', 'then']);

/** Forms of "be" and "have". */
const BE = new Set(['be', 'am', 'is', 'are', 'was', 'were', 'been', 'being']);
const HAVE = new Set(['have', 'has', 'had', 'having']);
/** Words that say nothing of the gap's words when nothing else stands beside them, with marks that are no word. */
const SAYS_NOTHING = new Set(['', 'there', 'that', 'it', 'the', 'a', 'an', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'and', 'or', 'not', 'also', 'so', 'as', 'is', 'are', 'was', 'were', 'i', 'he', 'she', 'we', 'they']);

const NEGATIVE = /^(?:not|no|never|neither|nor|nobody|nothing|none|nowhere|without|cannot|\w+n['’]t)$/iu;

const wordsOf = (text: string): string[] => text.split(/\s+/u).filter(Boolean);
const bare = (word: string): string => word.toLocaleLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** A piece of the translation without the small words and marks left hanging at its ends. */
export function withoutLooseEnds(piece: string): string {
  const words = wordsOf(piece);
  while (words.length > 0 && NEVER_FIRST.has(bare(words[0]!))) words.shift();
  while (words.length > 0 && NEVER_LAST.has(bare(words.at(-1)!))) words.pop();
  // Cut off before what it says: "I was", or only small words, "there", "it is".
  if (words.every((word) => SAYS_NOTHING.has(bare(word))) || (words.length > 1 && BE.has(bare(words.at(-1)!)))) return '';
  // Marks of the sentence around it go, but not the last stop of "U.S.".
  const text = words.join(' ').replace(/^[\s,;:.!?…"“”()–—-]+|[\s,;:!?…"“”()–—-]+$/gu, '');
  return /\.\p{L}\.$/u.test(text) ? text : text.replace(/[\s.]+$/u, '');
}

/** Whether the definition says "not" and the words for its gap say it again. */
export function deniesTwice(sense: string, filling: string): boolean {
  const denies = (text: string) => wordsOf(text).some((word) => NEGATIVE.test(bare(word)));
  return denies(sense) && denies(filling);
}

/** Words that may stand before the verb: "should [also include]", "has [long believed]". */
const BEFORE_A_VERB = new Set(['also', 'always', 'already', 'often', 'still', 'just', 'even', 'only', 'soon', 'ever', 'once', 'then', 'now', 'again', 'sometimes', 'really', 'long', 'first', 'both', 'all', 'not', 'never']);
/** Forms of helping verbs, which the definition has already: "has [have eaten]", "be [were looking for]", "must [to live]". */
const HELPERS = new Set(['to', 'be', 'am', 'is', 'are', 'was', 'were', 'been', 'being', 'have', 'has', 'had', 'having', 'will', 'would', 'can', 'could', 'may', 'might', 'must', 'shall', 'should', 'do', 'does', 'did', 'going']);
/** Words that are no verb: a gap that starts with one says who or what, not what is done ("can [he receive]"). */
const NO_VERB = new Set(
  `a an the this that these those my your his her its our their to born i you he she it we they me him us them one who whom whose what which where when why how
  in on at by for from with without of off out up down into onto over under about after before between through during against toward towards since until as than like
  and or but nor so if because although though while there here yes no some any many much more most less least few several every each other another such same own
  too very quite rather almost enough well together someone something anyone anything everyone everything nobody nothing today tomorrow yesterday`.split(/\s+/u),
);
/** Ends of nouns and adjectives that no verb in its dictionary form has. */
const NOUN_END = /(?:[ts]ion|ness|ity|ism|ship|hood|ous|ful|less|able|ible|ical|ings|ers|ors)$/u;

const isAdverb = (word: string): boolean => BEFORE_A_VERB.has(word) || (/..ly$/u.test(word) && !/^(?:apply|rely|reply|supply|imply|comply|multiply|fly|ally|rally|bully)$/u.test(word));

/**
 * The words with their verb in the form `place` asks for; null when they do not start with a verb, so that they
 * cannot stand there. "also include" may follow "should", and "were looking for" follows "be" as "looking for".
 * `before` is what the definition says before the place.
 */
export function verbInPlace(place: VerbPlace, filling: string, before = ''): string | null {
  const words = withoutSaidVerb(wordsOf(filling), before);
  const first = words.findIndex((word) => !isAdverb(bare(word)));
  if (first < 0) return null;
  const adverbs = words.slice(0, first);
  const afterBe = BE.has(bare(wordsOf(before).at(-1) ?? ''));
  let rest = words.slice(first);
  // What follows "to" or "will" is a verb, whatever it looks like: "keep [to work]" is "keep [working]".
  let surelyVerb = false;
  // A helping verb goes when the verb it helps follows it: not the "have" of "have a house", nor a "be" that is all there is.
  while (rest.length > 1 && HELPERS.has(bare(rest[0]!)) && helps(bare(rest[0]!), rest.slice(1), afterBe)) {
    surelyVerb = ['to', 'do', 'does', 'did', ...MODALS].includes(bare(rest[0]!));
    rest = rest.slice(1);
    while (rest.length > 1 && isAdverb(bare(rest[0]!))) adverbs.push(rest.shift()!);
  }
  // A helping verb left alone says nothing: "have (something) [will]", "has [has]", "is [being]".
  if (rest.length === 1 && (MODALS.has(bare(rest[0]!)) || (place === 'done' && /^ha(?:s|ve)$/u.test(bare(rest[0]!))) || (afterBe && BE.has(bare(rest[0]!))))) return null;
  const again = SAID_IN_OTHER_WORDS.find(({ after, start }) => after.test(before.trim()) && start.test(rest.join(' ')));
  if (again) rest = wordsOf(rest.join(' ').replace(again.start, ''));
  const verb = formOf(place, rest.join(' '), afterBe, surelyVerb);
  return verb === null ? null : [...adverbs, verb].join(' ');
}

const MODALS = new Set(['will', 'would', 'can', 'could', 'may', 'might', 'must', 'shall', 'should']);

/** Words that say what the definition says before them: "must [have to be developed]", "can [be able to go]". */
const SAID_IN_OTHER_WORDS = [
  { after: /(?:must|should|have to)$/iu, start: /^(?:have|has|had) to(?=\s\S)/iu },
  { after: /(?:can|cannot|able to)$/iu, start: /^(?:be |is |are |was |were )?able to(?=\s\S)/iu },
];

/** The words without a verb that the definition says before them: "start to [started to cry]", "stop [stop smoking]", "can [can do]". */
function withoutSaidVerb(words: readonly string[], before: string): readonly string[] {
  const said = new Set(wordsOf(before).map((word) => englishBase(bare(word))));
  const [first = '', second = ''] = words.map(bare);
  if (BE.has(first) || !said.has(englishBase(first))) return words;
  if (second === 'to' && words.length > 2) return words.slice(2);
  return MODALS.has(first) || /ing$/u.test(second) ? words.slice(1) : words;
}

/** Whether `helper` only helps the verb after it: "to go", "have eaten", "were looking". */
function helps(helper: string, after: readonly string[], afterBe: boolean): boolean {
  const next = bare(after.find((word) => !isAdverb(bare(word))) ?? '');
  // "is to bring", "going to stop": the "to" goes next.
  if (next === 'to' && (BE.has(helper) || helper === 'going')) return after.length > 1 && !NO_VERB.has(bare(after.at(-1)!));
  if (helper === 'going') return false;
  if (!next || NO_VERB.has(next)) return false;
  if (HAVE.has(helper)) return isParticiple(next);
  // "be closed" is what is done to it, and keeps its "be" unless the definition has one: "can [be closed]", "is [closed]".
  if (BE.has(helper)) return /ing$/u.test(next) || (afterBe && isParticiple(next));
  return true;
}

/** Words that start with a verb, with that verb in the place's form; null when their first word is not known to be one. */
function formOf(place: VerbPlace, words: string, afterBe: boolean, surelyVerb: boolean): string | null {
  const [, first = '', after = ''] = /^([a-z]+)(?!['’])(?![a-z])(.*)$/su.exec(words) ?? [];
  if (!first || NO_VERB.has(first) || (afterBe && BE.has(first))) return null;
  if (place === 'doing' && /..ing$/u.test(first)) return words;
  // "was [considered]" for "was doing": what is done to someone stays so, or the sentence would say the opposite.
  if ((place === 'done' || (place === 'doing' && afterBe)) && isParticiple(first)) return words;
  if (place === 'did' && /ed$/u.test(first)) return words;
  const base = baseOf(first);
  if (base === null) return null;
  // A participle the forms' own list lacks: "arisen", "swept".
  if (place === 'done' && base !== first && /[nt]$/u.test(first) && !isIrregularBase(base)) return words;
  // Only a word known to be a verb takes an ending: "thousands" read "thousandsed", "company" "companying".
  if (place !== 'do' && base === first && !surelyVerb && !isIrregularBase(first)) return null;
  return place === 'do' ? base + after : verbFor(place, base + after);
}

/**
 * The dictionary form of an English verb as far as its spelling tells; null for a word that shows it is none. A plain
 * word ("thousand") is taken for a verb only where the place takes one as it is, "to (do)".
 */
function baseOf(word: string): string | null {
  if (isIrregularBase(word)) return word;
  const base = startingInBaseForm(word);
  if (base !== word) return base;
  if (/(?:ed|ing)$/u.test(word) && !/^(?:need|feed|bleed|breed|speed|seed|weed|heed|exceed|proceed|succeed|bring|sing|ring|sting|swing|fling|cling|spring|string|wring)$/u.test(word)) return null;
  const single = englishBase(word);
  if (isIrregularBase(single)) return single;
  return NOUN_END.test(word) || /[^su]s$/u.test(word) ? null : word;
}

/** What a definition without a marked place asks for after it, by its last words; null when it may be anything. */
export function placeAfter(sense: string): VerbPlace | null {
  if (BEFORE_AN_INFINITIVE.test(sense) && !BEFORE_A_NOUN.test(sense)) return 'do';
  if (/(?:^|\s)(?:has|have|had)(?: not| just| never| ever)?$/iu.test(sense)) return 'done';
  if (/(?:^|\s)(?:stop|keep|avoid|finish)$/iu.test(sense)) return 'doing';
  return null;
}

/** A "to" that a noun follows: "according to". */
const BEFORE_A_NOUN = /(?:according|thanks|due|owing|contrary|prior|next|close|similar|equal|related|compared|opposed|addition|amounts|up) to$/iu;
/** A sense that a verb in its dictionary form follows: "want to", "can". */
const BEFORE_AN_INFINITIVE =
  /(?:^|\s)(?:to|can|cannot|must|must not|should not|will|would|should|may|might|could|let's|let us|don't|do not|had better|would rather|please|did|did not)$/iu;
