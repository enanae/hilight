/**
 * Why a phrase has no translation, in plain words (story PD3): this device needs a one-time download first, it has no
 * translator for the language, or it is offline. The line says it where the definition would be, with the one button
 * that can fix it; after saving, it adds what happens next.
 */
import { dictionaryAnsweredLately } from '../dictionary/lookup';
import { targetLanguage, translationSupport } from '../translate/translator';

export type NoTranslation =
  /** `mb`: the real size for this pair of languages, when known (the browser's own download names none). */
  | { kind: 'download'; mb: number | null }
  | { kind: 'none' }
  | { kind: 'offline' };

/** Online, as the browser says, or as the dictionary's recent answer shows. */
const online = () => typeof navigator === 'undefined' || navigator.onLine !== false || dictionaryAnsweredLately();

/** Whether this device can translate the book's language now ('ready'), and why not otherwise. */
export async function translationState(from: string): Promise<'ready' | NoTranslation> {
  const support = await translationSupport(from, targetLanguage(from)).catch(() => 'none' as const);
  if (support === 'ready') return 'ready';
  if (!online()) return { kind: 'offline' };
  if (support === 'none') return { kind: 'none' };
  return { kind: 'download', mb: typeof support === 'object' ? support.downloadMb : null };
}

/** "this phone" on a phone, else "this browser": what has no translator. */
function thisDevice(): string {
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const narrow = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 600;
  return touch && narrow ? 'this phone' : 'this browser';
}

/** A download's size in whole megabytes ("42 MB"), or nothing when it is not known. */
const size = (mb: number | null) => (mb ? ` (${Math.max(1, Math.round(mb))} MB)` : '');

/** The line's words for a reason, after "No translation yet:". */
export function reasonText(reason: NoTranslation, languageName: string): string {
  if (reason.kind === 'download') return `download needed${size(reason.mb)}`;
  if (reason.kind === 'offline') return 'you are offline';
  return `no translator for ${languageName} ${thisDevice() === 'this phone' ? 'on this phone' : 'in this browser'}`;
}

/**
 * The small panel's line (PD3), short enough for one line beside Ignore on a 375 px phone ("Download needed (42 MB)"):
 * the panel does not grow, and the whole line is in the whole panel.
 */
export function shortLine(reason: NoTranslation, languageName: string): string {
  if (reason.kind === 'download') return `Download needed${size(reason.mb)}`;
  if (reason.kind === 'offline') return 'Offline: added when online';
  return `No translator for ${languageName}`;
}

/** The whole line (PD3): why, and, for a saved phrase, what happens next. */
export function noTranslationLine(reason: NoTranslation, languageName: string, saved: boolean): string {
  const why = `No translation yet: ${reasonText(reason, languageName)}.`;
  if (reason.kind === 'offline') return `${why} It is added when you are back online.`;
  if (reason.kind === 'download' && saved) return `${why} It is added after the download.`;
  return why;
}

/** Get it found nothing at all (PD6): neither the dictionary nor a translator for the language here. */
export function nothingFoundLine(languageName: string): string {
  const where = thisDevice() === 'this phone' ? 'on this phone' : 'in this browser';
  return `Not in the dictionary, and no translator for ${languageName} ${where}.`;
}
