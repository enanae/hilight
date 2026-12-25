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

import { startingInBaseForm } from '../dictionary/english-forms';
import { verbFor, type VerbPlace } from './english-verb-forms';

/** A piece of a filled definition: words of the definition, or what fills one of its gaps. */
export type FilledPart = { text: string } | { gap: string };

export interface FilledDefinition {
  parts: FilledPart[];
  /** The definition's other senses, after the one filled in ("taking the chance when …"); empty when none. */
  rest: string;
}

/** Where a definition takes the pattern's words: "…", or a doing word in brackets. */
const PLACE = /…|\((?:do|does|doing|done|did)\)/g;
/** A note that the pattern's words stand before it, so that they cannot follow its definition. */
const COMES_AFTER = /[^\s,;] \((?:[^()]*[,;] ?)?after an? [^()]*\)/u;
/** A definition that is one explanation in brackets, with none inside it: "(turns the sentence into a question)". */
const ONLY_EXPLAINS = /^\(([^()]*)\)$/u;
/**
 * A sense that a verb in its dictionary form follows: "want to", "can". The translation has the verb in the form its
 * sentence needs: Finnish voinut suunnitella, "could have planned", read "be able to planned" (Ane, 25 Dec 2026).
 */
const BEFORE_AN_INFINITIVE = /\b(?:(?:able|want|wants|have|has|need|needs|going|about|try|dare|begin|start|used|order|ought|like|know how|get|seem|seems|pretend|decide|manage|fail|continue|hope|intend|love|hate|happen|refuse|forget) to|can|cannot|must|must not|should not|will|would|should|may|might|could|let's|let us|don't|do not)$/u;
/** A sense that ends in a doing word without brackets, after a word or two: "is doing", "would have done". */
const BARE_PLACE = /^(\S.*\s)(doing|done|did|does)$/u;

/**
 * The definition with its gaps filled by `fillings`, one for each gap in order; null when they do not fit it.
 * `dictionaryForms` marks the fillings that are a word's definition rather than words of the sentence's translation:
 * those take the form their place asks for ("have just (done)" with "arrive": "have just arrived").
 */
export function fillDefinition(definition: string, fillings: readonly string[], dictionaryForms: readonly boolean[] = []): FilledDefinition | null {
  if (fillings.length === 0 || fillings.some((filling) => filling.trim() === '')) return null;
  const senses = sensesOf(definition);
  const at = senses.findIndex((sense) => placesIn(sense) === fillings.length);
  if (at >= 0) {
    return { parts: filled(senses[at]!, fillings, dictionaryForms), rest: senses.filter((_, i) => i !== at).join(', ') };
  }
  // No sense says where the words go: one gap goes after the first sense ("want to" + "eat"), unless that sense
  // explains instead of translating ("(the action is done: did, has done)" for 了): the words would trail the note.
  // Nor where the pattern's words come before it: "off, away (after a verb)" read "off jump" (25 Dec 2026).
  if (fillings.length === 1 && placesIn(senses[0] ?? '') === 0 && senses[0] && !explains(senses[0]) && !COMES_AFTER.test(definition)) {
    // A sense that ends in the doing word itself ("is doing", "has done") takes the words in its place, in that form:
    // after it they read "is doing go", "is done cook" (Hindi starter's first page, 20 Dec 2026).
    const bare = BARE_PLACE.exec(senses[0]);
    if (bare) {
      const place = bare[2] as VerbPlace;
      return { parts: [{ text: bare[1]! }, { gap: dictionaryForms[0] ? verbFor(place, fillings[0]!) : fillings[0]! }], rest: senses.slice(1).join(', ') };
    }
    const words = BEFORE_AN_INFINITIVE.test(senses[0]) && !dictionaryForms[0] ? startingInBaseForm(fillings[0]!) : fillings[0]!;
    return { parts: [{ text: `${senses[0]} ` }, { gap: words }], rest: senses.slice(1).join(', ') };
  }
  return null;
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
  return [...sense.matchAll(/\(([^()]*)\)/g)].some(([, inside = '']) => /[:;,]/u.test(inside) || inside.trim().split(/\s+/u).length > 3);
}

function placesIn(sense: string): number {
  return sense.match(PLACE)?.length ?? 0;
}

function filled(sense: string, fillings: readonly string[], dictionaryForms: readonly boolean[]): FilledPart[] {
  const parts: FilledPart[] = [];
  let from = 0;
  let k = 0;
  for (const match of sense.matchAll(PLACE)) {
    if (match.index! > from) parts.push({ text: sense.slice(from, match.index) });
    const filling = asObject(withoutEchoes(fillings[k]!, sense), sense.slice(0, match.index));
    const place = match[0] === '…' ? null : (match[0].slice(1, -1) as VerbPlace);
    parts.push({ gap: place && dictionaryForms[k] ? inPlace(place, filling, fillings[k]!) : place === 'do' ? startingInBaseForm(filling) : filling });
    k++;
    from = match.index! + match[0].length;
  }
  if (from < sense.length) parts.push({ text: sense.slice(from) });
  return parts;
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
  const said = new Set(sense.replace(PLACE, ' ').toLocaleLowerCase().split(/[\s,;:()]+/u).filter(Boolean));
  const words = filling.split(/\s+/u).filter(Boolean);
  while (words.length > 1 && said.has(words[0]!.toLocaleLowerCase())) words.shift();
  while (words.length > 1 && said.has(words[words.length - 1]!.toLocaleLowerCase())) words.pop();
  return words.join(' ');
}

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
