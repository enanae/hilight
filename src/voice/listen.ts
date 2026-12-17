/**
 * Listen: read a word or sentence aloud in the book's language, with the device's own voice or HiLight's built-in one
 * (built-in-voice.ts). HiLight's is used when the reader chose it in Settings, Reading, or when the device has no voice
 * of its own for the language (an online voice sends the text to its maker, so it does not count). The first time,
 * the built-in voice is a download the reader is asked about; said No to, Listen goes back to the device's voice, if
 * it has an online one.
 */
import { signal } from '@preact/signals';
import { actionToast, languageName, showError } from '../app/state';
import { listenVoiceChoice, readsAloud } from '../sound/settings';
import { canSpeak, listenVoice, speak as speakWithDevice } from '../sound/speech';
import { builtInVoice } from './voice-table';
import { play, sayAhead, soundOf, unlockAudio, voiceDownloadMb, voiceStored } from './built-in-voice';

/** The language whose voice is being downloaded or is speaking, and how far the download has got (0 to 1); null when idle. */
export const voiceWorking = signal<{ lang: string; fraction: number | null } | null>(null);

/** Languages whose built-in voice the reader said No thanks to in this visit: the question is not asked again. */
const declined = new Set<string>();

/** Whether the device has a voice of its own (not an online one) for the language. */
function deviceVoiceFor(lang: string): SpeechSynthesisVoice | null {
  const voice = canSpeak() ? listenVoice(lang) : null;
  return voice?.localService ? voice : null;
}

/** Whether Listen can say anything in the language: with the device's voice, or a built-in one that can be downloaded. */
export const canListen = (lang: string): boolean => canSpeak() || builtInVoice(lang) !== null;

async function speakWithBuiltIn(text: string, lang: string): Promise<void> {
  voiceWorking.value = { lang, fraction: null };
  try {
    const sound = await soundOf(text, lang, (fraction) => (voiceWorking.value = { lang, fraction }));
    await play(sound);
  } catch (error) {
    console.error('[hilight] the built-in voice could not speak:', error);
    showError(error instanceof Error && error.name === 'DownloadError' ? error.message : `Could not read the word aloud with HiLight's ${languageName(lang)} voice.`, () => void listen(text, lang));
  } finally {
    voiceWorking.value = null;
  }
}

/** Ask once before the first download of the language's voice. */
function offerDownload(text: string, lang: string, mb: number): void {
  const name = languageName(lang);
  const hasDevice = deviceVoiceFor(lang) !== null;
  actionToast.value = {
    message: hasDevice ? `To use HiLight's ${name} voice, download it once.` : `This device has no ${name} voice. HiLight has one you can download.`,
    detail: `${mb} MB. It stays on this device and works offline.`,
    label: 'Download',
    run: () => void speakWithBuiltIn(text, lang),
    dismissed: () => {
      declined.add(lang);
      speakWithDevice(text, lang);
    },
  };
}

/** Read `text` aloud in `lang`. Called from the reader's press: the page's sound is readied at once (iOS needs that). */
export async function listen(text: string, lang: string): Promise<void> {
  const voice = builtInVoice(lang);
  if (voice === null || !usesBuiltIn(lang)) {
    speakWithDevice(text, lang);
    return;
  }
  unlockAudio();
  if (await voiceStored(lang)) await speakWithBuiltIn(text, lang);
  else offerDownload(text, lang, voiceDownloadMb(voice));
}

/** Whether Listen reads the language with HiLight's voice, as things stand (the voice may still need its download). */
export function usesBuiltIn(lang: string): boolean {
  return builtInVoice(lang) !== null && !declined.has(lang) && (listenVoiceChoice.value === 'hilight' || deviceVoiceFor(lang) === null);
}

/** Make ready the sound of the words the reader will likely open next, when HiLight's voice reads this language. */
export function listenAhead(texts: readonly string[], lang: string): void {
  if (usesBuiltIn(lang)) sayAhead(texts, lang);
}

/** Read a word just opened aloud, when the reader asked for that in Settings (Ane, 17 Dec, as in Vocab Tracker). */
export function readOpenedAloud(text: string, lang: string): void {
  if (!readsAloud.peek()) return;
  // Called inside the tap that opens the word, before the rest of its work (actions.ts, openedByTap): a browser whose
  // speech throws costs the reader the sound only.
  listen(text, lang).catch((error: unknown) => console.warn('[hilight] could not read the word aloud:', error));
}
