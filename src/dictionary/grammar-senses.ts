/**
 * HiLight's own short definitions of the grammar words a reader meets most (Ane, 14 Dec 2026, round 1 of the language
 * readiness report). These words are on nearly every line, and the dictionary served them worst: Norwegian "og" showed
 * "also", Swedish "och" a usage note on joining verbs, English "of" "from, since", Japanese の "shaft of an arrow".
 * Wiktionary lists every use a word has had, often the rarest first, and a grammar word turns into no word of its own in
 * a sentence's translation, so the translation cannot choose among them either.
 *
 * Each language's file (grammar-senses/<lang>.txt) gives, for its most used grammar words (the counted lists of
 * src/text/grammar/, else the most frequent function words), the word's uses in the order a reader meets them, each a
 * short definition under the dictionary's name for its word class. They come first in the word's entry; the
 * dictionary's own senses stay below them, so nothing the dictionary says is hidden, and the sentence's translation
 * still chooses among all of them (sense-fit.ts): "de" is "they" first, "the" where the translation turns it into
 * "the". Kept with the app, so offline too; each file is loaded once, when its language's first word is looked up.
 *
 * File lines: `word<TAB>Word class<TAB>definition`; a word's lines in order of use; `#` starts a comment.
 */
import type { Definition, DictionaryEntry } from '../types';
import { primary } from '../forms/table';
import { shortSpelling, withFinalYa } from '../forms/arabic-hamza';
import { tableForm } from '../forms/registry';

/** The languages with a file, by code, each loaded only when one of its words is first looked up. */
const LANGUAGES: Readonly<Record<string, () => Promise<string>>> = {
  ar: async () => (await import('./grammar-senses/ar.txt?raw')).default,
  da: async () => (await import('./grammar-senses/da.txt?raw')).default,
  de: async () => (await import('./grammar-senses/de.txt?raw')).default,
  en: async () => (await import('./grammar-senses/en.txt?raw')).default,
  es: async () => (await import('./grammar-senses/es.txt?raw')).default,
  fi: async () => (await import('./grammar-senses/fi.txt?raw')).default,
  fr: async () => (await import('./grammar-senses/fr.txt?raw')).default,
  hi: async () => (await import('./grammar-senses/hi.txt?raw')).default,
  it: async () => (await import('./grammar-senses/it.txt?raw')).default,
  ja: async () => (await import('./grammar-senses/ja.txt?raw')).default,
  ko: async () => (await import('./grammar-senses/ko.txt?raw')).default,
  nb: async () => (await import('./grammar-senses/nb.txt?raw')).default,
  nl: async () => (await import('./grammar-senses/nl.txt?raw')).default,
  pl: async () => (await import('./grammar-senses/pl.txt?raw')).default,
  pt: async () => (await import('./grammar-senses/pt.txt?raw')).default,
  ru: async () => (await import('./grammar-senses/ru.txt?raw')).default,
  sv: async () => (await import('./grammar-senses/sv.txt?raw')).default,
  th: async () => (await import('./grammar-senses/th.txt?raw')).default,
  tr: async () => (await import('./grammar-senses/tr.txt?raw')).default,
  vi: async () => (await import('./grammar-senses/vi.txt?raw')).default,
  zh: async () => (await import('./grammar-senses/zh.txt?raw')).default,
};

/** A file's words, each to its senses in the order a reader meets them. */
export function parseGrammarSenses(text: string): ReadonlyMap<string, Definition[]> {
  const found = new Map<string, Definition[]>();
  for (const line of text.split('\n')) {
    if (line.startsWith('#')) continue;
    const [word, partOfSpeech, definition] = line.split('\t').map((part) => part.trim());
    if (!word || !partOfSpeech || !definition) continue;
    const senses = found.get(word) ?? [];
    senses.push({ partOfSpeech, text: definition, ownSense: true });
    found.set(word, senses);
  }
  return found;
}

const loaded = new Map<string, ReadonlyMap<string, Definition[]>>();
const loading = new Map<string, Promise<void>>();

/** Reads the language's file once; resolves at once when it is read, or the language has none, or it cannot be read. */
export function loadGrammarSenses(language: string): Promise<void> {
  const code = primary(language);
  const load = LANGUAGES[code];
  if (!load || loaded.has(code)) return Promise.resolve();
  let pending = loading.get(code);
  if (!pending) {
    pending = load().then(
      (text) => void loaded.set(code, parseGrammarSenses(text)),
      () => void loading.delete(code),
    );
    loading.set(code, pending);
  }
  return pending;
}

/** Whether the language's file is read, or it has none: until then an entry made with it lacks its senses. */
export function grammarSensesSettled(language: string): boolean {
  const code = primary(language);
  return !LANGUAGES[code] || loaded.has(code);
}

/** For tests: the language's senses from a text, as if its file were read. */
export function useGrammarSenses(language: string, text: string): void {
  loaded.set(primary(language), parseGrammarSenses(text));
}

/** The word's own senses from the language's file; null when the file is not read yet or does not have the word. */
export function grammarSensesOf(language: string, word: string): readonly Definition[] | null {
  const senses = loaded.get(primary(language));
  if (!senses) return null;
  const own = senses.get(word.toLocaleLowerCase(language));
  if (own || primary(language) !== 'ar') return own ?? null;
  // Arabic news text writes some grammar words without hamza (ان for أن, فى for في): the dictionary's spelling's senses.
  const spelled = shortSpelling(word) ?? withFinalYa(word) ?? undefined;
  return (spelled !== undefined ? senses.get(spelled) : undefined) ?? (tableForm(language, word) === null ? joinedSenses(senses, word) : null);
}

/** What و "and" or ف "so" joined before a word says, before the grammar word after it. */
const JOINED_WORDS: Readonly<Record<string, string>> = { و: 'and', ف: 'so' };

/**
 * The senses of a grammar word with و "and" or ف "so" joined before it, each said with that word first: ومن is "and
 * from, of", ولم "and did not" (new text, 15 Dec 2026: ومن showed "who?", ولم "for what, why"). Only a word of at
 * least two letters after it, and only a spelling the table of forms does not know as a word itself: ولي is "guardian",
 * not "and to me".
 */
function joinedSenses(senses: ReadonlyMap<string, readonly Definition[]>, word: string): readonly Definition[] | null {
  const joined = JOINED_WORDS[word.charAt(0)];
  const rest = word.slice(1);
  const after = joined !== undefined && [...rest].length >= 2 ? (senses.get(rest) ?? senses.get(shortSpelling(rest) ?? '')) : undefined;
  return after ? after.map((sense) => ({ ...sense, text: `${joined} ${sense.text}` })) : null;
}

/**
 * Arabic: only the own senses of the word classes the entry has, when it has any of them. A vowelled print keeps only
 * its own lines (arabic-vowels.ts), and the own senses must follow: مَنْ is the pronoun "who", not the preposition مِنْ
 * "from, of" (Arabic story check, 18 Dec 2026). Printed without vowels, the entry has every class and keeps them all.
 */
function inEntrysClasses(language: string, senses: readonly Definition[] | null, entry: DictionaryEntry): readonly Definition[] | null {
  if (!senses || primary(language) !== 'ar') return senses;
  const classes = new Set(entry.definitions.map((definition) => definition.partOfSpeech.toLowerCase()));
  const kept = senses.filter((sense) => classes.has(sense.partOfSpeech.toLowerCase()));
  return kept.length > 0 ? kept : senses;
}

/**
 * The entry with the word's own senses first, before the dictionary's; the entry itself when the word has none, or
 * they are already there. Never stored: the cache keeps the dictionary's answer, so a better file reaches every word.
 */
export function withGrammarSenses(language: string, word: string, entry: DictionaryEntry): DictionaryEntry {
  if (entry.definitions.some((definition) => definition.ownSense)) return entry;
  const senses = inEntrysClasses(language, grammarSensesOf(language, word), entry);
  if (!senses) return entry;
  const ownSenses = senses.map((sense) => {
    const of = dictionaryFormIn(entry, sense.partOfSpeech);
    return of === undefined ? { ...sense } : { ...sense, of };
  });
  return { ...entry, definitions: [...ownSenses, ...entry.definitions] };
}

/**
 * The word's own senses as an entry of their own, for a word the dictionary has no page for (Turkish "mu", the question
 * particle), or null. A verb form's senses are left out: only the page says which verb it is a form of, and without it
 * the form would be saved as a word of its own ("tenía" instead of tener), so the lookup goes on to the table of forms.
 */
export function ownEntryWithoutPage(language: string, word: string): DictionaryEntry | null {
  const senses = grammarSensesOf(language, word)?.filter((sense) => !INFLECTED_CLASSES.has(sense.partOfSpeech.toLowerCase()));
  return senses && senses.length > 0 ? { word, phonetic: '', definitions: senses.map((sense) => ({ ...sense })) } : null;
}

/** Word classes whose inflected forms a reader learns as forms of their dictionary form: a verb's. */
const INFLECTED_CLASSES = new Set(['verb', 'auxiliary']);

/**
 * The verb the entry makes the word a form of ("era": a form of ser), or undefined. An own sense of such a form is a
 * meaning of that verb here, so the word keeps following the verb's level and the line names it ("era ser was"), as it
 * did before the own senses came first (sprint 1, 15 Dec 2026). Pronouns and articles keep standing as words of their
 * own ("de", they, is no form of den for a reader).
 */
function dictionaryFormIn(entry: DictionaryEntry, partOfSpeech: string): string | undefined {
  if (!INFLECTED_CLASSES.has(partOfSpeech.toLowerCase())) return undefined;
  const sameClass = (definition: Definition) => definition.partOfSpeech.toLowerCase() === partOfSpeech.toLowerCase();
  const formLine = entry.definitions.find((definition) => definition.formOf && sameClass(definition));
  const form = formLine?.lemma ?? (formLine ? entry.lemma : undefined);
  return form !== undefined && form.toLowerCase() !== entry.word.toLowerCase() ? form : undefined;
}
