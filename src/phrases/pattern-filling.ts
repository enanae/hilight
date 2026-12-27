/**
 * A grammar pattern's definition filled in with what fills the pattern in one sentence (pattern panel round, 17 Dec
 * 2026). Ane asked what a reader needs to understand how 趁……的時候 is used in 趁河馬從水裡出來吃草的時候; 17 simulated
 * readers put the definition filled in with the sentence's own words first: "while [the hippo comes out of the water to
 * eat grass]", not a row for each word inside the pattern.
 *
 * A definition marks where the words it is built around go with "…" ("while …") or with a doing word in brackets
 * ("(do) again", "have just (done)"). Its first sense with as many such places as the pattern has gaps is filled in;
 * a first sense with none, for a pattern of one gap, gets the gap after it ("want to [eat]"). The senses after the
 * filled one stay as they are, for a short line under it.
 */

import { verbFor, type VerbPlace } from './english-verb-forms';
import { deniesTwice, placeAfter, verbInPlace, withoutLooseEnds } from './gap-english';

/** A piece of a filled definition: words of the definition, or what fills one of its gaps. */
export type FilledPart = { text: string } | { gap: string };

export interface FilledDefinition {
  parts: FilledPart[];
  /** The definition's other senses, after the one filled in ("taking the chance when …"); empty when none. */
  rest: string;
}

/** Where a definition takes the pattern's words: "…", a verb in "…ing" (a "make" in it read "makeing", 27 Dec 2026), or a doing word in brackets. */
const PLACE = /…ing\b|…|\((?:do|does|doing|done|did)\)/g;
/** A note that the pattern's words stand before it, so that they cannot follow its definition. */
const COMES_AFTER = /[^\s,;] \((?:[^()]*[,;] ?)?after an? [^()]*\)/u;
/** A definition that is one explanation in brackets, with none inside it: "(turns the sentence into a question)". */
const ONLY_EXPLAINS = /^\(([^()]*)\)$/u;
/** A sense that ends in a doing word without brackets, after a word or two: "is doing", "would have done", "has gone". */
const BARE_PLACE = /^(\S.*\s)(doing|done|did|does|gone)$/u;
/** A sense that only adds to the ones before it, and is no frame for words: 'also "of (do)ing" after a word such as fear'. */
const ADDS = /["“”]/u;
/** A note at a sense's end that names the grammar or the style: "is (being) done (the passive)", "in order to (written)". */
const NOTE_AT_END = /\s\((the [^()]*|written|spoken)\)$/u;
/** What stands at a sense's end for the pattern's words: "after (something happened)", "manage to (it worked out)", "will (be doing)". */
const STANDS_FOR_WORDS = /\s\((?:something|someone|somewhere|it|doing|be doing)(?: [^(),:;]*)?\)$/u;

/**
 * What fills a gap: a verb's definition, in its dictionary form ("arrive"); other words, of the sentence's translation
 * or of a definition; or the page's own words, in a book read in English.
 */
export type FillingKind = 'verb' | 'words' | 'page';

/**
 * The definition with its gaps filled by `fillings`, one for each gap in order; null when they do not fit it, since a
 * definition without them says more than one that makes no English (gap-english.ts). `kinds` says what each filling is
 * ('words' where it is left out): a verb's definition takes the form its place asks for ("have just (done)" with
 * "arrive": "have just arrived"), and words of the translation fill a verb's place only where they start with a verb.
 */
export function fillDefinition(definition: string, fillings: readonly string[], kinds: readonly FillingKind[] = []): FilledDefinition | null {
  if (fillings.length === 0 || fillings.some((filling) => filling.trim() === '')) return null;
  const senses = sensesOf(definition);
  const at = senses.findIndex((sense) => placesIn(sense) === fillings.length && !ADDS.test(sense));
  const rest = (without: number) => senses.filter((_, i) => i !== without).join(', ');
  if (at >= 0) {
    const parts = filled(senses[at]!, fillings, kinds);
    return parts && { parts, rest: rest(at) };
  }
  // No sense says where the words go: one gap goes after the first sense ("want to" + "eat"), unless that sense
  // explains instead of translating ("(the action is done: did, has done)" for 了): the words would trail the note.
  // Nor where the pattern's words come before it: "off, away (after a verb)" read "off jump" (25 Dec 2026).
  const first = senses[0] ?? '';
  if (fillings.length !== 1 || !first || placesIn(first) > 0 || ADDS.test(first) || explains(first) || COMES_AFTER.test(definition)) return null;
  const note = NOTE_AT_END.exec(first)?.[1];
  const frame = first.replace(NOTE_AT_END, '').replace(STANDS_FOR_WORDS, '');
  // A sense that ends in the doing word itself ("is doing", "has done") takes the words in its place, in that form:
  // after it they read "is doing go", "is done cook" (Hindi starter's first page, 20 Dec 2026).
  const [, bare, doing] = BARE_PLACE.exec(frame) ?? [];
  const before = bare ?? `${frame} `;
  const place = doing ? (doing === 'gone' ? 'done' : (doing as VerbPlace)) : placeAfter(frame);
  const gap = inGap(fillings[0]!, kinds[0] ?? 'words', place, before, before);
  return gap === null ? null : { parts: [{ text: before }, { gap }], rest: [...(note ? [note] : []), ...senses.slice(1)].join(', ') };
}

/**
 * A definition that cannot be filled in, as the card shows it: its first sense on the card's line and its other senses
 * for the short line under it, as when it is filled. Senses here are what a ";" outside brackets parts, not a comma:
 * "the word before 的 describes the word after it (我的腳 my foot, …); in older books, before a verb, …" (Ane, 17 Dec
 * 2026: three senses with their examples in one block of five lines was "a bit chaotic").
 */
export function unfilledDefinition(definition: string): FilledDefinition {
  const [first = '', ...others] = sensesOf(withoutBarePlaces(definition), ';');
  return { parts: [{ text: first }], rest: others.join('; ') };
}

/**
 * A definition without the senses that are only the place of the pattern's words: "…; puts what is acted on before the
 * verb" (把) is "puts what is acted on before the verb" wherever no sentence fills it, as in Vocabulary and Practice.
 * And without the brackets around one that only explains: they tell fillDefinition not to put words after it, and tell a
 * reader nothing.
 */
export function withoutBarePlaces(definition: string): string {
  return sensesOf(definition.replace(ONLY_EXPLAINS, '$1'), ';')
    .filter((sense) => sense.replace(PLACE, '').trim() !== '')
    .join('; ');
}

/** The senses of a definition, split at commas and semicolons (or only at `stops`) outside brackets. */
function sensesOf(definition: string, stops = ',;'): string[] {
  const senses: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < definition.length; i++) {
    const c = definition[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (stops.includes(c!) && depth === 0) {
      senses.push(definition.slice(start, i));
      start = i + 1;
    }
  }
  senses.push(definition.slice(start));
  return senses.map((sense) => sense.trim()).filter(Boolean);
}

/** Whether a sense holds a note in brackets rather than a short word or two: "(ei takes the person's ending, …)", "(an order, as from a parent)". */
function explains(sense: string): boolean {
  // An example after a colon: "must (be done): minun on mentävä" read "… minun on mentävä ensure" (25 Dec 2026).
  if (/[:：]/u.test(sense.replace(/\([^()]*\)/gu, ''))) return true;
  return [...sense.matchAll(/\(([^()]*)\)/g)].some(([, inside = '']) => /[:;,]/u.test(inside) || inside.trim().split(/\s+/u).length > 3);
}

function placesIn(sense: string): number {
  return sense.match(PLACE)?.length ?? 0;
}

function filled(sense: string, fillings: readonly string[], kinds: readonly FillingKind[]): FilledPart[] | null {
  const parts: FilledPart[] = [];
  let from = 0;
  let k = 0;
  for (const match of sense.matchAll(PLACE)) {
    if (match.index! > from) parts.push({ text: sense.slice(from, match.index) });
    const before = sense.slice(0, match.index);
    const place = placeOf(match[0], before.trim());
    const gap = inGap(fillings[k]!, kinds[k] ?? 'words', place, before, sense);
    if (gap === null) return null;
    parts.push({ gap });
    k++;
    from = match.index! + match[0].length;
  }
  if (from < sense.length) parts.push({ text: sense.slice(from) });
  return parts;
}

/** The form of a verb that the place `written` in a definition asks for, after `before`; null where it is no verb's. */
function placeOf(written: string, before: string): VerbPlace | null {
  if (written === '…ing') return 'doing';
  // "to …" on its own is where something goes ("to [the audit department]"); "want to …" takes a verb.
  if (written === '…') return before === 'to' ? null : placeAfter(before);
  return written.slice(1, -1) as VerbPlace;
}

/** The words as they read in a gap after `before`, in the form its place asks for; null when they cannot stand there. */
function inGap(given: string, kind: FillingKind, place: VerbPlace | null, before: string, sense: string): string | null {
  if (kind === 'page') return given;
  const filling = asObject(withoutEchoes(given, sense), before);
  if (kind === 'verb') return place ? inPlace(place, filling, given) : filling;
  if (!filling || NOT_ENGLISH.test(filling) || deniesTwice(sense, filling) || saysAgain(filling, place, sense)) return null;
  return place ? verbInPlace(place, given, before) : filling;
}

/**
 * A verb's definition in the form its place asks for. One that starts with "be" (`given`: "be closed") lost it as an
 * echo of the pattern's own "be" (`filling`: "closed"), and what is left is no verb to change: Korean 닫혀 있다 read
 * "be closeded", 보이고 있다 "be seening" (23 Dec 2026).
 */
function inPlace(place: VerbPlace, filling: string, given: string): string {
  if (given !== `be ${filling}`) return verbFor(place, filling);
  return place === 'done' ? filling : verbFor(place, given);
}

/**
 * Whether a word's definition is a verb's ("to keep"), whose words can take the form a place asks for. Any other
 * filling is left as it is: "on foot" (caminando) read "be onning foot" (Spanish starter's first page, 20 Dec 2026).
 */
export function isVerbDefinition(definition: string): boolean {
  return /^to\s/iu.test(sensesOf(englishOf(definition))[0] ?? '');
}

/**
 * A dictionary definition of one word made to fill a gap: "to keep" fills "try to …" as "keep". '' when it has no
 * English of its own to give: a definition that starts with the word's own spellings ("飲む, 呑む:[note 1] to drink")
 * put "飲む" in the gap, "try to 飲む", and one with a reading and a date, "toward 【河馬】 [from 1816] a
 * hippopotamus" (Japanese starter's first page, 20 Dec 2026).
 */
export function asFilling(definition: string): string {
  const first = (sensesOf(englishOf(definition))[0] ?? '').replace(/^to\s+/i, '');
  // Nor one that only explains: 了 "(completed action marker)" read "starts to (completed action marker)" (25 Dec 2026).
  return NOT_ENGLISH.test(first) || ONLY_EXPLAINS.test(first) ? '' : first;
}

/** Letters of any script but the Latin one. */
const NOT_ENGLISH = /(?![\p{Script=Latin}])\p{L}/u;

/** A definition without what comes before its English: a reading in 【】, a date or note in [], the word's own spellings and a colon. */
function englishOf(definition: string): string {
  return definition
    .replace(/【[^】]*】/gu, ' ')
    .replace(/\[(?:from|note)\b[^\]]*\]/giu, ' ')
    .replace(/^[^:：]*(?![\p{Script=Latin}])\p{L}[^:：]*[:：]/u, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

/**
 * A filling without the words at its ends that the definition already says around it. A word's part of the sentence's
 * translation often takes a word of the pattern's own with it: 誰 in 念給誰聽, "Who can I read to?", came back as
 * "Who to", and "to …" read "to Who to" (Ane, 18 Dec 2026). Never all of it.
 */
function withoutEchoes(filling: string, sense: string): string {
  const said = saidIn(sense);
  const words = filling.split(/\s+/u).filter(Boolean);
  while (words.length > 1 && said.has(words[0]!.toLocaleLowerCase())) words.shift();
  while (words.length > 1 && said.has(words[words.length - 1]!.toLocaleLowerCase())) words.pop();
  const left = words.join(' ');
  // What is left of "more for" once the definition's "more" is gone may say nothing by itself.
  return left === filling ? filling : withoutLooseEnds(left);
}

/** The words a sense says itself, around its places; not those of an example in brackets ("as … as (så stor som: as big as)"). */
const saidIn = (sense: string): Set<string> => new Set(sense.replace(/\([^()]*:[^()]*\)/gu, ' ').replace(PLACE, ' ').toLocaleLowerCase().split(/[\s,;:()]+/u).filter(Boolean));

/** Whether the filling is one word that the sense says already; the "be" of "be going to [be]" is another one. */
const saysAgain = (filling: string, place: VerbPlace | null, sense: string): boolean => saidIn(sense).has(filling.toLocaleLowerCase()) && !(place === 'do' && filling === 'be');

/** English words that start a translated sentence with a capital they lose inside the definition: "Who" in "Who can I read to?". */
const SENTENCE_STARTS = new Set(['who', 'whom', 'what', 'which', 'where', 'when', 'why', 'how', 'he', 'she', 'it', 'we', 'they', 'you', 'this', 'that', 'these', 'those', 'there', 'the', 'a', 'an', 'my', 'your', 'his', 'her', 'our', 'their', 'its', 'some', 'someone', 'something', 'everyone', 'everything', 'nobody', 'nothing']);

/**
 * A gap's part of the sentence's translation as it reads inside the definition: without the capital it had only for
 * standing first in the sentence ("gives Who to" read as a name). A name keeps its capital.
 */
export function inDefinition(words: string, sentence: string): string {
  const first = words.split(/\s+/u)[0] ?? '';
  if (!sentence.startsWith(first) || !SENTENCE_STARTS.has(first.toLocaleLowerCase())) return words;
  return first.toLocaleLowerCase() + words.slice(first.length);
}

/** A pronoun after a preposition takes its object form: "to whom", "for him" (Ane's card read "to who", 18 Dec 2026). */
const OBJECT_FORMS: Readonly<Record<string, string>> = { who: 'whom', he: 'him', she: 'her', they: 'them', we: 'us', i: 'me' };
const PREPOSITION_BEFORE = /\b(?:to|for|with|by|from|at|about|of)\s*$/iu;

function asObject(filling: string, before: string): string {
  const object = OBJECT_FORMS[filling.toLocaleLowerCase()];
  return object && PREPOSITION_BEFORE.test(before) ? object : filling;
}
