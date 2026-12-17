/**
 * Reading a word or phrase aloud with the browser's own voices (Listen, and Settings → Reading's "Read words aloud when you
 * open them").
 */
import { readsAloud } from './settings';

/** Whether this browser can read a word aloud. */
export const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';

/**
 * The voice that reads a language aloud: one on this device when there is one, since an online voice (Chrome's
 * "Google" voices on a computer) sends the text to its maker. Settings, Data, "Downloads" says which kind is used.
 * Null when the browser has no voice for the language, or has not listed its voices yet.
 */
export function listenVoice(lang: string, voices: readonly SpeechSynthesisVoice[] = canSpeak() ? window.speechSynthesis.getVoices() : []): SpeechSynthesisVoice | null {
  const code = lang.toLowerCase().split('-')[0]!;
  const matching = voices.filter((voice) => voice.lang.toLowerCase().replace('_', '-').split('-')[0] === code);
  return matching.find((voice) => voice.localService && voice.default) ?? matching.find((voice) => voice.localService) ?? matching.find((voice) => voice.default) ?? matching[0] ?? null;
}

/** Read the word aloud in its language, stopping anything read before. */
export function speak(text: string, lang: string): void {
  if (!canSpeak()) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  const voice = listenVoice(lang);
  if (voice) utterance.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

/** Read a word just opened aloud, when the reader asked for that in Settings (Ane, 17 Dec, as in Vocab Tracker). */
export function readOpenedAloud(text: string, lang: string): void {
  if (!readsAloud.peek()) return;
  // Called inside the tap that opens the word, before the rest of its work (actions.ts, openedByTap): a browser whose
  // speech throws costs the reader the sound only.
  try {
    speak(text, lang);
  } catch (error) {
    console.warn('[hilight] could not read the word aloud:', error);
  }
}
