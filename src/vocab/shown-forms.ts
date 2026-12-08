/**
 * The spelling a saved word is shown in, where its key leaves out what the page printed (Ane, 8 Dec 2026): an Arabic
 * word is saved without its vowel marks (src/text/word-key.ts), and the word list and word panel show it with the
 * vowels it was first met with. Kept per language beside the key, in its own small map: a vocabulary row stays
 * { word, level }, and an older backup, or a word saved before this was kept, shows its key.
 */
import { readStored, writeStored } from '../storage';
import { wordKeyOf, wordKeyWithMarks } from '../text/word-key';

/** localStorage: per language, each key's first shown spelling, { "ar": { "كتب": "كَتَبَ" } }. */
export const SHOWN_FORMS_KEY = 'hilight-shown-forms';
/** At most this many spellings are kept per language; the first ones met stay. */
const MAX_PER_LANGUAGE = 20_000;

type Stored = Record<string, Record<string, string>>;

let cache: Stored | null = null;

function stored(): Stored {
  if (cache) return cache;
  try {
    cache = cleanShownForms(JSON.parse(readStored(SHOWN_FORMS_KEY) ?? '{}')) ?? {};
  } catch {
    cache = {};
  }
  return cache;
}

function write(all: Stored): void {
  cache = all;
  writeStored(SHOWN_FORMS_KEY, JSON.stringify(all));
}

/** A stored map of shown spellings, cleaned of anything else; undefined when nothing is left. */
export function cleanShownForms(value: unknown): Stored | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const result: Stored = {};
  for (const [language, forms] of Object.entries(value as Record<string, unknown>)) {
    if (typeof forms !== 'object' || forms === null || Array.isArray(forms)) continue;
    const kept = Object.entries(forms as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '');
    if (kept.length > 0) result[language] = Object.fromEntries(kept.slice(0, MAX_PER_LANGUAGE));
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** Spellings from a backup: a key that has one here keeps it (the first met stays). */
export function mergeShownForms(restored: Stored): void {
  const all = { ...stored() };
  for (const [language, forms] of Object.entries(restored)) all[language] = { ...forms, ...all[language] };
  write(all);
}

/**
 * Keep the spelling a word was printed in, when it is the first met for its key and shows more than the key (vowel
 * marks): the key itself is kept as its own spelling otherwise.
 */
export function rememberShownForm(language: string, key: string, printed: string): void {
  const shown = wordKeyWithMarks(printed, language);
  if (shown === key || wordKeyOf(printed, language) !== key) return;
  const all = stored();
  const forms = all[language] ?? {};
  if (forms[key] !== undefined || Object.keys(forms).length >= MAX_PER_LANGUAGE) return;
  write({ ...all, [language]: { ...forms, [key]: shown } });
}

/** The spelling a saved word is shown in: as first met (with its vowel marks), else its key. */
export function shownForm(language: string, key: string): string {
  return stored()[language]?.[key] ?? key;
}

/** Put a key's shown spelling back as it was (an undo): undefined forgets it. */
export function restoreShownForm(language: string, key: string, before: string | undefined): void {
  const all = stored();
  const forms = { ...all[language] };
  if (before === undefined) delete forms[key];
  else forms[key] = before;
  write({ ...all, [language]: forms });
}

/** The key's own stored spelling, if any (for an undo). */
export function storedShownForm(language: string, key: string): string | undefined {
  return stored()[language]?.[key];
}

/** For tests: read the stored spellings again. */
export function forgetShownForms(): void {
  cache = null;
}
