/**
 * Why a phrase has no translation, in plain words (story PD3): this device needs a one-time download first, it has no
 * translator for the language, or it is offline. The line says it where the definition would be, with the one button
 * that can fix it; after saving, it adds what happens next.
 */
import { deviceHere, sendsCopies } from '../device-kind';
import { dictionaryAnsweredLately } from '../dictionary/lookup';
import { targetLanguage, translationSupport } from '../translate/translator';
import { deviceSaysOffline } from '../dictionary/network';

export type NoTranslation =
  /** `mb`: the real size for this pair of languages, when known (the browser's own download names none). */
  | { kind: 'download'; mb: number | null }
  | { kind: 'none' }
  | { kind: 'offline' };

/** Online, as the browser says, or as the dictionary's recent answer shows. */
const online = () => !deviceSaysOffline() || dictionaryAnsweredLately();

/** Whether this device can translate the book's language now ('ready'), and why not otherwise. */
export async function translationState(from: string): Promise<'ready' | NoTranslation> {
  const support = await translationSupport(from, targetLanguage(from)).catch(() => 'none' as const);
  if (support === 'ready') return 'ready';
  if (!online()) return { kind: 'offline' };
  if (support === 'none') return { kind: 'none' };
  return { kind: 'download', mb: typeof support === 'object' ? support.downloadMb : null };
}

/**
 * Where there is no translator: "on this iPhone" on a phone or tablet, named as everywhere else (device-kind.ts),
 * else "in this browser", since on a computer another browser may have one. It had its own guess from the screen's
 * size, so an iPhone read "Kept on this iPhone" and "no translator on this phone", and an iPad "in this browser".
 */
function noTranslatorWhere(): string {
  return sendsCopies() ? `on ${deviceHere()}` : 'in this browser';
}

/** A download's size in whole megabytes ("42 MB"), or nothing when it is not known. */
const size = (mb: number | null) => (mb ? ` (${Math.max(1, Math.round(mb))} MB)` : '');

/** The line's words for a reason, after "There is no definition yet, because". */
export function reasonText(reason: NoTranslation, languageName: string): string {
  if (reason.kind === 'download') return `offline translation for ${languageName} needs a download${size(reason.mb)}`;
  if (reason.kind === 'offline') return 'you are offline';
  return `there is no translator for ${languageName} ${noTranslatorWhere()}`;
}

/**
 * The small panel's line (PD3), short enough for one line beside Ignore on a 375 px phone ("Download needed (42 MB)"):
 * the panel does not grow, and the whole line is in the whole panel.
 */
export function shortLine(reason: NoTranslation, languageName: string, saved = false): string {
  if (reason.kind === 'download') return `Download needed${size(reason.mb)}`;
  // Only a saved phrase is kept to be filled in later; an unsaved one is gone once its panel closes (promise A-003).
  if (reason.kind === 'offline') return saved ? 'Added when you are online' : 'You are offline';
  return `No translator for ${languageName}`;
}

/** The whole line (PD3): why, and, for a saved phrase, what happens next. */
export function noTranslationLine(reason: NoTranslation, languageName: string, saved: boolean): string {
  const why = `There is no definition yet, because ${reasonText(reason, languageName)}.`;
  if (reason.kind === 'offline' && saved) return `${why} HiLight adds it when you are back online.`;
  if (reason.kind === 'download' && saved) return `${why} HiLight adds it after the download.`;
  return why;
}

/** Get it found nothing at all (PD6): neither the dictionary nor a translator for the language here. */
export function nothingFoundLine(languageName: string): string {
  const where = noTranslatorWhere();
  return `This is not in the dictionary, and there is no translator for ${languageName} ${where}.`;
}
