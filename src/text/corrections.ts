/**
 * The reader's corrections to word splitting, per language: printed text
 * that is one word (joins), printed words that are several words (splits),
 * printed words saved and looked up under another dictionary form (forms),
 * and names of people and places, which are not vocabulary (names).
 * tokenize() applies them to whatever the analyser or the browser's splitter
 * returned. All texts are stored normalised (see normalizeWord).
 */
import type { Token } from './tokenizer';

export interface Corrections {
  /** Printed text that is one word: "骆闻舟", "ice cream". */
  joins: string[];
  /** A printed word and the words it is made of, which join to it. */
  splits: { text: string; parts: string[] }[];
  /**
   * A printed word and the dictionary form it is saved and looked up under. With `at`, only where it stands between
   * those two words (each normalised; '' at the edge of its block of text): "fue" is "ser" in "noche fue una" only
   * (story FX4). Without it, everywhere.
   */
  forms: FormCorrection[];
  /**
   * Names: a word whose key (see wordKey) or printed form is one of these is a name. A name with a capital letter
   * (marked since story NM1) matches only a word printed the same way, capital included, so that Rosa is a name and
   * rosa the colour stays a word; one stored without capitals (names marked before, and languages without capitals)
   * matches its words whatever their case, as before.
   */
  names: string[];
}

export interface FormCorrection {
  printed: string;
  form: string;
  /** The words right before and after it, for a form that holds only there. */
  at?: readonly [before: string, after: string];
}

/** The key of a form that holds only between two words. */
export function placedKey(printed: string, before: string, after: string): string {
  return `${printed}\n${before}\n${after}`;
}

const registry = new Map<string, Corrections>();

/** Each locale's primary subtag, kept: corrections are asked for once for every word shown (Vocabulary, 21 Dec 2026). */
const primaryTags = new Map<string, string>();
function primaryTag(locale: string): string {
  let tag = primaryTags.get(locale);
  if (tag === undefined) primaryTags.set(locale, (tag = locale.toLowerCase().split('-')[0] ?? ''));
  return tag;
}

/** Use these corrections for a language (primary subtag, e.g. 'zh') from now on; null drops them. */
export function setCorrections(language: string, corrections: Corrections | null): void {
  const key = primaryTag(language);
  if (corrections && !isEmpty(corrections)) registry.set(key, corrections);
  else registry.delete(key);
}

/** The corrections registered for a locale's language, if any. */
export function correctionsFor(locale: string): Corrections | undefined {
  return registry.get(primaryTag(locale));
}

/** The language's corrections as one text (for splitting-key.ts). */
export const correctionsKey = (language: string): string => JSON.stringify(correctionsFor(language) ?? null);

export function isEmpty(corrections: Corrections): boolean {
  return (
    corrections.joins.length === 0 && corrections.splits.length === 0 && corrections.forms.length === 0 && corrections.names.length === 0
  );
}

/** The corrections as lookup tables: joins by their first character, splits and forms by their text. */
interface Index {
  joins: Map<number, string[]>;
  splits: Map<string, string[]>;
  forms: Map<string, string>;
  /** The forms that hold only between two words, by placedKey. */
  placed: Map<string, string>;
  names: Set<string>;
  /** The names with a capital letter, as printed (see printedName). */
  printedNames: Set<string>;
}

// Built once per Corrections object, since every block of every section is corrected.
const indexes = new WeakMap<Corrections, Index>();

function indexOf(corrections: Corrections): Index {
  let index = indexes.get(corrections);
  if (!index) {
    const joins = new Map<number, string[]>();
    for (const join of corrections.joins) {
      const first = join.codePointAt(0);
      if (first === undefined) continue;
      joins.set(first, [...(joins.get(first) ?? []), join]);
    }
    index = {
      joins,
      splits: new Map(corrections.splits.map((split) => [split.text, split.parts])),
      forms: new Map(corrections.forms.filter((form) => !form.at).map((form) => [form.printed, form.form])),
      placed: new Map(corrections.forms.flatMap((form) => (form.at ? [[placedKey(form.printed, form.at[0], form.at[1]), form.form] as const] : []))),
      names: new Set(corrections.names.filter((name) => !keepsCase(name))),
      printedNames: new Set(corrections.names.filter(keepsCase)),
    };
    indexes.set(corrections, index);
  }
  return index;
}

/**
 * Apply the corrections in order: splits, then joins, then forms, then names,
 * so that a name made of several tokens is one joined word by the time names
 * are matched. `normalize` is the language's normalizeWord. Tokens still
 * cover the text exactly; when nothing applies the input array itself is
 * returned.
 */
export function applyCorrections(tokens: Token[], corrections: Corrections, normalize: (text: string) => string): Token[] {
  if (isEmpty(corrections)) return tokens;
  const index = indexOf(corrections);
  let result = tokens;
  if (index.splits.size > 0) {
    result = replaceEach(result, (token) => {
      const parts = token.isWord ? index.splits.get(normalize(token.text)) : undefined;
      const pieces = parts && cut(token.text, parts, normalize);
      return pieces ? pieces.map((text, i) => ({ text, isWord: true, lemma: parts[i]! })) : null;
    });
  }
  if (index.joins.size > 0) result = join(result, index.joins, normalize);
  if (index.forms.size > 0 || index.placed.size > 0) {
    const words = result.filter((token) => token.isWord);
    let at = -1;
    result = replaceEach(result, (token) => {
      if (!token.isWord) return null;
      at++;
      const printed = normalize(token.text);
      const placed =
        index.placed.size > 0
          ? index.placed.get(placedKey(printed, words[at - 1] ? normalize(words[at - 1]!.text) : '', words[at + 1] ? normalize(words[at + 1]!.text) : ''))
          : undefined;
      const form = placed ?? index.forms.get(printed);
      if (form === undefined) return null;
      const corrected: Token = { text: token.text, isWord: true, lemma: form };
      if (token.reading) corrected.reading = token.reading;
      return [corrected];
    });
  }
  if (index.names.size > 0 || index.printedNames.size > 0) {
    const { names, printedNames } = index;
    result = replaceEach(result, (token) => {
      if (!token.isWord || token.isName) return null;
      // The key covers a name the analyser gave a form (Korean 해리는: 해리), the printed form one it gave another word.
      const printed = normalize(token.text);
      const isName =
        names.has(printed) || (token.lemma !== undefined && names.has(token.lemma)) || printedNames.has(printedName(token.text)) || nameWithEnding(token.text, names, printedNames);
      return isName ? [{ ...token, isName: true }] : null;
    });
  }
  return result;
}

/**
 * Whether a word is a name the reader marked with a short ending of the language on it: Finnish Dursleyn, German and
 * Norwegian Dursleys, Turkish Dursley'ler (Ane, 14 Dec 2026: the Korean 더즐리네 was a new word, though 더즐리 was
 * marked; Korean is read by its analyser, which gives 더즐리). One to three small letters, perhaps after an apostrophe.
 */
function nameWithEnding(text: string, names: ReadonlySet<string>, printedNames: ReadonlySet<string>): boolean {
  const word = text.normalize('NFC');
  // Printed with a capital, as names are where letters have one; a name stored without capitals is matched without them.
  if (!/^\p{Lu}/u.test(word)) return false;
  const marked = (name: string) => printedNames.has(name) || names.has(name.toLowerCase());
  const letters = [...word];
  for (let cut = letters.length - 1; cut >= Math.max(2, letters.length - 5); cut--) {
    const ending = letters.slice(cut).join('');
    if (/^['’]?\p{Ll}{1,3}$/u.test(ending) && marked(letters.slice(0, cut).join(''))) return true;
  }
  return false;
}

/** Whether a stored name keeps its case (NM1): it has a capital letter. */
export function keepsCase(name: string): boolean {
  return name !== name.toLowerCase();
}

/** A word or a run of words as a name with its case kept is stored and matched: composed, spaces collapsed, trimmed. */
export function printedName(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Replace each token by what `change` returns for it; null keeps it. The same array comes back when nothing changed. */
function replaceEach(tokens: Token[], change: (token: Token) => Token[] | null): Token[] {
  let result: Token[] | null = null;
  tokens.forEach((token, i) => {
    const replacement = change(token);
    if (replacement) {
      result ??= tokens.slice(0, i);
      result.push(...replacement);
    } else {
      result?.push(token);
    }
  });
  return result ?? tokens;
}

/** The printed word cut into pieces whose normalised forms are the parts, or null when it cannot be. */
function cut(printed: string, parts: string[], normalize: (text: string) => string): string[] | null {
  const chars = Array.from(printed);
  const pieces: string[] = [];
  let start = 0;
  for (const part of parts.slice(0, -1)) {
    let end = start + 1;
    while (end < chars.length && normalize(chars.slice(start, end).join('')) !== part) end++;
    if (end >= chars.length) return null;
    pieces.push(chars.slice(start, end).join(''));
    start = end;
  }
  const last = chars.slice(start).join('');
  if (normalize(last) !== parts.at(-1)) return null;
  pieces.push(last);
  return pieces;
}

/**
 * Join each run of tokens that starts and ends with a word and whose text is a
 * join entry into one word; the longest entry wins. A run is extended only
 * while its text is the start of some entry, so this stays linear in practice.
 */
function join(tokens: Token[], joins: Map<number, string[]>, normalize: (text: string) => string): Token[] {
  let result: Token[] | null = null;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const first = token.isWord ? normalize(token.text).codePointAt(0) : undefined;
    const candidates = first === undefined ? undefined : joins.get(first);
    let end = -1;
    if (candidates) {
      let text = token.text;
      for (let j = i + 1; j < tokens.length; j++) {
        const next = tokens[j]!;
        text += next.text;
        const key = normalize(text);
        if (!candidates.some((candidate) => candidate.startsWith(key))) break;
        if (next.isWord && candidates.includes(key)) end = j;
      }
    }
    if (end < 0) {
      result?.push(token);
      continue;
    }
    result ??= tokens.slice(0, i);
    const text = tokens
      .slice(i, end + 1)
      .map((t) => t.text)
      .join('');
    result.push({ text, isWord: true, lemma: normalize(text) });
    i = end;
  }
  return result ?? tokens;
}
