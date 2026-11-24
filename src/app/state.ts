/**
 * What the interface shows, as signals. Components read these; the
 * operations that change several of them at once are in actions.ts.
 */
import { computed, effect, signal } from '@preact/signals';
import { languageOfScript } from '../text/script';
import type { Book, LookupResult } from '../types';
import { vocabulary } from '../vocab/vocabulary';

export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ko', name: 'Korean' },
  { code: 'ja', name: 'Japanese' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ar', name: 'Arabic' },
  { code: 'ru', name: 'Russian' },
  { code: 'hi', name: 'Hindi' },
  { code: 'th', name: 'Thai' },
  { code: 'vi', name: 'Vietnamese' },
  { code: 'tr', name: 'Turkish' },
  { code: 'pl', name: 'Polish' },
  { code: 'nl', name: 'Dutch' },
  { code: 'sv', name: 'Swedish' },
  { code: 'nb', name: 'Norwegian' },
  { code: 'da', name: 'Danish' },
  { code: 'fi', name: 'Finnish' },
] as const;

/** Codes books use for a language that LANGUAGES lists under another code. */
const LANGUAGE_ALIASES: Record<string, string> = { no: 'nb', nn: 'nb' };

/** The LANGUAGES code for a book's language subtag, or null when the list has no entry for it. */
export function appLanguage(code: string | null): string | null {
  const mapped = code === null ? null : (LANGUAGE_ALIASES[code] ?? code);
  return LANGUAGES.some((l) => l.code === mapped) ? mapped : null;
}

/** A language's name from LANGUAGES, or the code itself. */
export function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}

/** Where chooseBookLanguage() took a book's language from. */
export type LanguageSource = 'remembered' | 'script' | 'tag' | 'current';

/**
 * The language to read a book in: the reader's remembered choice; else the
 * language the text's script points to, when the tag names another language or
 * none the app knows; else the tag; else the current language.
 */
export function chooseBookLanguage(input: {
  remembered: string | null;
  tag: string | null;
  sample: string;
  current: string;
}): { language: string; source: LanguageSource } {
  const remembered = appLanguage(input.remembered);
  if (remembered) return { language: remembered, source: 'remembered' };
  const tagged = appLanguage(input.tag);
  const written = languageOfScript(input.sample);
  if (written && written !== tagged) return { language: written, source: 'script' };
  if (tagged) return { language: tagged, source: 'tag' };
  return { language: input.current, source: 'current' };
}

export const FONT_SIZE = { min: 12, max: 24, default: 16 };

function storedNumber(key: string, fallback: number, min: number, max: number): number {
  const value = Number.parseFloat(localStorage.getItem(key) ?? '');
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

// ─── Settings, kept in localStorage ──────────────────────────────────

/** The language of the open book; vocabulary and lookups are per language. Change it with changeLanguage(). */
export const language = signal(localStorage.getItem('hilight-lang') ?? 'en');
export const fontSize = signal(storedNumber('hilight-font-size', FONT_SIZE.default, FONT_SIZE.min, FONT_SIZE.max));
/** Share of the width the book gets while the reference pane is open. */
export const referenceSplit = signal(storedNumber('hilight-ref-split', 0.5, 0.25, 0.75));

effect(() => localStorage.setItem('hilight-lang', language.value));
effect(() => localStorage.setItem('hilight-font-size', String(fontSize.value)));
effect(() => localStorage.setItem('hilight-ref-split', referenceSplit.value.toFixed(3)));

// ─── The language chosen for each book, kept in localStorage ────────

const BOOK_LANGUAGES_KEY = 'hilight-book-languages';
const BOOK_LANGUAGES_MAX = 200;

interface BookLanguage {
  book: string;
  language: string;
}

/** Identifies a book by title and author; null for a book without a title, which is not remembered. */
export function bookKey(book: Pick<Book, 'title' | 'author'>): string | null {
  const title = book.title.trim();
  return title ? `${title}\n${book.author.trim()}` : null;
}

/** Most recently used first. */
function storedBookLanguages(): BookLanguage[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(BOOK_LANGUAGES_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((e): e is BookLanguage => typeof e?.book === 'string' && typeof e?.language === 'string')
      : [];
  } catch {
    return [];
  }
}

/** The language the reader chose for a book, or null. */
export function rememberedLanguage(key: string): string | null {
  return storedBookLanguages().find((e) => e.book === key)?.language ?? null;
}

/** Remember a book's language and mark the book as the most recently used; the oldest beyond 200 are dropped. */
export function rememberBookLanguage(key: string, language: string): void {
  const rest = storedBookLanguages().filter((e) => e.book !== key);
  const entries = [{ book: key, language }, ...rest].slice(0, BOOK_LANGUAGES_MAX);
  localStorage.setItem(BOOK_LANGUAGES_KEY, JSON.stringify(entries));
}

// ─── What is open ────────────────────────────────────────────────────

/** The side panels exclude each other. */
export const panel = signal<'toc' | 'vocab' | null>(null);
/** 'analyser' is the question whether to download a word analyser, for the language in analyserQuestion. */
export const modal = signal<'settings' | 'help' | 'analyser' | null>(null);
/** Focus mode hides the header and toolbar. */
export const focusMode = signal(false);
export const referenceOpen = signal(false);

export function togglePanel(which: 'toc' | 'vocab'): void {
  panel.value = panel.value === which ? null : which;
}

// ─── Definition popup ────────────────────────────────────────────────

export interface DefinitionPopup {
  /** What is looked up: the word as saved, its dictionary form when the analyser knows it. */
  word: string;
  /** The word as printed, when it differs from `word`. */
  printed?: string;
  /** The printed form's reading, from the analyser. */
  reading?: string;
  /** A short definition from the analyser's dictionary, shown before the lookup returns. */
  gloss?: string;
  /** The dictionary the gloss comes from, shown as its source ("CC-CEDICT"). */
  glossSource?: string;
  /** The form the online dictionary is asked for, when it differs from `word` (Chinese: the traditional form). */
  lookup?: string;
  /** Where the word is on screen; the popup is placed next to it. */
  anchor: DOMRect;
  /** Null while the lookup is running. */
  result: LookupResult | null;
}
export const definition = signal<DefinitionPopup | null>(null);

// ─── Toasts ──────────────────────────────────────────────────────────

export interface Toast {
  kind: 'error' | 'undo' | 'notice';
  message: string;
  undo?: () => Promise<unknown>;
}
/** At most one toast of each kind is shown. */
export const toasts = signal<Toast[]>([]);

const TOAST_MS = { error: 5000, undo: 6000, notice: 8000 };

function showToast(toast: Toast): void {
  toasts.value = [...toasts.value.filter((t) => t.kind !== toast.kind), toast];
  setTimeout(() => dismissToast(toast), TOAST_MS[toast.kind]);
}

export function dismissToast(toast: Toast): void {
  toasts.value = toasts.value.filter((t) => t !== toast);
}

export function showError(message: string): void {
  showToast({ kind: 'error', message });
}

/** A neutral message, for something the app decided on the reader's behalf. */
export function showNotice(message: string): void {
  showToast({ kind: 'notice', message });
}

export function showUndo(message: string, undo: () => Promise<unknown>): void {
  showToast({ kind: 'undo', message, undo });
}

// ─── Word analysers (see analysers.ts) ───────────────────────────────

export type AnalyserState = { kind: 'off' } | { kind: 'loading'; progress: number } | { kind: 'on' } | { kind: 'failed' };
/** What each language's analyser is doing; a language not listed is off. */
export const analyserStates = signal<Readonly<Record<string, AnalyserState>>>({});
/** Whether each language's analyser file is stored on this device; a language not listed is not, or not known yet. */
export const analyserDownloaded = signal<Readonly<Record<string, boolean>>>({});
/** The language the analyser question is about, while modal.value is 'analyser'. */
export const analyserQuestion = signal<string | null>(null);
/**
 * Changes whenever an analyser is loaded or unloaded; `language` is the one
 * that changed. Anything that keeps words split from text depends on it.
 */
export const wordSplitting = signal<{ count: number; language: string | null }>({ count: 0, language: null });

// ─── Vocabulary, made reactive ───────────────────────────────────────

/** Changes whenever saved words change or a language finishes loading; read it to re-render on vocabulary changes. */
export const vocabularyVersion = signal(0);
vocabulary.subscribe(() => vocabularyVersion.value++);

/** How many words are saved for the current language. */
export const savedCount = computed(() => {
  vocabularyVersion.value;
  return vocabulary.saved(language.value).length;
});
