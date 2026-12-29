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
  /** The translator answered, but not in the reader's language (NotTranslatedError). */
  | { kind: 'not-translated' }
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

/** A download's size in whole megabytes ("42 MB"). */
const megabytes = (mb: number) => `${Math.max(1, Math.round(mb))} MB`;

/** Why no definition can be made here now, as the end of a sentence. */
function whyNone(kind: Exclude<NoTranslation['kind'], 'download'>, languageName: string): string {
  if (kind === 'offline') return 'you are offline';
  if (kind === 'not-translated') return 'this phrase could not be translated on this device';
  return `there is no translator for ${languageName} ${noTranslatorWhere()}`;
}

/** That there is no definition yet, and why, or what to download to get one: in the whole panel, in lists and on cards. */
export function noDefinitionYet(reason: NoTranslation, languageName: string): string {
  if (reason.kind === 'download') return `There is no definition yet. To get one, download offline translation for ${languageName}${reason.mb ? ` (${megabytes(reason.mb)})` : ''}.`;
  return `There is no definition yet, because ${whyNone(reason.kind, languageName)}.`;
}

/**
 * The small panel's line (PD3), short enough for one line beside Download and Ignore on a 375 px phone: the panel does
 * not grow, and the whole line is in the whole panel. It names what the button downloads ("Offline translation, 42 MB"):
 * "Download needed (42 MB)" did not tell 3 of 4 simulated readers what would be downloaded (28 Dec 2026).
 */
export function shortLine(reason: NoTranslation, languageName: string, saved = false): string {
  if (reason.kind === 'download') return `Offline translation${reason.mb ? `, ${megabytes(reason.mb)}` : ''}`;
  // Only a saved phrase is kept to be filled in later; an unsaved one is gone once its panel closes (promise A-003).
  if (reason.kind === 'offline') return saved ? 'Added when you are online' : 'You are offline';
  return reason.kind === 'not-translated' ? 'No definition found' : `No translator for ${languageName}`;
}

/** The whole line (PD3): why, and, for a saved phrase, what happens next. */
export function noTranslationLine(reason: NoTranslation, languageName: string, saved: boolean): string {
  const why = noDefinitionYet(reason, languageName);
  if (reason.kind === 'offline' && saved) return `${why} HiLight adds it when you are back online.`;
  if (reason.kind === 'download' && saved) return `${why} HiLight adds it after the download.`;
  return why;
}

/** Get it found nothing at all (PD6): neither the dictionary nor a translator for the language here. */
export function nothingFoundLine(languageName: string): string {
  const where = noTranslatorWhere();
  return `This is not in the dictionary, and there is no translator for ${languageName} ${where}.`;
}
