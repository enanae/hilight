/**
 * What the word panel shows of a looked-up word, worked out from the lookup
 * and the analyser's gloss (stories R5, R6 and R8), apart from how it is drawn:
 *
 * - the meanings, in the dictionary's order: the analyser's gloss first (a
 *   Japanese, Chinese or Korean word), then the entry's own senses and, for an
 *   inflected form, its dictionary form's senses, first when the entry's first line is the form;
 * - the meaning Here shows: the reader's pick when it is still one of them,
 *   else the first;
 * - the word class and dictionary form for the header ("verb · rozar");
 * - what form of which word it is ("first-person singular imperfect of rozar").
 */
import { isMadeFrom, isMadeFromVerb } from '../../../dictionary/arabic-word-class';
import { partOfSpeechLabel } from '../../../dictionary/wiktionary';
import { isLetterName } from '../../../dictionary/letter-names';
import type { Definition, DictionaryEntry, LookupResult } from '../../../types';
import { definitionsOfKey, isUnderFormOf } from '../../definition-owner';

export interface Sense {
  text: string;
  /** The word class, as the dictionary names it ("verb"), or ''. */
  partOfSpeech: string;
  /** A sense that only names a letter of the alphabet: listed last (see lettersLast). */
  letterName?: true;
  /** The dictionary form whose meaning this is, where the word is a form of more than one (Definition.of). */
  of?: string;
  /** The meaning of a fixed expression the word is read inside here ("a través de": through), named by `of`. */
  expression?: true;
  /** A sense the language's analyser gave the word in this sentence (Token.gloss): it already fits the word's class there. */
  fromAnalyser?: true;
  /** HiLight's own short definition of a common grammar word (Definition.ownSense, grammar-senses.ts). */
  ownSense?: true;
  /** A definition in simple words (Definition.simple, simple-english.ts). */
  simple?: true;
  /** A meaning of the word that this one is only made from ("verbal noun of"), not a form of (sense-fit.ts). */
  ofItsRoot?: true;
}

/** Text as compared with the gloss: lower case, without punctuation or spaces at its ends. */
const plain = (text: string) => text.toLowerCase().replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '').replace(/\s+/g, ' ');
const SENSE_SEPARATOR = /[;；]/;

/** The senses of the analyser's gloss as compared: each line without its reading, split at semicolons. */
export function glossSet(gloss: string): Set<string> {
  const senses = gloss.split('\n').flatMap((line) => line.slice(line.indexOf('\t') + 1).split(SENSE_SEPARATOR));
  return new Set(senses.map(plain).filter(Boolean));
}

/** Whether a definition says nothing the gloss does not: every sense of it is one of the gloss's. */
export function repeatsGloss(text: string, gloss: Set<string>): boolean {
  const senses = text.split(SENSE_SEPARATOR).map(plain).filter(Boolean);
  return senses.length > 0 && senses.every((sense) => gloss.has(sense));
}

/** The senses of the analyser's gloss: one per line, without the reading before its tab. */
export function glossSenses(gloss: string | undefined): Sense[] {
  if (!gloss) return [];
  return gloss
    .split('\n')
    .map((line) => line.slice(line.indexOf('\t') + 1).trim())
    .filter(Boolean)
    .map((text) => ({ text, partOfSpeech: '', fromAnalyser: true as const }));
}

const asSense = (d: Definition): Sense => {
  const partOfSpeech = partOfSpeechLabel(d.partOfSpeech);
  return { text: d.text, partOfSpeech, ...(isLetterName(d.text) && { letterName: true as const }), ...(d.of && { of: d.of }), ...(d.ownSense && { ownSense: true as const }), ...(d.simple && { simple: true as const }) };
};

/**
 * The senses with letter names last. A sense's label (old, figurative, of a trade) is not used to order them, though
 * Wiktionary often lists an old or figurative sense first (French assiette: "manner of being seated" before "plate"):
 * its definition endpoint keeps a label's place but not its words, and most labels name a field ("zoology") or a
 * register, not a rare use. Moving labelled senses back made 6 of 416 first senses better and 20 worse in the starter
 * books (definition check, 9 Dec: Turkish kuş became "a piece of fabric" instead of "bird", Russian мой "to wash").
 */
function lettersLast(senses: readonly Sense[]): Sense[] {
  return [...senses.filter((sense) => !sense.letterName), ...senses.filter((sense) => sense.letterName)];
}

/**
 * Whether the entry's dictionary form's meanings come before the word's own. `follows`, where known, is the word
 * whose level the word shows (vocabulary.levelWord): the panel offers first the meanings of that word, so that the
 * colour on the page and the definition beside it are about the same word ("van": ir, though the dictionary lists the
 * noun van first). Otherwise the dictionary's order decides: when its first line is the form ("era": first a form of
 * ser, then the noun era), the form's meanings come first, as the word is most often that form.
 */
function lemmaFirst(entry: DictionaryEntry, follows: string | undefined): boolean {
  const lemma = lemmaOf(entry, entry.word)?.toLowerCase();
  const followed = follows?.toLowerCase();
  if (madeFromVerbWithMeaning(entry) || activeVerbWithMeaning(entry) || differsInCapitals(entry)) return false;
  if (lemma !== undefined && followed === lemma) return true;
  if (followed !== undefined && entry.lemmaDefinitions?.some((d) => !d.ofParticiplesVerb && d.of?.toLowerCase() === followed)) return true;
  if (followed !== undefined && followed === entry.word.toLowerCase()) return false;
  return entry.definitions[0]?.formOf ?? false;
}

/**
 * Whether the dictionary form is only the same letters with other capitals, and the word has a meaning of its own: it is
 * no form of the other word (goat was "a member of the government of all the talents", GOAT's; 25 Dec 2026).
 */
const differsInCapitals = (entry: DictionaryEntry): boolean =>
  entry.lemma !== undefined && entry.lemma !== entry.word && entry.lemma.toLowerCase() === entry.word.toLowerCase() && entry.definitions[0]?.formOf !== true;

/**
 * Whether the word is a participle or verbal noun with a meaning of its own under the same heading: ذَاهِب is "active participle of
 * ذَهَبَ", then "going", and "going" is what it means in a sentence, before the verb's "to go, to travel", also once its
 * level follows the verb (Arabic starter check, 18 Dec 2026: marking ذَاهِبُونَ changed "going" to "to go"). So is an
 * Arabic one listed as a noun or adjective, and a verbal noun: مُتَاح is "available", not "to make possible", and مُدَرِّب
 * "coach", not دَرْب "path" (27 Dec 2026).
 */
function madeFromVerbWithMeaning(entry: DictionaryEntry): boolean {
  const isParticiple = (d: Definition) => /^participle$/iu.test(d.partOfSpeech.trim()) && /\bparticiple of\b/iu.test(d.text);
  // French tire is a verbal noun of tirer too, "pulling", but its page begins with the form of tirer it nearly always is.
  const beginsWithForm = entry.definitions[0]?.formOf === true && !isMadeFrom(entry.definitions[0]);
  const madeFromVerb = (d: Definition) => isParticiple(d) || (!beginsWithForm && isMadeFromVerb(d));
  return entry.definitions.some((d) => d.formOf && madeFromVerb(d) && entry.definitions.some((own) => !own.formOf && own.group === d.group));
}

/**
 * Whether the word is an Indonesian verb with me- whose page says what it means beside the word it is made from:
 * memberikan is "active of berikan", then "to give". What its own page says comes first: the page of berikan begins
 * with "to fish" (from ikan "fish"), and that of tuju with "to point" for menuju "to go towards" (26 Dec 2026).
 */
function activeVerbWithMeaning(entry: DictionaryEntry): boolean {
  return entry.definitions.some((d) => d.formOf && /^active of\b/iu.test(d.text) && entry.definitions.some((own) => !own.formOf && own.partOfSpeech === d.partOfSpeech));
}

/** The meanings of the word its level follows first, where the word is a form of more than one ("baja": bajo's, then bajar's). */
function followedFirst(definitions: Definition[], follows: string | undefined): Definition[] {
  const followed = follows?.toLowerCase();
  if (followed === undefined) return definitions;
  const its = (d: Definition) => d.of?.toLowerCase() === followed;
  return [...definitions.filter(its), ...definitions.filter((d) => !its(d))];
}

const asRootSense = (d: Definition): Sense => ({ ...asSense(d), ofItsRoot: true });

/**
 * Whether the dictionary calls the word no plural, feminine or other form of its dictionary form: it is made from it
 * (شعور "feeling", verbal noun of شعر), or only the table of forms joins the two (وطني "national", وطن "homeland").
 */
const onlyMadeFrom = (entry: DictionaryEntry): boolean => !entry.definitions.some((d) => d.formOf && !isMadeFrom(d));

/**
 * Every meaning the panel can show for the word, with none twice: the analyser's gloss, then the senses of its
 * entry that the gloss leaves out (`more`, each on its own), then the dictionary's, the meanings of the word its
 * level follows (`follows`) first (see lemmaFirst).
 */
export function wordSenses(entry: DictionaryEntry | null, gloss?: string, more: readonly string[] = [], follows?: string): Sense[] {
  const glossed = gloss ? glossSet(gloss) : new Set<string>();
  const extra = more.filter((text) => !glossed.has(plain(text)));
  const senses = [...glossSenses(gloss), ...extra.map((text) => ({ text, partOfSpeech: '' }))];
  // What the gloss and the entry's other senses already say is not said twice.
  const said = gloss ? new Set([...glossed, ...extra.map(plain)]) : null;
  // HiLight's own definition is kept, and comes first: without 坐 "to sit", which the gloss says too, its next one, "to
  // take (a bus, a train)", was the only one of its own left and was shown for every sitting (25 Dec 2026).
  const fresh = (d: Definition) => d.ownSense || !said || !repeatsGloss(d.text, said);
  if (entry) {
    const own = entry.definitions.filter((d) => !d.formOf && fresh(d)).map(asSense);
    // The dictionary form's definitions: of an inflected form, or of the word another line names it a form of.
    const ofLemmas = entry.lemma !== entry.word ? (entry.lemmaDefinitions ?? []).filter((d) => !d.formOf && fresh(d)) : [];
    const lemmas = followedFirst(ofLemmas.filter((d) => !d.ofParticiplesVerb), follows).map(onlyMadeFrom(entry) ? asRootSense : asSense);
    if (lemmaFirst(entry, follows)) senses.push(...lemmas, ...own);
    else senses.push(...own, ...lemmas);
    senses.push(...ofLemmas.filter((d) => d.ofParticiplesVerb).map(asSense));
  }
  const seen = new Set<string>();
  return ownSensesFirst(lettersLast(senses)).filter((sense) => {
    const key = sense.text.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The senses with HiLight's own short definitions of a grammar word first, before the analyser's gloss and before the
 * meanings of its dictionary form: Italian "Il" is "the" (its own line), though its table makes it a form of lo, whose
 * meanings came first ("it, this or that thing"); German meiner showed ich's "I" (round 8, 14 Dec 2026).
 */
function ownSensesFirst(senses: readonly Sense[]): Sense[] {
  if (!senses.some((sense) => sense.ownSense)) return [...senses];
  return [...senses.filter((sense) => sense.ownSense), ...senses.filter((sense) => !sense.ownSense)];
}

/** How many meanings of each part of a compound are listed. */
const PART_SENSES = 3;

/** A part's own meanings, or for a word printed whole between hyphens all it means when it stands alone. */
function sensesOfPart(part: DictionaryEntry, levelWord: LevelWord | null): Sense[] {
  return levelWord ? wordSenses(part, undefined, [], levelWord(part.word)) : part.definitions.filter((d) => !d.formOf).map(asSense);
}

type LevelWord = (word: string) => string | undefined;

/**
 * The meanings of a compound the dictionary has no entry for, from its parts' entries (krigsakademiet: krig,
 * akademi): first the parts side by side, each with its first meaning, then each part's meanings. `levelWord` is given
 * where the parts are words printed whole (Ukrainian жовто-синього): each may be a form of another word, whose meaning
 * is then shown, as when it stands alone. Not for a part found inside a word: on 120 lines of news in Danish,
 * Norwegian and Swedish that changed five words, three for the worse (betjent "to serve"; 27 Dec 2026).
 */
export function partSenses(parts: readonly DictionaryEntry[], levelWord: LevelWord | null = null): Sense[] {
  if (parts.length === 0) return [];
  const each = parts.map((part) => ({ word: part.word, senses: sensesOfPart(part, levelWord) }));
  return [
    { text: each.map(({ word, senses }) => `${word} ${senses[0]?.text ?? ''}`.trim()).join(' + '), partOfSpeech: '' },
    ...each.flatMap(({ word, senses }) => senses.slice(0, PART_SENSES).map((sense) => ({ text: `${word}: ${sense.text}`, partOfSpeech: sense.partOfSpeech }))),
  ];
}

/**
 * The words a bracket that is part of a meaning is made of: where to (here, away, in), with whom or what (something,
 * a person), and the small words between ("of the"). A bracket of other words explains the meaning ("father
 * (parent)", "rooster (male chicken)") and is left out of a short line.
 */
const MEANING_WORDS = new Set([
  'here', 'there', 'away', 'back', 'up', 'down', 'in', 'out', 'off', 'on', 'over', 'to', 'at', 'of', 'from', 'into', 'onto', 'with',
  'for', 'by', 'as', 'about', 'around', 'along', 'through', 'upon', 'together', 'apart', 'again', 'much', 'more', 'not',
  'something', 'someone', 'somebody', 'somewhere', 'oneself', "one's", 'sth', 'sb', 'a', 'an', 'the', 'person', 'thing',
]);

/**
 * Whether a bracket is part of the meaning rather than an explanation of it: "(here)", "(a person)", "(of the)". Korean
 * 날아오다 is "to fly (here) (towards a destination)": without "(here)" it read "to fly", which is 날다 (Ane, 15 Dec 2026).
 */
export function isMeaningBracket(bracket: string): boolean {
  const words = bracket.replace(/^\(|\)$/gu, '').trim().split(/\s+/u);
  return words.length <= 3 && words.every((word) => MEANING_WORDS.has(word));
}

/**
 * A meaning split for Here's large type: the gloss itself, and the explanation in brackets after it, which Here
 * shows smaller ("time (the indefinite continued progress of existence…)": "time", "the indefinite…"). A short
 * bracket that is part of the meaning stays in the gloss ("to fly (here)").
 */
export function meaningParts(text: string): { gloss: string; explanation: string } {
  if (!text.endsWith(')')) return { gloss: text, explanation: '' };
  // The bracket the text ends with, from its own opening bracket.
  let depth = 0;
  let open = -1;
  for (let i = text.length - 1; i >= 0; i--) {
    if (text[i] === ')') depth++;
    else if (text[i] === '(' && --depth === 0) {
      open = i;
      break;
    }
  }
  if (open <= 0 || text[open - 1] !== ' ' || isMeaningBracket(text.slice(open))) return { gloss: text, explanation: '' };
  return { gloss: text.slice(0, open - 1).trimEnd(), explanation: text.slice(open + 1, -1) };
}

/**
 * The lines that say what form of another word this is ("plural of casa"). With `shown`, the meaning the panel shows:
 * when it is the word's own, only the lines of its dictionary entry, since another entry on the page is another word
 * written the same way (first-page check, 8 Dec 2026). French dans "in" is not the plural of dan, Russian мой "my"
 * not a form of мыть "to wash", and porte "door" not a form of porter "to carry", though the page has all of them.
 */
export function formLines(entry: DictionaryEntry | null, shown: Sense | null = null): Definition[] {
  if (!entry) return [];
  const lines = entry.definitions.filter((d) => d.formOf);
  const own = shown === null ? undefined : entry.definitions.find((d) => !d.formOf && d.text === shown.text);
  if (own?.group === undefined) return lines;
  return lines.filter((d) => d.group === own.group);
}

/** The dictionary form the word is a form of, when the entry names one other than the word. */
export function lemmaOf(entry: DictionaryEntry | null, word: string): string | null {
  if (!entry) return null;
  const lemma = entry.lemma ?? entry.definitions.find((d) => d.formOf && d.lemma)?.lemma ?? (entry.word !== word ? entry.word : null);
  return lemma && lemma !== word ? lemma : null;
}

/**
 * The header's word class, with the dictionary form after it: "verb · rozar"; '' when neither is known. With `shown`,
 * the meaning Here shows: its class, and the dictionary form only when the meaning is that form's ("era, age" is the
 * noun era, not a form of ser).
 */
export function wordClass(entry: DictionaryEntry | null, word: string, shown: Sense | null = null): string {
  const senses = wordSenses(entry);
  const kind = shown?.partOfSpeech || (senses.find((sense) => sense.partOfSpeech)?.partOfSpeech ?? '');
  return [kind.toLowerCase(), shownLemma(entry, word, shown)].filter(Boolean).join(' · ');
}

/**
 * The dictionary form of the word for the meaning shown, or null: none when the meaning is the word's own ("era,
 * age" is the noun era, not a form of ser), nor when the dictionary does not say what the word is a form of.
 */
export function shownLemma(entry: DictionaryEntry | null, word: string, shown: Sense | null = null): string | null {
  // A meaning of one of the dictionary forms the word is a form of: that one ("low": bajo, not bajar).
  const of = shown === null ? undefined : (shown.of ?? entry?.lemmaDefinitions?.find((d) => d.of && d.text === shown.text)?.of);
  if (of && !isOwnMeaning(entry, shown)) return of === word ? null : of;
  const found = lemmaOf(entry, word);
  // A meaning of the word itself, not a line saying what it is a form of ("plural of casa", where the dictionary does not flag it).
  const own = isOwnMeaning(entry, shown) && !(found && ` ${shown!.text.toLowerCase()} `.includes(` of ${found.toLowerCase()} `));
  return own ? null : found;
}

/**
 * Whether the meaning shown is one of the word's own entry ("shrub" for mata), not one of the word it is a form of
 * (matar's "to kill"). A line of the entry that names the form it belongs to (an own sense of "era": "was", of ser) is
 * that form's meaning.
 */
export function isOwnMeaning(entry: DictionaryEntry | null, shown: Sense | null): boolean {
  return shown !== null && entry !== null && entry.definitions.some((d) => !d.formOf && !d.of && d.text === shown.text);
}

/** The word in focus, as the page has it. */
interface WordOnPage {
  language: string;
  word: string;
  /** The spelling it was looked up by. */
  lookedUp: string;
  /** The word whose level it shows on the page (vocabulary.levelWord). */
  usual: string;
  /** Whether it shows a level there. */
  marked: boolean;
}

/**
 * The dictionary word whose meaning the panel shows, which the word in focus takes its level from (context-word.ts);
 * null where the entry does not say. It is another than the usual word only where the definitions tell the two apart, so
 * that a marked word does not turn Unknown because it is selected (Ane, 28 Dec 2026):
 *
 * - a definition that both words have says nothing: Ukrainian птаха is a form of птах "bird", and a noun of its own, "bird";
 * - nor does one that the dictionary gives under the line that names the usual word: Finnish puhuminen is "verbal noun of
 *   puhua", then "talking";
 * - nor does one of an entry with none of the usual word's: the panel had no other to show. Polish śpiewać "to sing"
 *   shows the level of zaśpiewać, which its page does not name.
 */
export function wordOfMeaning(entry: DictionaryEntry | null, { language, word, lookedUp, usual, marked }: WordOnPage, shown: Sense | null): string | null {
  if (entry && shown) {
    const ofUsual = definitionsOfKey(language, entry, usual);
    const tellsNothing = ofUsual.includes(shown.text) || isUnderFormOf(language, entry, shown.text, usual);
    if (tellsNothing || (marked && ofUsual.length === 0)) return usual;
  }
  return shownLemma(entry, lookedUp, shown) ?? (isOwnMeaning(entry, shown) ? word : null);
}

/** The entry of a lookup that found one. */
export const entryOf = (result: LookupResult | null): DictionaryEntry | null => (result?.ok ? result.entry : null);
