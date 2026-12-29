/**
 * The three meanings a Recognise card offers (story P1): the right one and
 * two meanings of the reader's other saved words, in an order that differs
 * between words, and between one showing of a word and the next in a session
 * (fix story FS11).
 *
 * Pure.
 */
import type { Definition, DictionaryEntry } from '../types';
import { meaningParts } from '../dictionary/explanation';
import { withoutExamples } from './without-examples';
import { primaryLanguage } from '../text/word-key';
import { sharesMeaning } from './word-class';

/** The sense a card shows a word by: its first (or its dictionary form's), never a "plural of" line; undefined without one. */
function firstSense(entry: DictionaryEntry) {
  return entry.definitions.find((d) => !d.formOf) ?? entry.lemmaDefinitions?.find((d) => !d.formOf);
}

/** The entry's first sense up to the first semicolon, examples and all; null when it has none. */
export function firstGlossOf(entry: DictionaryEntry): string | null {
  const sense = firstSense(entry);
  return (sense && firstGloss(sense.text)) || null;
}

/** A sense's definition without the examples that show the word itself. */
function askedBy(entry: DictionaryEntry, language: string, text: string): string {
  return withoutExamples(text.trim(), { language, words: [entry.word], formOf: (word) => word });
}

/** The longest explanation in brackets a choice shows: "goat (animal)", but not "field (distinguished by there being harvests, no matter if …)". */
const LONGEST_EXPLANATION = 40;

/** The most letters a choice shows of a definition that is a list of words for the same thing. */
const LONGEST_LIST = 60;

/** The most words of one of them; a longer one explains the first: "giraffe, mammal of the genus Giraffa". */
const LONGEST_IN_LIST = 4;

const COMMA_OUTSIDE_BRACKETS = /,(?!(?:[^()]|\([^()]*\))*\))/u;

/** A description and no list: "a typically multilayered, often round cake", but not "a chair, a piece of furniture …". */
const ONE_DESCRIPTION = /^an? [^,(]*, (?!an? )/u;

/** The words a definition begins with that fit in a choice, each whole: "to deceive, to cheat, to trick, …" keeps the first few. */
function firstOfList(gloss: string): string {
  if (ONE_DESCRIPTION.test(gloss)) return gloss;
  const [first = '', ...others] = gloss.split(COMMA_OUTSIDE_BRACKETS);
  let kept = first;
  for (const other of others) {
    if (other.trim().split(/\s+/u).length > LONGEST_IN_LIST || kept.length + other.length >= LONGEST_LIST) break;
    kept += `,${other}`;
  }
  return kept;
}

/**
 * A short meaning from an entry, for a Recognise choice: its first sense up to the first semicolon, without a long
 * explanation, and with only the first words of a long list; null when it has none. What an English word means is told
 * in a sentence ("If you twist something, …"), so there it stays whole. A word or an explanation is never cut in the
 * middle: the choice's button shortens it only when it runs out of room (practice-card.css).
 * Of a fixed expression only the meaning, without its name: for suerte in "¡Qué mala suerte!", "bad luck" and not
 * "mala suerte: bad luck", which shows by the word in it which choice is right.
 */
export function shortMeaning(entry: DictionaryEntry, language: string): string | null {
  const sense = firstSense(entry);
  if (!sense) return null;
  const first = firstGloss(askedBy(entry, language, withoutExpression(sense)));
  const { gloss, explanation } = meaningParts(first);
  const answer = explanation.length > LONGEST_EXPLANATION ? gloss : first;
  return (answer.length > LONGEST_LIST && primaryLanguage(language) !== 'en' ? firstOfList(gloss) : answer) || null;
}

/** A definition without the name of the fixed expression it is of: "bad luck" of "mala suerte: bad luck". */
export function withoutExpression(sense: Definition): string {
  const named = sense.expression ? `${sense.expression}: ` : '';
  return sense.text.startsWith(named) ? sense.text.slice(named.length) : sense.text;
}

/**
 * The whole first sense, for a card that shows the definition as its question or under its sentence (Choose,
 * Produce): there is room for all of it there, so nothing is cut (Ane, 10 Dec). Null when it has none.
 */
export function wholeMeaning(entry: DictionaryEntry, language: string): string | null {
  return askedBy(entry, language, firstSense(entry)?.text ?? '') || null;
}

/**
 * A sense's first gloss: up to the first semicolon outside brackets ("bright; clear" is "bright", "time (progress;
 * duration)" stays whole). Labels such as "(chiefly Mandarin…)" are not in the sense: the dictionary reader keeps them
 * apart (Definition.labels). Without the full stop and the capital that some dictionary lines have ("A dancer."): among
 * choices without them, they show which one is right.
 */
export function firstGloss(text: string): string {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ';' && depth === 0) return plainly(text.slice(0, i));
  }
  return plainly(text);
}

const plainly = (gloss: string): string =>
  gloss
    .trim()
    .replace(/(?<!\betc|[.\s])\.$/u, '')
    .replace(/^(?:An?|The|To|What|Used)(?= \p{Ll})/u, (first) => first.toLowerCase());

/**
 * The shape of a meaning, which a reader can see without knowing the word: a description in brackets ("(marks the
 * object)"), a grammar pattern's meaning with a place for other words ("while …", "the more … the more …", "(do)
 * something"), what a verb means ("to hug"), a compound told by its parts ("paper + rest"), or a plain translation.
 * Beside two of another shape, the one of its own shape is the answer.
 */
type Shape = 'description' | 'gap' | 'action' | 'parts' | 'plain';

function shapeOf(meaning: string): Shape {
  const text = meaning.trim();
  if (/^\(.*\)$/u.test(text)) return 'description';
  if (/…|\.\.\.|\((?:do|doing|done|someone|something)\)/u.test(text)) return 'gap';
  if (/ \+ /u.test(text)) return 'parts';
  return /^(?:\(not\) )?to \p{Ll}/u.test(text) && !/^to (?:the|you|me|us|him|her|them|this|that|it|date)\b/u.test(text) ? 'action' : 'plain';
}

/** The words that open the English for a phrase that joins, places or counts others: "in front of", "every month", "as if", "must", "a lot of". */
const SMALL_WORDS = new Set(
  `about above according across after again against ago all almost along alongside already also although always among and any anyone anything
  around as at away back because before behind besides between beyond both but by despite down during each either enough especially even every
  everyone everything except few finally for forever from here how however if immediately in including inside instead into just later less like
  many maybe more most mostly much near neither never no nobody none nor not nothing now nowhere of off often on once one only or other out
  outside over per perhaps rather regarding regardless same several since so some someone something sometimes somewhat soon still such than that
  then there therefore these this those though through throughout thus together too toward towards under unless until up usually very what
  whatever when whenever where wherever whether which while who whoever whose why with within without yet
  able are be bit can cannot could did do does few had has have is it little lot may might must number should was will would`.split(/\s+/u),
);

/** Whether a meaning opens with a small word: beside "taxi" and "happy new year", "every month" is the answer to a phrase of small words. */
function opensSmall(meaning: string): boolean {
  const first = /^(?:\(not\) )?(?:an? )?(\p{L}+)/u.exec(meaning)?.[1] ?? '';
  return SMALL_WORDS.has(first) || first.endsWith('ly');
}

/** A number from a text, the same each time: picks and orders choices without chance. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The three choices for an item: `right` and two others from `pool` that differ from it and from each other
 * (case aside; "have to, must" and "must, have to" are one), of its own shape first (a description in brackets beside
 * descriptions), then of small words where it is ("every month" beside "in front of"), and never the right one alone
 * of its shape. Meanings in `avoid` (those of the round's other cards) are taken only when the pool has too few others,
 * so a card can't be answered by elimination (FS11). `seed` places them; `shownBefore` (how often the
 * card was shown earlier in the session) moves the right one to a new place each time, and draws new wrong ones
 * when it can. Null when the pool has fewer than two such meanings, or none of the right one's shape.
 */
export function threeChoices(right: string, pool: readonly string[], seed: string, avoid: ReadonlySet<string> = new Set(), shownBefore = 0): string[] | null {
  const seen = new Set([right.toLowerCase()]);
  const others: string[] = [];
  const draw = `${seed}#${shownBefore}`;
  // A wrong meaning of another shape than the right one comes last: beside two translations, the one description in
  // brackets is the answer ("(marks the topic: as for)" for Japanese は), and beside two idioms, the one with a place
  // for other words is the grammar pattern ("while …" for 趁……的時候; break test 18 Dec 2026).
  const shape = shapeOf(right);
  const small = opensSmall(right);
  const order = (meaning: string) => (shapeOf(meaning) !== shape ? 4 : 0) + (opensSmall(meaning) !== small ? 2 : 0) + (avoid.has(meaning) ? 1 : 0);
  for (const meaning of [...pool].sort((a, b) => order(a) - order(b) || hash(draw + a) - hash(draw + b))) {
    const key = meaning.toLowerCase();
    if (seen.has(key) || others.some((other) => sharesMeaning(other, meaning))) continue;
    seen.add(key);
    others.push(meaning);
    if (others.length === 2) break;
  }
  // The right one alone of its shape would give itself away: no choices then, as for too few.
  if (others.length < 2 || others.every((other) => shapeOf(other) !== shape)) return null;
  return placeRight(right, others, seed, shownBefore);
}

/**
 * `right` placed among the two `others`: at a place `seed` sets, moved one or two places on each time the card comes
 * back (`shownBefore`), never zero, so that the right answer moves each time (Recognise, FS11; Choose, CH2).
 */
export function placeRight(right: string, others: readonly string[], seed: string, shownBefore = 0): string[] {
  const at = (hash(seed) + shownBefore * (1 + (hash(`${seed}/step`) % 2))) % 3;
  const choices = [...others];
  choices.splice(at, 0, right);
  return choices;
}
