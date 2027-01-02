/**
 * The offer of the sentence translation for better definitions (Ane, 11 Dec). With the translation on this device, the
 * word panel picks the definition that fits the sentence ("går" in "Én elefant går for å drikke vann" is gå, to walk,
 * not "yesterday"; sentence-help.ts). A reader who has not downloaded it never gets that help and does not know it
 * exists.
 *
 * So the first time a word is looked up in a language whose translation needs a download, the next chapter end asks
 * once, as every request does (requests.ts, story MA6): "Download the Norwegian translation?", with Download and Not
 * now. Download fetches it at the card and says there when it is done. Answered either way, it never asks again for
 * that language, wherever the answer was given: under a sentence too (downloadAccepted, downloadDeclined). A place that
 * translates without being asked, as Sort's card does, follows the same answer (downloadUnasked).
 */
import { fillInAfterDownload } from '../phrases/fill-in';
import { readStored, writeStored } from '../storage';
import { TranslationDownloadError, targetLanguage, translate, translationSupport, type TranslationSupport } from '../translate/translator';
import { percentText } from '../percent';
import { ask, isWaiting, withdraw, type RequestAnswerAt } from './requests';
import { languageName, sayErrorInPlace, sayInPlace } from './state';

export const TRANSLATION_INVITE_KEY = 'hilight-translation-invite';
const ID = 'translation';

type Answer = 'yes' | 'no';

/**
 * What the reader answered for each language already asked about on this device: never asked again at a chapter end. Until
 * 29 Dec 2026 only the languages were kept, as a list: those read as a no, so that a no is always kept to.
 */
function answers(): Record<string, Answer> {
  try {
    const stored = JSON.parse(readStored(TRANSLATION_INVITE_KEY) ?? '{}') as string[] | Record<string, Answer>;
    return Array.isArray(stored) ? Object.fromEntries(stored.map((code) => [code, 'no'])) : stored;
  } catch {
    return {};
  }
}

function keepAnswer(language: string, answer: Answer): void {
  writeStored(TRANSLATION_INVITE_KEY, JSON.stringify({ ...answers(), [language]: answer }));
  withdraw(ID);
}

/**
 * The reader downloads the translation of `language`, here or under a sentence: it is not offered to them again. Until
 * 28 Dec 2026 the offer waited until the next word was looked up, and the chapter end asked for a download just accepted.
 */
export function downloadAccepted(language: string): void {
  acceptedNow.add(language);
  keepAnswer(language, 'yes');
}

/** The reader said No thanks under a sentence: only their own press brings the offer again (Translate the sentence). */
export function downloadDeclined(language: string): void {
  keepAnswer(language, 'no');
}

/** The languages whose download the reader accepted in this visit: it may be on its way still. */
const acceptedNow = new Set<string>();

/**
 * What a translation nobody pressed for does when it needs a download: offers it with a button, goes on with one accepted,
 * and is left out after No thanks. One accepted in an earlier visit, and not here now, was cut off or deleted in Settings since:
 * it is offered again, as many MB are never fetched without a press. Sort's card offered it again at every definition (8 of 8 simulated readers, 28 Dec 2026).
 */
export function downloadUnasked(language: string): 'offer' | 'start' | 'leave out' {
  if (acceptedNow.has(language)) return 'start';
  return answers()[language] === 'no' ? 'leave out' : 'offer';
}

/** Whether the translation for this language is one a download away: the on-device files, or the browser's own. */
function needsDownload(support: TranslationSupport): support is 'download' | { kind: 'ask'; downloadMb: number; memoryMb: number } {
  return support === 'download' || typeof support === 'object';
}

export function inviteMessage(language: string): string {
  return `Download offline translation for ${languageName(language)}?`;
}

export function inviteDetail(support: 'download' | { downloadMb: number }): string {
  const size = typeof support === 'object' ? ` The download is ${support.downloadMb} MB.` : '';
  return `HiLight then picks the definition that fits the sentence each word is in.${size}`;
}

/**
 * A word of `language` was looked up: ask at the next chapter end when its translation needs a download and this
 * language was never asked about; take the ask back when the translation is on this device now.
 */
export async function wordLookedUp(language: string): Promise<void> {
  const waiting = isWaiting(ID);
  if (!waiting && language in answers()) return;
  const support = await translationSupport(language, targetLanguage(language)).catch((): TranslationSupport => 'none');
  if (!needsDownload(support)) {
    if (waiting) withdraw(ID);
    return;
  }
  if (waiting || language in answers()) return;
  ask({
    id: ID,
    message: inviteMessage(language),
    detail: inviteDetail(support),
    label: 'Download',
    run: (at) => {
      downloadAccepted(language);
      void download(language, at);
    },
    dismissed: () => downloadDeclined(language),
    atRisk: false,
  });
}

/** Fetch the translation, saying at the card how far it got and when it is done. */
async function download(language: string, at?: RequestAnswerAt): Promise<void> {
  const name = languageName(language);
  const say = (message: string) => at && sayInPlace(at.place, at.key, message);
  say(`Downloading offline translation for ${name}…`);
  let shown = -1;
  try {
    // Translating one short text fetches the files; the browser's own translator downloads its pair the same way.
    await translate('1', language, targetLanguage(language), (progress) => {
      const quarter = Math.floor(progress * 4);
      if (progress < 1 && quarter > shown) {
        shown = quarter;
        say(`Downloading offline translation for ${name}: ${percentText(progress)}`);
      }
    });
    say(`Offline translation for ${name} is downloaded. HiLight now picks the definition that fits the sentence each word is in.`);
    // Saved phrases waiting for a translation get one too, as after a download from a phrase's sheet (PD5).
    void fillInAfterDownload(language).catch(() => {});
  } catch (error) {
    console.error('[hilight] translation download failed:', error);
    const message = error instanceof TranslationDownloadError ? error.message : `Could not download offline translation for ${name}.`;
    // Try again fetches only what is missing: files that arrived whole were kept (downloads/file-store.ts).
    if (at) sayErrorInPlace(at.place, at.key, message, () => void download(language, at));
  }
}
