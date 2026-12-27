/**
 * Grammar patterns: a few words that work as one piece of grammar around a word of the reader's own choosing, such as
 * Japanese 〜なければならない ("must"), Korean -고 싶다 ("want to") and Chinese 要……了 ("about to"). Ane, 12 Dec 2026:
 * "Vas a estar" was a saved phrase of its own, beside "voy a comer" and "iba a decir", though all three are one
 * pattern. A pattern is found in any of its forms, its words show the pattern's definition, and it is saved and
 * practised as one phrase, whatever words it was met around. The word it is built around stays a word of its own.
 *
 * Each language's patterns are kept in src/phrases/patterns/patterns-<lang>.txt, one a line:
 *
 *     shown <TAB> definition <TAB> steps
 *
 * The steps, separated by spaces, are what the pattern's words must be, in order. Each step lists the shapes it takes,
 * separated by "|" (of any of the first three kinds below); a step written with "?" after it may be left out.
 *
 * - "-なければ": the end of a word that begins with something else. That word is the one the pattern is built around
 *   (行かなければ, 가야, "comer"), not one of the pattern's own words. In Korean a lone consonant stands for a
 *   syllable's last sound: "-ㄹ" is the end of 할 and 갈. Written "-도=다", the word's dictionary form must also end
 *   so: Korean 가도 "even if (one) goes" (가다) but not 밤도 "the night too" (밤), which ends in 도 as well.
 * - "ge-": the start of a word that goes on with something else, which, as with an end, is the word the pattern is
 *   built around: a German participle (gekauft, or angekommen as "ange-"). Written "ge-=en", one of the word's dictionary forms must also end so: gekauft (kaufen), not Geld.
 * - "も": a word printed so (in lower case).
 * - "=なる": a word whose dictionary form is this, in any of its forms (ならない, なりません).
 * - "!個": a word that is not this one. A step of such shapes is a word of any kind but those, which the pattern is
 *   built around like a gap's: in 一……就…… the word after 一 is a verb (一看就懂), never a measure word (一隻狗就跑了
 *   is "a dog then ran"). Written after a step's other shapes, it leaves that word out of them ("-ir|!plaisir"), and
 *   "!-ly" leaves out every word with that end. With a capital it leaves out a name only: "may|!May" is the verb in
 *   "May I?", and not in "Mrs May will announce".
 * - "…" or "…4": one word, or one to four, of any kind: the words the pattern is built around (要下雨了). They do not
 *   run across a comma unless written "…,4". "…4?" may also be no word at all.
 * - "$": the clause ends here: the next word, if any, comes after a comma or a stop. It takes no word. Chinese
 *   要……了 "about to" ends its clause (要下雨了。), while 要杀了她 "wants to kill her" and 要来了这个 do not.
 * - "^": a sentence starts here: the next word is the first of the text or comes after a stop, not after a comma. It
 *   takes no word. Danish "der er" ("there is") opens a sentence (Der er en kat), while after a comma "der" is
 *   most often "who": en mand, der var far.
 * - "&2": the same one-character word as the word two before (or "&1", the word right before). Chinese says a verb
 *   twice to do it briefly, any verb: 搓了搓 "rubbed a little" is "… =了 &2", 尝尝 "have a taste" is "… &1".
 * - ">に" or ">!を|!へ": the next word, in the same sentence with nothing but spaces before it, is one of these (or, with
 *   "!", none of them; no next word is then none of them too). It takes no word. Japanese その通り ("that's right") is
 *   not followed by を: その通りを歩いた is "walked along that street". "<" asks the same of the word before: まである
 *   ("it could even be") is not after a time, "<!-時": 三時まであります is "there is class until three". "$" among the
 *   words stands for no next word before a mark: "the rich" is people in "taxed the rich." and "the rich are", ">$|are",
 *   and not in "the rich food".
 * - ">…,": a comma ends the clause that goes on from here. It takes no word. "Should you have questions, call me" is
 *   "if you should", while "Should you call?" asks.
 *
 * A line "@NAME <TAB> step" names a step for the lines after it to use as "@NAME", or "@NAME?" where it may be left
 * out: Spanish has one for an infinitive, with the pronouns it may take ("@INF"). A named step for a word of an open
 * class (SLOTS: a verb, an infinitive, a participle), or for the small words that may stand between a pattern's words
 * (Norwegian @ADV: ikke, aldri, hun; French @CLITIC: me, le, y), is a place the pattern is built around, as a gap is: its word is
 * never one of the pattern's own words, even one written out in it because no end finds it (Swedish "tro" in @V).
 * Tapped, "tro" in "kunde inte tro" is "believe", not "modal verb + verb" (18 Dec 2026, a hand check of modern Swedish
 * pages), and the pattern is drawn, practised and named by its own words alone (kunde), as with "kunde inte komma".
 *
 * Between two neighbouring steps' words there may be nothing but spaces, and a pattern never runs across the end of a
 * sentence (sentence-stops.ts). A pattern has at least one end, start, gap or "!" step (a word it is built around)
 * among its steps, or a name that shows the place of the reader's word ("……成 (into)", "〜に及ばない", "participle +
 * sein"). A line with neither is a set phrase (GrammarPattern.setPhrase): Korean ones such as 어이가 없다, written as
 * words and dictionary forms because Korean words take endings the fixed expressions of expressions.ts cannot read.
 */
import { withoutBarePlaces } from './pattern-filling';
import { foldSpelling } from './japanese-spellings';
import { wordLists } from '../text/word-lists';
import { watchedWordLists } from '../text/watched-word-lists';
import { holdsStop } from '../text/sentence-stops';
import type { PhraseDefinition } from './db';

/** One step of a pattern; see above. */
export type PatternStep =
  | { kind: 'words'; shapes: readonly Shape[]; optional: boolean; slot?: boolean }
  | { kind: 'gap'; least: number; most: number; acrossCommas: boolean }
  | { kind: 'clause-end' }
  | { kind: 'comma-later' }
  | { kind: 'sentence-start' }
  | { kind: 'repeat'; back: number }
  /** ">に", ">!を", "<!-時": the word after (or before) is, or is not, one of these; it takes no word. */
  | { kind: 'look'; side: 'before' | 'after'; shapes: readonly Shape[] };

/** One shape a step's word may take; see above. A step may mix them: "-ar|-er|-ir|ir" (an infinitive, ir among them). */
export interface Shape {
  kind: 'end' | 'begin' | 'word' | 'form' | 'not' | 'not-name';
  text: string;
  /** For an end or a start: how one of the word's dictionary forms must end ("-도=다": 다, a Korean verb's or adjective's). */
  formEnd?: string;
  /** `text` in the spelling words are compared in (japanese-spellings.ts), where it differs: 比べ物 as くらべもの. */
  folded?: string;
}

export interface GrammarPattern {
  /** As the reader sees it, and the id it is saved under: "〜なければならない", "-고 싶다", "要……了". */
  shown: string;
  definition: string;
  steps: readonly PatternStep[];
  /**
   * Set for a set phrase: a line of words only, with no end and no gap (Korean 어이가 없다 "dumbfounded", which the
   * dictionaries write 어이없다). It is read on the page as a pattern is, but it is a phrase of words: opened and saved
   * as one, not as a pattern.
   */
  setPhrase?: true;
}

/** A word of the text, as the matcher reads it. */
export interface PatternWord {
  /** As printed. */
  printed: string;
  /** Its dictionary forms: the analyser's, or those the language's tables give for the printed word. */
  forms: readonly string[];
  /** The text between the word before and this one ("" for the first). */
  before: string;
}

/** Where a pattern was found: its first and last word, and which words are its own. */
export interface PatternAt {
  pattern: GrammarPattern;
  first: number;
  last: number;
  /** The words that are the pattern's own: not the words it is built around. */
  own: readonly number[];
  /** The words from first to last as printed, with what stands between them. */
  printed: string;
}

/** Japanese particles that may stand between two words of a pattern (see matchSteps). */
const BETWEEN = new Set(['は', 'も']);
/** The case particle は or も may take the place of (を not: ところも is "that side too", not ところを). */
const CASE = new Set(['が']);
const COMMA = /[,，、،]/u;
const GAP = /^…(,)?(\d+)?(\?)?$/u;

/**
 * Named steps for a word that is not the pattern's own (see the top of this file): a word of an open class, the verb,
 * infinitive or participle a pattern is built around; or a word that may stand between its words, as a gap's does
 * (Norwegian @ADV, "hadde ikke vært"; French and Portuguese @CLITIC, "pour me voir": Practice blanked "hadde ikke" for
 * "had done" and "pour me" for "in order to", break test, 18 Dec 2026).
 */
const SLOTS = new Set(['@INF', '@V', '@VERB', '@PART', '@PARTS', '@SUP', '@GER', '@ING', '@NUT', '@TTU', '@IMPF', '@DIK', '@MEK', '@ADV', '@CLITIC']);

/** The patterns of a file (see the top of this file); a line that cannot be read is left out. */
export function parsePatterns(text: string): GrammarPattern[] {
  const patterns: GrammarPattern[] = [];
  const named = new Map<string, string>();
  for (const line of text.split('\n')) {
    if (line.startsWith('#')) continue;
    const fields = line.split('\t').map((field) => field.trim());
    if (fields[0]?.startsWith('@') && fields[1]) {
      named.set(fields[0], fields[1]);
      continue;
    }
    const [shown, definition, steps] = fields;
    if (!shown || !definition || !steps) continue;
    const parsed = steps.split(/\s+/u).map((step) => slotOf(step, parseStep(namedStep(named, step))));
    const placed = parsed.some((step) => step.kind === 'gap' || step.kind === 'repeat' || (step.kind === 'words' && (step.shapes[0]?.kind === 'not' || step.shapes.some((shape) => shape.kind === 'end' || shape.kind === 'begin'))));
    if (placed || NAMED_PLACE.test(shown)) patterns.push({ shown, definition, steps: parsed });
    else if (parsed.filter((step) => step.kind === 'words').length >= 2) patterns.push({ shown, definition, steps: parsed, setPhrase: true });
  }
  return patterns;
}

/** Each language's patterns. Korean has its set phrases written apart (어이가 없다, 화가 나다), from tools/build-korean-set-phrases.mjs. */
const files = wordLists(import.meta.glob('./patterns/*.txt', { query: '?raw', import: 'default' }), parsePatterns, { ko: ['patterns-ko', 'patterns-ko-phrases'] });

/** The language's patterns; none when it has no file, or it cannot be read. Never rejects. */
export const loadPatterns = async (language: string): Promise<readonly GrammarPattern[]> => (await files.load(language)) ?? [];

/** The language's patterns as far as they have arrived (starting their load), or null; a screen draws again once they do. */
export const knownPatterns: (language: string) => readonly GrammarPattern[] | null = watchedWordLists(files).watch;

/** The step written `written` in a pattern's line, marked as a slot where it names one (SLOTS), also where it may be left out. */
function slotOf(written: string, step: PatternStep): PatternStep {
  return step.kind === 'words' && SLOTS.has(written.replace(/\?$/u, '')) ? { ...step, slot: true } : step;
}

/**
 * A name that shows a place for the reader's word, so the line is a pattern even where its steps list the words that
 * go there: "……", "〜" or "-" at either end, or "+ verb" ("……成 (into)", "〜に及ばない", "-er als", "participle + sein").
 */
const NAMED_PLACE = /…|[〜～]|^-\S|\S-$|(^|\s)\+\s/u;

/** A step as written, or the step named so ("@INF"), also where it may be left out ("@NEG?"). */
function namedStep(named: ReadonlyMap<string, string>, step: string): string {
  const whole = named.get(step);
  if (whole !== undefined) return whole;
  const optional = step.endsWith('?') ? named.get(step.slice(0, -1)) : undefined;
  return optional === undefined || optional.endsWith('?') ? step : `${optional}?`;
}

function parseStep(written: string): PatternStep {
  if (written === '$') return { kind: 'clause-end' };
  if (written === '>…,') return { kind: 'comma-later' };
  if (written === '^') return { kind: 'sentence-start' };
  const repeat = /^&([1-9])$/u.exec(written);
  if (repeat) return { kind: 'repeat', back: Number(repeat[1]) };
  if (written.length > 1 && (written.startsWith('<') || written.startsWith('>'))) return { kind: 'look', side: written.startsWith('<') ? 'before' : 'after', shapes: written.slice(1).split('|').map(parseShape) };
  const gap = GAP.exec(written);
  if (gap) return { kind: 'gap', least: gap[3] ? 0 : 1, most: Number(gap[2] ?? 1), acrossCommas: gap[1] !== undefined };
  const optional = written.endsWith('?');
  const shapes = (optional ? written.slice(0, -1) : written).split('|').map(parseShape);
  return { kind: 'words', shapes, optional };
}

function parseShape(written: string): Shape {
  const shape = shapeWritten(written);
  const folded = foldSpelling(shape.text);
  return folded === shape.text ? shape : { ...shape, folded };
}

function shapeWritten(written: string): Shape {
  if (written.length > 1 && written.startsWith('-')) {
    const [text = '', formEnd] = written.slice(1).split('=');
    return formEnd ? { kind: 'end', text, formEnd } : { kind: 'end', text };
  }
  const begin = /^([^-=!][^-=]*)-(?:=(.+))?$/u.exec(written);
  if (begin) return begin[2] ? { kind: 'begin', text: begin[1]!, formEnd: begin[2] } : { kind: 'begin', text: begin[1]! };
  if (written.length > 1 && written.startsWith('=')) return { kind: 'form', text: written.slice(1) };
  if (/^!\p{Lu}\p{Ll}/u.test(written)) return { kind: 'not-name', text: written.slice(1) };
  if (written.length > 1 && written.startsWith('!')) return { kind: 'not', text: written.slice(1) };
  return { kind: 'word', text: written };
}

/**
 * The words a saved pattern is kept under (a phrase's words, store.ts): its steps as written, each by its first shape,
 * "-" or "〜" before an end and "…" for any words; a step it may leave out is left out. At least one of them is never
 * a word of a page, so the saved pattern is never found there as an ordinary phrase would be (chunks.ts), and never
 * shares its id with a saved phrase or expression: 要 and 了 side by side are no 要……了. A pattern whose steps give
 * only words (sein + participle, "bin gegangen"; أقل … من, "أقل من", which is also the expression "less than") is
 * kept with a "…" after them, the place of the words it is built around (Ane, 17 Dec 2026: a grammar pattern is known
 * as a pattern; saved as its example words, the page marked only those words).
 */
export function patternWords(pattern: GrammarPattern): string[] {
  const words = stepWords(pattern);
  return pattern.setPhrase || words.some(isPatternWord) ? words : [...words, '…'];
}

/**
 * The words a pattern of only words was kept under before it was kept with its "…" (patternWords), or null: a row
 * saved under them, named as the pattern, is that pattern, and fold-patterns.ts moves it.
 */
export function patternWordsBefore(pattern: GrammarPattern): string[] | null {
  const words = stepWords(pattern);
  return pattern.setPhrase || words.some(isPatternWord) ? null : words;
}

/** Each step's word as patternWords keeps it. */
function stepWords(pattern: GrammarPattern): string[] {
  const mark = /^[〜～]/u.test(pattern.shown) ? '〜' : '-';
  return pattern.steps.flatMap((step) => {
    if (step.kind === 'clause-end' || step.kind === 'comma-later' || step.kind === 'sentence-start' || step.kind === 'look') return [];
    // A ditto mark: the word said again.
    if (step.kind === 'repeat') return ['〃'];
    if (step.kind === 'gap') return step.least === 0 ? [] : ['…'];
    const first = step.shapes[0]!;
    if (step.optional) return [];
    if (first.kind === 'not') return ['…'];
    if (first.kind === 'begin') return [`${first.text}-`];
    return [first.kind === 'end' ? mark + first.text : first.text];
  });
}

/** A grammar pattern's definition, kept as a dictionary's entry for a phrase is; the phrase is named as the pattern is written. */
export function patternDefinition(pattern: GrammarPattern): PhraseDefinition {
  return { text: withoutBarePlaces(pattern.definition), from: 'dictionary' };
}

/** A piece of a pattern's name as Vocabulary shows it: its own words, or the place for the reader's word. */
export type NamePart = { text: string } | { slot: string };

/**
 * The plain word a place in a pattern's name is shown with (pattern leftovers round, 17 Dec 2026: 17 readers ranked
 * "volver a [do]", which reads like its definition "(do) again", over the dictionary's "volver a + infinitive"). Grammar
 * terms a beginner does not know become what goes there; other places ("……", "〜", "-") keep the "…" the panel's card
 * fills with the sentence's own words.
 */
const SLOT_WORDS: Readonly<Record<string, string>> = {
  infinitive: 'do',
  verb: 'do',
  gerund: 'doing',
  '-ant': 'doing',
  participle: 'done',
  someone: 'someone',
  object: 'something',
  time: 'time',
};

/**
 * A pattern's name ("volver a + infinitive", "〜なければならない", "趁……的時候", "-고 싶다") as its own words and the
 * places for the reader's word: "+ infinitive" is the place "do", a leading 〜 or - and every … are the place "…".
 * A "+ word" not known here stays as written.
 */
export function patternNameParts(shown: string): NamePart[] {
  const parts: NamePart[] = [];
  const text = (t: string) => {
    const trimmed = t.trim();
    if (trimmed) parts.push({ text: trimmed });
  };
  let rest = shown;
  const lead = /^[〜～-](?=\S)/u.exec(rest);
  if (lead) {
    parts.push({ slot: '…' });
    rest = rest.slice(lead[0].length);
  }
  const place = /\s*\+\s*(-?[\p{L}]+)|…+/gu;
  let at = 0;
  for (const match of rest.matchAll(place)) {
    const word = match[1];
    const slot = word === undefined ? '…' : SLOT_WORDS[word.toLowerCase()];
    if (slot === undefined) continue;
    text(rest.slice(at, match.index));
    parts.push({ slot });
    at = match.index + match[0].length;
  }
  text(rest.slice(at));
  return parts;
}

/** The text a pattern is filed under in A to Z: its own words, from its first fixed word (readers, 17 Dec). */
export function patternSortText(shown: string): string {
  return patternNameParts(shown)
    .flatMap((part) => ('text' in part ? [part.text] : []))
    .join(' ');
}

/**
 * Whether a phrase's saved words are a pattern's (see patternWords): a place ("…"), an end ("-ar", "〜なければ") or a
 * start ("ge-", German haben + participle). Words of a page never start or end with a hyphen: the tokenizer leaves it out.
 */
export function isPatternWord(word: string): boolean {
  return word === '…' || /^[-〜]/u.test(word) || /\p{L}-$/u.test(word);
}

/** The pattern that holds the word at `index` among `words` as one of its own words, or null: of several, the one with the most own words, then the first. */
export function patternAt(words: readonly PatternWord[], index: number, patterns: readonly GrammarPattern[]): PatternAt | null {
  let best: PatternAt | null = null;
  for (let start = 0; start <= index; start++) {
    for (const pattern of patterns) {
      const own = matchFrom(pattern.steps, words, start);
      if (!own || !own.taken.includes(index)) continue;
      if (best && own.taken.length <= best.own.length) continue;
      const last = own.end;
      best = { pattern, first: start, last, own: own.taken, printed: printedRun(words, start, last) };
    }
  }
  return best;
}

/**
 * The pattern whose end the word at `index` carries, with that end ("なければ"), or null: 変えなければ in
 * 変えなければならない. The word stays its own word when tapped (Ane, 12 Dec 2026); the panel's row of endings names the
 * pattern instead of reading the end as its pieces, 〜ない + 〜ば, "if not" (17 Dec 2026). Of several, the one with the
 * most own words, then the first.
 */
export function patternEndAt(words: readonly PatternWord[], index: number, patterns: readonly GrammarPattern[]): { at: PatternAt; end: string } | null {
  let best: { at: PatternAt; end: string } | null = null;
  for (let start = 0; start <= index; start++) {
    for (const pattern of patterns) {
      const own = matchFrom(pattern.steps, words, start);
      const end = own?.ends.find((taken) => taken.index === index);
      if (!own || !end) continue;
      if (best && own.taken.length <= best.at.own.length) continue;
      best = { at: { pattern, first: start, last: own.end, own: own.taken, printed: printedRun(words, start, own.end) }, end: end.text };
    }
  }
  return best;
}

/**
 * The dictionary forms a word of the text is read with for patterns: the one its key follows, and every other the word
 * as printed may be ("fue": ser and ir). One reading for the word panel, the page, the book's count and Practice, so
 * that a pattern the panel shows and the reader saves is also found by the page (25 Dec 2026: "ir + gerund", marked at
 * "fue volando", was saved and left without its highlight, since the page read "fue" as ser alone).
 */
export function formsForPatterns(key: string, printed: string, language: string, formOf: (word: string) => string, candidates: (printed: string) => readonly string[]): string[] {
  return [...new Set([...(key ? [key, formOf(key)] : []), ...candidates(printed.toLocaleLowerCase(language))])];
}

/** Every place in `words` where a pattern is found, none overlapping, the longest first where two would. */
export function patternsIn(words: readonly PatternWord[], patterns: readonly GrammarPattern[]): PatternAt[] {
  const kept: PatternAt[] = [];
  for (const at of everyPatternIn(words, patterns)) if (!kept.some((other) => at.first <= other.last && other.first <= at.last)) kept.push(at);
  return kept.sort((a, b) => a.first - b.first);
}

/** Every place in `words` where a pattern is found, also where they overlap: those with the most own words first, then the earliest. */
export function everyPatternIn(words: readonly PatternWord[], patterns: readonly GrammarPattern[]): PatternAt[] {
  const found: PatternAt[] = [];
  for (let start = 0; start < words.length; start++) {
    for (const pattern of patterns) {
      const own = matchFrom(pattern.steps, words, start);
      if (own) found.push({ pattern, first: start, last: own.end, own: own.taken, printed: printedRun(words, start, own.end) });
    }
  }
  return found.sort((a, b) => b.own.length - a.own.length || a.first - b.first);
}

function printedRun(words: readonly PatternWord[], first: number, last: number): string {
  return words.slice(first, last + 1).map((word, i) => (i === 0 ? '' : word.before) + word.printed).join('');
}

/** The pattern's own words and its last word, when its steps are found from the word at `at`. */
function matchFrom(steps: readonly PatternStep[], words: readonly PatternWord[], at: number): Matched | null {
  return matchSteps(steps, 0, words, at, [], at - 1, []);
}

/** A pattern's own words, its last word, and the words it takes by their end ("-なければ"), with that end. */
interface Matched {
  taken: number[];
  end: number;
  ends: { index: number; text: string }[];
}

function matchSteps(steps: readonly PatternStep[], i: number, words: readonly PatternWord[], at: number, taken: number[], end: number, ends: Matched['ends']): Matched | null {
  if (i === steps.length) return taken.length > 0 ? { taken, end, ends } : null;
  const step = steps[i]!;
  // Neighbouring steps' words have only spaces (or the marks around a name, see acrossQuote) between them; nothing runs across the end of a sentence.
  // After words that may run across a comma, so may the next step's word ("虽然很累，但是很高兴").
  const afterCommas = i > 0 && steps[i - 1]!.kind === 'gap' && (steps[i - 1] as { acrossCommas: boolean }).acrossCommas;
  // The first word found is not joined to anything before it, also after an optional first step left out: "Acababa de
  // llegar" after a full stop is acabar de + infinitive without @HABER (it was counted 0 times, 17 Dec 2026).
  const first = i === 0 || steps[i - 1]!.kind === 'sentence-start' || (taken.length === 0 && end === at - 1 && steps.slice(0, i).every((step) => step.kind === 'look' || step.kind === 'sentence-start'));
  const joined = (where: number) => first || !/\S/u.test(acrossQuote(words[where]!)) || (afterCommas && gapMayFollow(words[where]!.before, true)) || leadsOff(steps, i, taken, end, at);
  if (step.kind === 'clause-end') return at === words.length || /\S/u.test(words[at]!.before) ? matchSteps(steps, i + 1, words, at, taken, end, ends) : null;
  if (step.kind === 'comma-later') return endsWithComma(words, at) ? matchSteps(steps, i + 1, words, at, taken, end, ends) : null;
  if (step.kind === 'sentence-start') return at === 0 || (at < words.length && holdsStop(words[at]!.before)) ? matchSteps(steps, i + 1, words, at, taken, end, ends) : null;
  if (step.kind === 'repeat') {
    const said = words[at - step.back]?.printed;
    const again = at < words.length && at >= step.back && joined(at) && words[at]!.printed === said && [...said].length === 1;
    return again ? matchSteps(steps, i + 1, words, at + 1, [...taken, at], at, ends) : null;
  }
  if (step.kind === 'look') return looksRight(step, words, at) ? matchSteps(steps, i + 1, words, at, taken, end, ends) : null;
  if (step.kind === 'gap') {
    for (let length = step.least; length <= step.most && at + length <= words.length; length++) {
      const run = words.slice(at, at + length);
      const crossed = run.some((word, k) => (k > 0 || i > 0) && !gapMayFollow(intoName(word, word.before), step.acrossCommas));
      if (crossed) break;
      const found = matchSteps(steps, i + 1, words, at + length, taken, at + length - 1, ends);
      if (found) return found;
    }
    return null;
  }
  // A "not" glued onto its verb ends a pattern only after a gap, where the verb is the gap's: しか分かりません, but not
  // しかいない for 〜しかない "have no choice but to", where ない follows しか itself.
  const afterGap = i > 0 && steps[i - 1]!.kind === 'gap';
  const shape = at < words.length && joined(at) ? shapeOf(step, words[at]!, afterGap) : null;
  if (shape) {
    const own = step.slot || shape.kind === 'end' || shape.kind === 'begin' || shape.kind === 'not' ? taken : [...taken, at];
    const found = matchSteps(steps, i + 1, words, at + 1, own, at, shape.kind === 'end' ? [...ends, { index: at, text: shape.text }] : ends);
    if (found) return found;
  }
  // A は or も between two words of a pattern adds a contrast or "even", not another frame: ことはできない,
  // ようとはしなかった, たことはあった (17 Dec 2026: patterns that knew only ことができる missed these).
  // So does one in place of が or を: ことはできない for ことができる.
  if (i > 0 && steps[i - 1]!.kind === 'words' && end === at - 1 && at + 1 < words.length && BETWEEN.has(words[at]!.printed) && !/\S/u.test(words[at]!.before)) {
    const found =
      (mayStandBetween(words, at) ? matchSteps(steps, i, words, at + 1, taken, at - 1, ends) : null) ??
      (step.shapes.some((shape) => shape.kind === 'word' && CASE.has(shape.text)) ? matchSteps(steps, i + 1, words, at + 1, [...taken, at], at, ends) : null);
    if (found) return found;
  }
  return step.optional ? matchSteps(steps, i + 1, words, at, taken, end, ends) : null;
}

/**
 * Whether the は or も at `at` may stand between two words of a pattern, added to it. Not before ない and its forms, where it makes
 * a phrase of its own (なんでもない "nothing at all", 碌でもない "worthless"), and not も after と or で (とも, でも
 * "even"; 何とも言わない "says nothing").
 */
function mayStandBetween(words: readonly PatternWord[], at: number): boolean {
  const word = words[at]!;
  if (/^(ない|なく|なかっ|なし|ありませ)/u.test(words[at + 1]!.printed)) return false;
  return !(word.printed === 'も' && ['と', 'で'].includes(words[at - 1]!.printed));
}

/** Whether step `i` takes the first word found, after optional first steps left out (asked only where text stands before it). */
function leadsOff(steps: readonly PatternStep[], i: number, taken: readonly number[], end: number, at: number): boolean {
  if (taken.length > 0 || end !== at - 1) return false;
  for (let k = 0; k < i; k++) {
    const before = steps[k]!;
    if (before.kind === 'sentence-start' || before.kind === 'look') continue;
    if (before.kind !== 'words' || !before.optional) return false;
  }
  return true;
}

/** Whether the first mark after the words from `at` on is a comma. */
function endsWithComma(words: readonly PatternWord[], at: number): boolean {
  const marked = words.slice(at).find((word) => /\S/u.test(word.before));
  return marked !== undefined && marked.before.trimStart().startsWith(',');
}

/**
 * Whether the word next to `at` (the word at `at` for ">", the one before it for "<") is as a look step asks: one of its
 * shapes, or, with "!", none of them. Only a word of the same sentence with nothing but spaces between counts as next.
 */
function looksRight(step: Extract<PatternStep, { kind: 'look' }>, words: readonly PatternWord[], at: number): boolean {
  // Between the words at - 1 and at stands words[at].before, whichever side is asked about.
  const index = step.side === 'after' ? at : at - 1;
  const between = words[at] ? acrossQuote(words[at]!) : '';
  const word = index >= 0 && index < words.length && !/\S/u.test(between) ? words[index]! : null;
  const printed = word ? lowered(word.printed) : '';
  const negative = step.shapes.every((shape) => shape.kind === 'not');
  if (negative) return !word || step.shapes.every((shape) => fits(shape, printed, word.forms));
  if (!word) return step.shapes.some((shape) => shape.text === '$');
  return  step.shapes.some((shape) => shape.kind !== 'not' && fits(shape, printed, word.forms));
}

/**
 * The text before a word, less a closing CJK quote or bracket, which ends a quoted name, not a clause: 「狂人」的表現
 * still reads as one phrase. Not before the Japanese quoting と or って (「止めよう」といった quotes, not names), but before
 * という, which names what the quote holds (「厳しい審査」というのは).
 */
function acrossQuote(word: PatternWord): string {
  return /^(と|って)(?!いう|言う)/u.test(word.printed) ? word.before : intoName(word, word.before.replace(/[」』》〉）”’]/gu, ''));
}

/** Around a title or a quoted name in Chinese characters: 《人民日报》, “平衡膳食”. */
const NAME_MARKS = /[《〈「『“‘》〉」』”’]/gu;

/**
 * The text before a word, less the marks around a name that is part of the sentence: 根据《人民日报》的说法, 把“问题”说清楚.
 * A mark after a comma or colon opens what someone says (他说，“…”), and stays. Only before a Chinese character: no
 * other language writes its names so (24 Dec 2026: no pattern before a title was found).
 */
function intoName(word: PatternWord, before: string): string {
  if (!/^\p{Script=Han}/u.test(word.printed)) return before;
  const bare = before.replace(NAME_MARKS, '');
  return /\S/u.test(bare) ? before : bare;
}

/** Whether a gap's word may follow the text before it: spaces, or a comma where the gap may cross one; never a stop. */
function gapMayFollow(before: string, acrossCommas: boolean): boolean {
  if (holdsStop(before)) return false;
  return acrossCommas || !COMMA.test(before);
}

/**
 * Whether the word starts with a capital letter and does not start its sentence: a name (or an older spelling's noun,
 * Hamsun's "Barnet"), never the verb or participle a step's end or start stands for: "har Arbeiderpartiet" is no "ha +
 * participle" (break test, 18 Dec 2026).
 */
function capitalInside(word: PatternWord): boolean {
  return /^\p{Lu}/u.test(word.printed) && word.before !== '' && !holdsStop(word.before);
}

/** What someone says starts after this mark, and so may a sentence: he said, "May I?" */
const OPENS_SPEECH = /["“„«‘]\s*$/u;

/** The first of a step's shapes that the word takes; null for none. */
function shapeOf(step: Extract<PatternStep, { kind: 'words' }>, given: PatternWord, gluedNegatives = false): Shape | null {
  const word = foldedWord(given);
  const printed = lowered(word.printed);
  const whole = lowered(word.whole);
  if (step.shapes[0]?.kind === 'not') return step.shapes.some((shape) => fits({ ...shape, kind: 'form' }, printed, word.forms, whole)) ? null : step.shapes[0];
  // A word named with "!" after the other shapes is never one of them: "-ir|!plaisir" is an infinitive, but not plaisir.
  if (step.shapes.some((shape) => shape.kind === 'not' && !fits(shape, printed, word.forms, whole))) return null;
  const named = capitalInside(given);
  if (named && !OPENS_SPEECH.test(given.before) && step.shapes.some((shape) => shape.kind === 'not-name' && shape.text === given.printed)) return null;
  const takes = (shape: Shape) => shape.kind !== 'not' && shape.kind !== 'not-name' && !(named && (shape.kind === 'end' || shape.kind === 'begin')) && fits(shape, printed, word.forms, whole);
  return candidatesFor(step, printed).find(takes) ?? (gluedNegatives && !named ? gluedNegativeEnd(step, printed) : null);
}

/**
 * A printed word as the lists write theirs: composed (NFC: Hindi पड़ा printed with ड़ as one letter, U+095C, is ड and
 * a nukta) and in lower case, a capital dotted İ as i ("İster" opening a Turkish sentence, which lower-cases without
 * Turkish rules to i and a combining dot). Kept, as each word is read against every step of every pattern.
 */
function lowered(printed: string): string {
  let found = loweredWords.get(printed);
  if (found === undefined) {
    if (loweredWords.size >= MOST_DECOMPOSED) loweredWords.clear();
    found = printed.normalize('NFC').toLowerCase().replace(/i\u0307/gu, 'i');
    loweredWords.set(printed, found);
  }
  return found;
}
const loweredWords = new Map<string, string>();

/** A step's shapes by the last letter an end must have, and its shapes of other kinds, worked out once a step. */
interface ShapeIndex {
  byLast: Map<string, Shape[]>;
  others: Shape[];
}
const shapeIndexes = new WeakMap<object, ShapeIndex>();

/**
 * The step's shapes a word may take, in their order: of its ends only those whose last letter is the word's (a Korean
 * step of seventy ends tries one or two of them; patterns-ko.txt "@A"), and all of its other shapes.
 */
function candidatesFor(step: Extract<PatternStep, { kind: 'words' }>, printed: string): Shape[] {
  let index = shapeIndexes.get(step);
  if (!index) {
    index = { byLast: new Map(), others: [] };
    for (const shape of step.shapes) {
      if (shape.kind !== 'end') {
        index.others.push(shape);
        continue;
      }
      const last = decomposedOf(shape.folded ?? shape.text, true).slice(-1);
      index.byLast.set(last, [...(index.byLast.get(last) ?? []), shape]);
    }
    shapeIndexes.set(step, index);
  }
  if (index.byLast.size === 0) return index.others;
  const ends = index.byLast.get(decomposedOf(printed).slice(-1)) ?? [];
  if (index.others.length === 0) return ends;
  return step.shapes.filter((shape) => shape.kind !== 'end' || ends.includes(shape));
}

/** `whole`: the word as printed with katakana as hiragana too (ダメ as だめ), for whole words; ends and starts are compared without it (トマス does not end in -す). */
function fits(written: Shape, printed: string, forms: readonly string[], whole = printed): boolean {
  const shape = written.folded === undefined ? written : { ...written, text: written.folded };
  switch (shape.kind) {
    case 'word':
      return shape.text === printed || shape.text === whole;
    case 'form':
      return shape.text === printed || shape.text === whole || forms.includes(shape.text);
    case 'end':
      return endsWith(printed, shape.text) && (shape.formEnd === undefined || forms.some((form) => form.endsWith(shape.formEnd!)));
    case 'begin':
      return printed.length > shape.text.length && printed.startsWith(shape.text) && (shape.formEnd === undefined || forms.some((form) => form.endsWith(shape.formEnd!)));
    case 'not':
      // "!-ly" after a step's other shapes: no word with that end (English "can reasonably" is no "can" + verb).
      if (shape.text.length > 1 && shape.text.startsWith('-')) return !endsWith(printed, shape.text.slice(1));
      // "!+et": no word that is only ever one of its dictionary forms with that ending ("resultatet": resultat + et).
      if (shape.text.length > 1 && shape.text.startsWith('+')) return !onlyFormPlus(printed, forms, shape.text.slice(1));
      return !fits({ ...shape, kind: 'form' }, printed, forms, whole);
    case 'not-name':
      return false;
  }
}

/** Whether the word has dictionary forms besides itself, and every one is the word without `ending`. */
function onlyFormPlus(printed: string, forms: readonly string[], ending: string): boolean {
  const word = printed.toLowerCase();
  const others = forms.map((form) => form.toLowerCase()).filter((form) => form !== word);
  return others.length > 0 && others.every((form) => form + ending === word);
}

/**
 * Japanese "not" written onto its verb as one word (17 Dec 2026): 分かりません, できません, 言えない. A step for the
 * word ない or ません also takes such a verb by its end, so しか…ない finds しか分かりません: the analyser keeps a verb and its
 * endings together, and a pattern that waited for ない as a word of its own missed them (頭から離れませんでした).
 */
const GLUED_NEGATIVES = [/.(ません(でした)?)$/u, /[わかさたなまらがばえけせてねめれげべいきしちにみりぎびじ](ない|なかった)$/u];
/** The steps a glued "not" may stand for: any of its forms, since a pattern names one (=ない) for all. */
const NEGATIVE_STEPS = new Set(['ない', 'ません', 'なかった']);

/** The step's ない or ません as the end of a verb printed with it, or null. Taken as an end, the verb stays its own word (Ane, 12 Dec 2026). */
function gluedNegativeEnd(step: Extract<PatternStep, { kind: 'words' }>, printed: string): Shape | null {
  if (!step.shapes.some((shape) => (shape.kind === 'word' || shape.kind === 'form') && NEGATIVE_STEPS.has(shape.text))) return null;
  for (const negative of GLUED_NEGATIVES) {
    const found = negative.exec(printed);
    if (found) return { kind: 'end', text: found[1]! };
  }
  return null;
}

/** Each word in the spelling patterns are compared in (japanese-spellings.ts), worked out once a word. */
const foldedWords = new WeakMap<PatternWord, PatternWord & { whole: string }>();
function foldedWord(word: PatternWord): PatternWord & { whole: string } {
  let folded = foldedWords.get(word);
  if (!folded) {
    folded = { printed: foldSpelling(word.printed, false), whole: foldSpelling(word.printed), forms: word.forms.map((form) => foldSpelling(form)), before: word.before };
    foldedWords.set(word, folded);
  }
  return folded;
}

/** Whether `word` ends with `end` and begins with something else; a lone Korean consonant is a syllable's last sound. */
function endsWith(word: string, end: string): boolean {
  const decomposed = decomposedOf(word);
  const wanted = decomposedOf(end, true);
  return decomposed.length > wanted.length && decomposed.endsWith(wanted);
}

/**
 * Words and ends taken apart into letters, kept: a Korean step may list seventy ends (patterns-ko.txt "@A"), each
 * tried on every word of a page. Emptied when it grows large, so a long book does not keep every word in it.
 */
const decomposed = new Map<string, string>();
const MOST_DECOMPOSED = 20_000;

function decomposedOf(text: string, isEnd = false): string {
  const key = isEnd ? `-${text}` : text;
  let found = decomposed.get(key);
  if (found === undefined) {
    if (decomposed.size >= MOST_DECOMPOSED) decomposed.clear();
    found = (isEnd ? asFinal(text) : text).normalize('NFD');
    decomposed.set(key, found);
  }
  return found;
}

/** Korean consonant letters (ㄱ…ㅎ) as the jamo for a syllable's last sound, which a decomposed syllable ends with. */
const FINALS: Readonly<Record<string, string>> = {
  ㄱ: 'ᆨ', ㄴ: 'ᆫ', ㄷ: 'ᆮ', ㄹ: 'ᆯ', ㅁ: 'ᆷ', ㅂ: 'ᆸ', ㅅ: 'ᆺ', ㅇ: 'ᆼ', ㅆ: 'ᆻ',
};

function asFinal(end: string): string {
  return [...end].map((letter) => FINALS[letter] ?? letter).join('');
}

/** The language's pattern shown so (its id), once the language's patterns have arrived; null otherwise. */
export function patternNamed(language: string, shown: string): GrammarPattern | null {
  return knownPatterns(language)?.find((pattern) => pattern.shown === shown) ?? null;
}

