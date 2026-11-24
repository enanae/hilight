/**
 * What the interface shows, as signals. Components read these; the
 * operations that change several of them at once are in actions.ts.
 */
import { computed, effect, signal } from '@preact/signals';
import type { LookupResult } from '../types';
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

// ─── What is open ────────────────────────────────────────────────────

/** The side panels exclude each other. */
export const panel = signal<'toc' | 'vocab' | null>(null);
export const modal = signal<'settings' | 'help' | null>(null);
/** Focus mode hides the header and toolbar. */
export const focusMode = signal(false);
export const referenceOpen = signal(false);

export function togglePanel(which: 'toc' | 'vocab'): void {
  panel.value = panel.value === which ? null : which;
}

// ─── Definition popup ────────────────────────────────────────────────

export interface DefinitionPopup {
  word: string;
  /** Where the word is on screen; the popup is placed next to it. */
  anchor: DOMRect;
  /** Null while the lookup is running. */
  result: LookupResult | null;
}
export const definition = signal<DefinitionPopup | null>(null);

// ─── Toasts ──────────────────────────────────────────────────────────

export interface Toast {
  kind: 'error' | 'undo';
  message: string;
  undo?: () => Promise<unknown>;
}
/** At most one toast of each kind is shown. */
export const toasts = signal<Toast[]>([]);

const TOAST_MS = { error: 5000, undo: 6000 };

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

export function showUndo(message: string, undo: () => Promise<unknown>): void {
  showToast({ kind: 'undo', message, undo });
}

// ─── Vocabulary, made reactive ───────────────────────────────────────

/** Changes whenever saved words change or a language finishes loading; read it to re-render on vocabulary changes. */
export const vocabularyVersion = signal(0);
vocabulary.subscribe(() => vocabularyVersion.value++);

/** How many words are saved for the current language. */
export const savedCount = computed(() => {
  vocabularyVersion.value;
  return vocabulary.saved(language.value).length;
});
