/**
 * Fixed expressions of several words: the entries English Wiktionary has for them ("a través de" through, "sin
 * embargo" however, "de repente" suddenly), each with its first definition, kept per language in
 * src/phrases/expressions/expressions-<lang>.txt (tools/build-expressions.mjs). A word read inside one is read as that expression
 * there: Practice asked "través" in "a través del vidrio" as "bend, turn", its own rare entry (Ane, 10 Dec).
 *
 * A word joined with an article is read as its two words ("del" is de + el), so "a través del vidrio" holds "a través
 * de". Only the expression as printed is found: a verb's expression in another form ("dando vueltas") is not.
 */
import { signal } from '@preact/signals';
import { primary } from '../forms/table';
import { tokenize, wordKey } from '../text/tokenizer';

/** What may stand between the words of an expression: spaces only. */
export const ONLY_SPACES = /^[\s\u00a0]*$/u;

/** The languages with a file of expressions, each loaded only when one of its words is asked about. */
const FILES: Readonly<Record<string, () => Promise<string>>> = {
  es: async () => (await import('./expressions/expressions-es.txt?raw')).default,
  fr: async () => (await import('./expressions/expressions-fr.txt?raw')).default,
  it: async () => (await import('./expressions/expressions-it.txt?raw')).default,
  pt: async () => (await import('./expressions/expressions-pt.txt?raw')).default,
  de: async () => (await import('./expressions/expressions-de.txt?raw')).default,
};

/** Words that are two words joined: a preposition and an article. */
const JOINED: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  es: { del: ['de', 'el'], al: ['a', 'el'] },
  fr: { du: ['de', 'le'], des: ['de', 'les'], au: ['à', 'le'], aux: ['à', 'les'] },
  it: {
    del: ['di', 'il'], dello: ['di', 'lo'], della: ['di', 'la'], dei: ['di', 'i'], degli: ['di', 'gli'], delle: ['di', 'le'],
    al: ['a', 'il'], allo: ['a', 'lo'], alla: ['a', 'la'], ai: ['a', 'i'], agli: ['a', 'gli'], alle: ['a', 'le'],
    nel: ['in', 'il'], nello: ['in', 'lo'], nella: ['in', 'la'], nei: ['in', 'i'], negli: ['in', 'gli'], nelle: ['in', 'le'],
    dal: ['da', 'il'], dallo: ['da', 'lo'], dalla: ['da', 'la'], dai: ['da', 'i'], dagli: ['da', 'gli'], dalle: ['da', 'le'],
    sul: ['su', 'il'], sullo: ['su', 'lo'], sulla: ['su', 'la'], sui: ['su', 'i'], sugli: ['su', 'gli'], sulle: ['su', 'le'],
  },
  pt: {
    do: ['de', 'o'], da: ['de', 'a'], dos: ['de', 'os'], das: ['de', 'as'], no: ['em', 'o'], na: ['em', 'a'], nos: ['em', 'os'], nas: ['em', 'as'],
    ao: ['a', 'o'], aos: ['a', 'os'], à: ['a', 'a'], às: ['a', 'as'], pelo: ['por', 'o'], pela: ['por', 'a'], pelos: ['por', 'os'], pelas: ['por', 'as'],
  },
  de: { am: ['an', 'dem'], im: ['in', 'dem'], zum: ['zu', 'dem'], zur: ['zu', 'der'], vom: ['von', 'dem'], beim: ['bei', 'dem'], ins: ['in', 'das'], ans: ['an', 'das'] },
};

/** The most words an expression has. */
const MAX_WORDS = 4;

/** Each language's expressions, once read: expression to its definition. */
const loaded = new Map<string, ReadonlyMap<string, string>>();
const loading = new Set<string>();
/** Read by knownExpressions, so that a screen draws again once a language's file arrives. */
const expressionsVersion = signal(0);

/** The lines of a file: expression to definition. */
export function parseExpressions(text: string): ReadonlyMap<string, string> {
  const found = new Map<string, string>();
  for (const line of text.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab > 0) found.set(line.slice(0, tab), line.slice(tab + 1).trim());
  }
  return found;
}

/** The language's expressions (primary subtag); an empty map when it has none. Never rejects. */
export async function loadExpressions(language: string): Promise<ReadonlyMap<string, string>> {
  const code = primary(language);
  const known = loaded.get(code);
  if (known) return known;
  const load = FILES[code];
  const expressions = load ? await load().then(parseExpressions, () => new Map<string, string>()) : new Map<string, string>();
  loaded.set(code, expressions);
  expressionsVersion.value++;
  return expressions;
}

/** The language's expressions as far as they have arrived (starting their load), or null; reads expressionsVersion. */
export function knownExpressions(language: string): ReadonlyMap<string, string> | null {
  void expressionsVersion.value;
  const code = primary(language);
  const known = loaded.get(code);
  if (known) return known;
  if (!loading.has(code) && FILES[code]) {
    loading.add(code);
    void loadExpressions(code);
  }
  return null;
}

/** An expression a word is read inside: its text and definition, and the first and last of the words it takes. */
export interface ExpressionAt {
  text: string;
  definition: string;
  /** Indexes of the printed words it starts and ends in. */
  first: number;
  last: number;
}

/**
 * The longest expression that holds the printed word at `index` among `words` (a sentence's or a paragraph's words,
 * in order), or null. A joined word counts as its two words, and the expression may take either of them ("a través
 * del": the "de" of del).
 */
export function expressionAt(words: readonly string[], index: number, language: string, expressions: ReadonlyMap<string, string>): ExpressionAt | null {
  if (expressions.size === 0 || index < 0 || index >= words.length) return null;
  const joined = JOINED[primary(language)] ?? {};
  // The words read one by one, each with the printed word it comes from.
  const parts: { word: string; from: number }[] = [];
  words.forEach((printed, from) => {
    const word = printed.toLocaleLowerCase(language);
    for (const part of joined[word] ?? [word]) parts.push({ word: part, from });
  });
  let best: ExpressionAt | null = null;
  for (let start = 0; start < parts.length; start++) {
    for (let length = 2; length <= MAX_WORDS && start + length <= parts.length; length++) {
      const taken = parts.slice(start, start + length);
      const first = taken[0]!.from;
      const last = taken.at(-1)!.from;
      if (first > index || last < index) continue;
      const text = taken.map((part) => part.word).join(' ');
      const definition = expressions.get(text);
      if (definition && (!best || length > best.text.split(' ').length)) best = { text, definition, first, last };
    }
  }
  return best;
}

/** The expression the word `word` is read inside in `sentence` (a Practice card's), or null. */
export function expressionInSentence(sentence: string, word: string, language: string, matches: (key: string) => boolean): ExpressionAt | null {
  const expressions = knownExpressions(language);
  if (!expressions || expressions.size === 0) return null;
  // The sentence's words, cut into clauses at anything but a space between them.
  const tokens = tokenize(sentence, language);
  const clauses: { printed: string; hit: boolean }[][] = [[]];
  for (const token of tokens) {
    if (token.isWord) clauses.at(-1)!.push({ printed: token.text, hit: matches(wordKey(token, language)) || token.text === word });
    else if (!ONLY_SPACES.test(token.text)) clauses.push([]);
  }
  for (const clause of clauses) {
    const index = clause.findIndex((w) => w.hit);
    if (index < 0) continue;
    return expressionAt(clause.map((w) => w.printed), index, language, expressions);
  }
  return null;
}
