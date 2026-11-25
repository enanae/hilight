/**
 * What the interface shows, as signals. Components read these; the
 * operations that change several of them at once are in actions.ts.
 */
import { computed, effect, signal } from '@preact/signals';
import { languageOfScript } from '../text/script';
import type { Book, DictionaryEntry, LookupResult } from '../types';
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

/** A short neutral sentence per language for the font preview in Settings. */
const SAMPLE_SENTENCES: Record<string, string> = {
  en: 'The quick brown fox jumps over the lazy dog.',
  es: 'El veloz zorro marrón salta sobre el perro perezoso.',
  fr: 'Le renard brun rapide saute par-dessus le chien paresseux.',
  de: 'Der schnelle braune Fuchs springt über den faulen Hund.',
  it: 'La rapida volpe marrone salta sopra il cane pigro.',
  pt: 'A rápida raposa marrom salta sobre o cão preguiçoso.',
  ko: '빠른 갈색 여우가 게으른 개를 뛰어넘습니다.',
  ja: '素早い茶色の狐がのろまな犬を飛び越える。',
  zh: '敏捷的棕色狐狸跳过了懒惰的狗。',
  ar: 'الثعلب البني السريع يقفز فوق الكلب الكسول.',
  ru: 'Быстрая коричневая лиса перепрыгивает через ленивую собаку.',
  hi: 'तेज़ भूरी लोमड़ी आलसी कुत्ते के ऊपर से कूदती है।',
  th: 'สุนัขจิ้งจอกสีน้ำตาลกระโดดข้ามสุนัขขี้เกียจ',
  vi: 'Con cáo nâu nhanh nhẹn nhảy qua con chó lười.',
  tr: 'Hızlı kahverengi tilki tembel köpeğin üzerinden atlar.',
  pl: 'Szybki brązowy lis przeskakuje nad leniwym psem.',
  nl: 'De snelle bruine vos springt over de luie hond.',
  sv: 'Den snabba bruna räven hoppar över den lata hunden.',
  nb: 'Den raske brune reven hopper over den late hunden.',
  da: 'Den hurtige brune ræv springer over den dovne hund.',
  fi: 'Nopea ruskea kettu hyppää laiskan koiran yli.',
};

/** The font preview's sentence in a language (English when the language has none), with the text direction to set. */
export function fontSample(code: string): { text: string; lang: string; dir: 'ltr' | 'rtl' } {
  const text = SAMPLE_SENTENCES[code];
  if (text === undefined) return { text: SAMPLE_SENTENCES.en!, lang: 'en', dir: 'ltr' };
  return { text, lang: code, dir: code === 'ar' ? 'rtl' : 'ltr' };
}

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
/** 'book': show a book set top to bottom that way (see Book.vertical); 'off': always in horizontal lines. */
export const verticalText = signal<'book' | 'off'>(localStorage.getItem('hilight-vertical') === 'book' ? 'book' : 'off');

effect(() => localStorage.setItem('hilight-lang', language.value));
effect(() => localStorage.setItem('hilight-vertical', verticalText.value));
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

// ─── Where each book was left, kept in localStorage ─────────────────

const BOOK_POSITIONS_KEY = 'hilight-book-positions';
const BOOK_POSITIONS_MAX = 200;

export interface ReadingPosition {
  sectionIndex: number;
  scrollFraction: number;
}

interface BookPosition extends ReadingPosition {
  book: string;
}

/** Most recently read first. */
function storedBookPositions(): BookPosition[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(BOOK_POSITIONS_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter(
          (e): e is BookPosition =>
            typeof e?.book === 'string' && Number.isInteger(e?.sectionIndex) && e.sectionIndex >= 0 && Number.isFinite(e?.scrollFraction),
        )
      : [];
  } catch {
    return [];
  }
}

/** Where the reader left a book (see bookKey), or null. */
export function rememberedPosition(key: string): ReadingPosition | null {
  const entry = storedBookPositions().find((e) => e.book === key);
  return entry ? { sectionIndex: entry.sectionIndex, scrollFraction: Math.min(1, Math.max(0, entry.scrollFraction)) } : null;
}

/** Remember where a book was left; the books read longest ago beyond 200 are dropped. */
export function rememberPosition(key: string, { sectionIndex, scrollFraction }: ReadingPosition): void {
  const rest = storedBookPositions().filter((e) => e.book !== key);
  const entries = [{ book: key, sectionIndex, scrollFraction }, ...rest].slice(0, BOOK_POSITIONS_MAX);
  try {
    localStorage.setItem(BOOK_POSITIONS_KEY, JSON.stringify(entries));
  } catch {
    // Not kept (no space): the book opens at its start next time.
  }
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
  /** The reading of `word`, when it is a dictionary form that differs from the printed form (Japanese). */
  wordReading?: string;
  /**
   * A short definition from the analyser's dictionary, shown before the lookup
   * returns. Several lines mean several entries; a line can start with that
   * entry's reading and a tab ("le\t(completed action marker)").
   */
  gloss?: string;
  /** The dictionary the gloss comes from, shown as its source ("CC-CEDICT"). */
  glossSource?: string;
  /** The form the online dictionary is asked for, when it differs from `word` (Chinese: the traditional form). */
  lookup?: string;
  /** Where the word is on screen; the popup is placed next to it. */
  anchor: DOMRect;
  /** The words a compound is made of, from the analyser; looked up when the compound itself has no entry. */
  parts?: string[];
  /** The parts that have an entry, once the compound was not found and its parts were looked up. */
  partEntries?: DictionaryEntry[];
  /** Where the word stands in its block of text, for the controls that correct its splitting (see WordFix). */
  context?: WordContext;
  /** Null while the lookup is running. */
  result: LookupResult | null;
}
export const definition = signal<DefinitionPopup | null>(null);

/** A word next to the defined one in the same block of text. */
export interface NeighbourWord {
  printed: string;
  /** The text between it and the defined word. */
  between: string;
}

export interface WordContext {
  /** The word as printed, all its pieces. */
  printed: string;
  /** The block's text right before and right after the word, up to 40 characters each. */
  before: string;
  after: string;
  previous?: NeighbourWord;
  next?: NeighbourWord;
  /** The word after `next`; its `between` is the text between `next` and it. */
  afterNext?: NeighbourWord;
}

// ─── Toasts ──────────────────────────────────────────────────────────

export interface Toast {
  kind: 'error' | 'undo' | 'notice';
  message: string;
  undo?: () => Promise<unknown>;
}
/** At most one toast of each kind is shown. */
export const toasts = signal<Toast[]>([]);

/**
 * How long each kind stays. An undo toast stays long enough to be read and
 * reached, and its timer stops while the pointer or focus is on it (see
 * holdToast), so it does not vanish under a finger.
 */
const TOAST_MS: Record<Toast['kind'], number> = { error: 5000, undo: 20_000, notice: 8000 };
const toastTimers = new Map<Toast, ReturnType<typeof setTimeout>>();

function startTimer(toast: Toast): void {
  clearTimeout(toastTimers.get(toast));
  toastTimers.set(toast, setTimeout(() => dismissToast(toast), TOAST_MS[toast.kind]));
}

function showToast(toast: Toast): void {
  // A toast replaced by a newer one of its kind loses its timer too.
  for (const old of toasts.value) if (old.kind === toast.kind) dismissToast(old);
  toasts.value = [...toasts.value, toast];
  startTimer(toast);
}

/** Stop a toast's timer while the pointer is over it or focus is inside it. */
export function holdToast(toast: Toast): void {
  clearTimeout(toastTimers.get(toast));
  toastTimers.delete(toast);
}

/** Start a held toast's timer again, from the beginning; nothing for a toast already gone. */
export function releaseToast(toast: Toast): void {
  if (toasts.value.includes(toast)) startTimer(toast);
}

export function dismissToast(toast: Toast): void {
  clearTimeout(toastTimers.get(toast));
  toastTimers.delete(toast);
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

/** Drop the undo toast, for when another book or language makes it meaningless. */
export function dismissUndo(): void {
  for (const toast of toasts.value) if (toast.kind === 'undo') dismissToast(toast);
}

/** A message with a button, shown beside the toasts until the reader uses the button or dismisses it; no timer. */
export interface ActionToast {
  message: string;
  label: string;
  run: () => void;
}
export const actionToast = signal<ActionToast | null>(null);

// ─── Word analysers (see analysers.ts) ───────────────────────────────

export type AnalyserState = { kind: 'off' } | { kind: 'loading'; progress: number } | { kind: 'on' } | { kind: 'failed' };
/** What each language's analyser is doing; a language not listed is off. */
export const analyserStates = signal<Readonly<Record<string, AnalyserState>>>({});
/** Whether each language's analyser file is stored on this device; a language not listed is not, or not known yet. */
export const analyserDownloaded = signal<Readonly<Record<string, boolean>>>({});
/** How long an analyser's last start took: reading or downloading the file, then starting it, in ms. */
export interface AnalyserTiming {
  downloadMs: number;
  startMs: number;
  /** the file was already on the device */
  cached: boolean;
}
export const ANALYSER_TIMINGS_KEY = 'hilight-analyser-timings';

/** What is stored now, which another tab may have changed since this page read it. */
export function storedTimings(): Record<string, AnalyserTiming> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(ANALYSER_TIMINGS_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    const result: Record<string, AnalyserTiming> = {};
    for (const [code, value] of Object.entries(parsed)) {
      const t = value as Partial<AnalyserTiming> | null;
      if (t && Number.isFinite(t.downloadMs) && Number.isFinite(t.startMs) && typeof t.cached === 'boolean') {
        result[code] = { downloadMs: t.downloadMs as number, startMs: t.startMs as number, cached: t.cached };
      }
    }
    return result;
  } catch {
    return {};
  }
}
/** The last start of each language's analyser, kept across reloads. */
export const analyserTimes = signal<Readonly<Record<string, AnalyserTiming>>>(storedTimings());
/**
 * Languages whose analyser is switched off but whose memory the page still
 * holds, since only a reload frees it.
 */
export const analyserHeld = signal<Readonly<Record<string, boolean>>>({});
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
