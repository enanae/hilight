/**
 * Listen: read a word or sentence aloud in the book's language, with the device's own voice or HiLight's built-in one
 * (built-in-voice.ts). HiLight's is used when the reader chose it in Settings, Reading, or when the device has no voice
 * of its own for the language (an online voice sends the text to its maker, so it does not count). The first time,
 * the built-in voice is a download the reader is asked about; said No to, Listen goes back to the device's voice, if
 * it has an online one.
 */
import { signal } from '@preact/signals';
import { actionToast, languageName, showError, showNotice } from './state';
import { listenVoiceChoice, readsAloud } from '../sound/settings';
import { lightVisit } from './crash-guard';
import { canSpeak, listenVoice, speak as speakWithDevice } from '../sound/speech';
import { builtInVoice, voiceName } from '../voice/voice-table';
import { play, sayAhead, soundOf, stopVoiceDownload, unlockAudio, voiceDownloadMb, voiceStored } from '../voice/built-in-voice';
import type { DownloadBytes } from '../downloads/file-store';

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

/** "The Supertonic Korean voice", to begin a sentence. */
const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "the Supertonic Korean voice". */
const voiceNameOf = (lang: string): string => voiceName(lang, languageName(lang)) ?? `the ${languageName(lang)} voice`;

/** Percent in steps of five, so that the message changes every few seconds rather than many times a second. */
const roughPercent = (bytes: DownloadBytes): number => Math.floor((bytes.received / Math.max(1, bytes.total)) * 20) * 5;

/**
 * While the voice downloads, a message says how far it has got, and that this happens only once (Ane, 18 Dec 2026: a
 * long first wait is fine when the reader sees progress, why it takes long and that next time is quicker). Stop ends the
 * download; × only puts the message away, and the Listen button goes on filling.
 */
function showDownload(lang: string, id: string, bytes: DownloadBytes, stopped: { now: boolean }): void {
  const shown = actionToast.value;
  if (shown !== null && shown.id !== id) return;
  if (stopped.now || hiddenDownloads.has(id)) return;
  // Downloaded: the message goes, and the Listen button shows the voice getting ready, as it does every time it starts.
  if (bytes.received >= bytes.total) {
    if (shown !== null) actionToast.value = null;
    return;
  }
  // No colon: the message line reads "word: state" as a word and its level (message-words.ts).
  const message = `Downloading ${voiceNameOf(lang)} (${roughPercent(bytes)}%)`;
  if (shown?.message === message) return;
  actionToast.value = {
    id,
    message,
    detail: 'You download it only once, and it is kept on this device.',
    label: 'Stop',
    run: () => {
      stopped.now = true;
      stopVoiceDownload();
    },
    dismissed: () => hiddenDownloads.add(id),
  };
}

/** Downloads whose message the reader put away with ×. */
const hiddenDownloads = new Set<string>();

async function speakWithBuiltIn(text: string, lang: string): Promise<void> {
  voiceWorking.value = { lang, fraction: null };
  const id = `voice-download-${lang}-${Date.now()}`;
  const stopped = { now: false };
  try {
    const sound = await soundOf(text, lang, (fraction, bytes) => {
      voiceWorking.value = { lang, fraction };
      if (bytes) showDownload(lang, id, bytes, stopped);
    });
    await play(sound);
  } catch (error) {
    if (stopped.now) return;
    console.error('[hilight] the built-in voice could not speak:', error);
    // The voice was ended mid-way (out of memory, in iPhone Safari): the device's voice reads the word instead.
    if (error instanceof Error && error.name === 'VoiceStopped' && canSpeak()) {
      speakWithDevice(text, lang);
      showNotice(`${capitalised(voiceNameOf(lang))} stopped working, so the word was read with the voice on your device.`);
      return;
    }
    showError(error instanceof Error && error.name === 'DownloadError' ? error.message : `Could not read the word aloud with ${voiceNameOf(lang)}.`, () => void listen(text, lang));
  } finally {
    voiceWorking.value = null;
    if (actionToast.peek()?.id === id) actionToast.value = null;
    hiddenDownloads.delete(id);
  }
}

/** Ask once before the first download of the language's voice. */
function offerDownload(text: string, lang: string, mb: number): void {
  const name = languageName(lang);
  const hasDevice = deviceVoiceFor(lang) !== null;
  actionToast.value = {
    message: hasDevice ? `To use ${voiceNameOf(lang)}, download it once.` : `This device has no ${name} voice. You can download ${voiceNameOf(lang)}.`,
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
  // Listen shows that it was pressed before the device is asked whether it has the voice, which can take a moment.
  const asking = { lang, fraction: null };
  voiceWorking.value ??= asking;
  const stored = await voiceStored(lang).finally(() => {
    if (voiceWorking.peek() === asking) voiceWorking.value = null;
  });
  if (stored) await speakWithBuiltIn(text, lang);
  else offerDownload(text, lang, voiceDownloadMb(voice));
}

/** Whether Listen reads the language with HiLight's voice, as things stand (the voice may still need its download). */
export function usesBuiltIn(lang: string): boolean {
  return builtInVoice(lang) !== null && !declined.has(lang) && !lightVisit.value && (listenVoiceChoice.value === 'hilight' || deviceVoiceFor(lang) === null);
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
