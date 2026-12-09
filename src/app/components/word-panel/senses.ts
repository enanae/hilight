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
import { partOfSpeechLabel } from '../../../dictionary/wiktionary';
import type { Definition, DictionaryEntry, LookupResult } from '../../../types';

export interface Sense {
  text: string;
  /** The word class, as the dictionary names it ("verb"), or ''. */
  partOfSpeech: string;
  /** A sense the dictionary labels (old, figurative, of a trade), other than a verb's: see plainFirstInClass. */
  qualified?: true;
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
    .map((text) => ({ text, partOfSpeech: '' }));
}

/**
 * A sense that only names a letter of the alphabet (Spanish a: "Name of the letter A."): in a book the word is almost
 * always the word written with it ("to"), so it is listed as a labelled sense is (see plainFirstInClass).
 */
const LETTER_NAME = /^(?:the )?name of the (?:[\p{L}-]+ ){0,3}letter\b|^the \p{L}+ letter of the\b/iu;

const asSense = (d: Definition): Sense => {
  const partOfSpeech = partOfSpeechLabel(d.partOfSpeech);
  const labelled = (d.qualified || LETTER_NAME.test(d.text)) && !/^verb$/iu.test(partOfSpeech);
  return { text: d.text, partOfSpeech, ...(labelled && { qualified: true as const }) };
};

/**
 * Labelled senses after plain ones (definition check, 9 Dec): Wiktionary often lists a word's old, figurative or trade
 * senses first. Verbs never count as labelled: their labels are mostly "transitive" or "intransitive", which say
 * nothing about how common a sense is.
 *
 * First, within a word class of one entry, its plain senses come first (French assiette: "plate", then "manner of
 * being seated"). The word's own senses and its dictionary form's are each ordered so, never mixed: Polish mama's own
 * "mum" stays before the "wetnurse" of the word it is also a form of.
 */
function plainFirstInClass(senses: readonly Sense[]): Sense[] {
  const classes = [...new Set(senses.map((sense) => sense.partOfSpeech))];
  const byClass = new Map(
    classes.map((c) => {
      const own = senses.filter((sense) => sense.partOfSpeech === c);
      return [c, [...own.filter((sense) => !sense.qualified), ...own.filter((sense) => sense.qualified)]];
    }),
  );
  const next = new Map(classes.map((c) => [c, 0]));
  return senses.map((sense) => {
    const at = next.get(sense.partOfSpeech)!;
    next.set(sense.partOfSpeech, at + 1);
    return byClass.get(sense.partOfSpeech)![at]!;
  });
}

/**
 * Then, over all the senses, a class whose every sense is labelled goes after the classes that have a plain one (dit:
 * dire's "to say" before the old noun "saying"; Spanish va: ir's "to go" before the colloquial "okay"). When every
 * class is labelled the order stays (Spanish padre labels both "father" and the adjective "cool").
 */
function labelledClassesLast(senses: readonly Sense[]): Sense[] {
  const classes = new Set(senses.map((sense) => sense.partOfSpeech));
  const allLabelled = new Set([...classes].filter((c) => senses.every((sense) => sense.partOfSpeech !== c || sense.qualified)));
  return [...senses.filter((sense) => !allLabelled.has(sense.partOfSpeech)), ...senses.filter((sense) => allLabelled.has(sense.partOfSpeech))];
}

/**
 * Every meaning the panel can show for the word, with none twice: the analyser's gloss, then the senses of its
 * entry that the gloss leaves out (`more`, each on its own), then the dictionary's.
 */
export function wordSenses(entry: DictionaryEntry | null, gloss?: string, more: readonly string[] = []): Sense[] {
  const glossed = gloss ? glossSet(gloss) : new Set<string>();
  const extra = more.filter((text) => !glossed.has(plain(text)));
  const senses = [...glossSenses(gloss), ...extra.map((text) => ({ text, partOfSpeech: '' }))];
  // What the gloss and the entry's other senses already say is not said twice.
  const said = gloss ? new Set([...glossed, ...extra.map(plain)]) : null;
  const fresh = (d: Definition) => !said || !repeatsGloss(d.text, said);
  if (entry) {
    const own = plainFirstInClass(entry.definitions.filter((d) => !d.formOf && fresh(d)).map(asSense));
    // The dictionary form's definitions: of an inflected form, or of the word another line names it a form of.
    const lemmas = entry.lemma !== entry.word ? plainFirstInClass((entry.lemmaDefinitions ?? []).filter((d) => !d.formOf && fresh(d)).map(asSense)) : [];
    // In the dictionary's order: when its first line is the form ("era": first a form of ser, then the noun era), the
    // form's meanings come first, as the word is most often that form.
    if (entry.definitions[0]?.formOf) senses.push(...lemmas, ...own);
    else senses.push(...own, ...lemmas);
  }
  const seen = new Set<string>();
  return labelledClassesLast(senses).filter((sense) => {
    const key = sense.text.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** How many meanings of each part of a compound are listed. */
const PART_SENSES = 3;

/**
 * The meanings of a compound the dictionary has no entry for, from its parts' entries (krigsakademiet: krig,
 * akademi): first the parts side by side, each with its first meaning, then each part's meanings.
 */
export function partSenses(parts: readonly DictionaryEntry[]): Sense[] {
  const first = (part: DictionaryEntry) => part.definitions.find((d) => !d.formOf)?.text ?? '';
  if (parts.length === 0) return [];
  return [
    { text: parts.map((part) => `${part.word} ${first(part)}`.trim()).join(' + '), partOfSpeech: '' },
    ...parts.flatMap((part) =>
      part.definitions
        .filter((d) => !d.formOf)
        .slice(0, PART_SENSES)
        .map((d) => ({ text: `${part.word}: ${d.text}`, partOfSpeech: partOfSpeechLabel(d.partOfSpeech) })),
    ),
  ];
}

/**
 * A meaning split for Here's large type: the gloss itself, and the explanation in brackets after it, which Here
 * shows smaller ("time (the indefinite continued progress of existence…)": "time", "the indefinite…").
 */
export function meaningParts(text: string): { gloss: string; explanation: string } {
  const open = text.indexOf(' (');
  if (open <= 0 || !text.endsWith(')')) return { gloss: text, explanation: '' };
  return { gloss: text.slice(0, open), explanation: text.slice(open + 2, -1) };
}

/** Which of the senses Here shows: the picked one when it is among them, else the first; -1 when there are none. */
export function hereIndex(senses: readonly Sense[], picked: string | null): number {
  if (senses.length === 0) return -1;
  const at = picked === null ? -1 : senses.findIndex((sense) => sense.text === picked);
  return at >= 0 ? at : 0;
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
  const found = lemmaOf(entry, word);
  // A meaning of the word itself, not a line saying what it is a form of ("plural of casa", where the dictionary does not flag it).
  const own = shown !== null && entry !== null && entry.definitions.some((d) => !d.formOf && d.text === shown.text) && !(found && ` ${shown.text.toLowerCase()} `.includes(` of ${found.toLowerCase()} `));
  return own ? null : found;
}

/** The entry of a lookup that found one. */
export const entryOf = (result: LookupResult | null): DictionaryEntry | null => (result?.ok ? result.entry : null);
