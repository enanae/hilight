/**
 * Reading a word or phrase aloud with the browser's own voices (Listen, when HiLight's own voice is not
 * used: see voice/listen.ts).
 */
import { primaryLanguage } from '../text/word-key';

/** Whether this browser can read a word aloud. */
export const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';

/**
 * The voice that reads a language aloud: one on this device when there is one, since an online voice (Chrome's
 * "Google" voices on a computer) sends the text to its maker. Settings, Data, "Downloads" says which kind is used.
 * Null when the browser has no voice for the language, or has not listed its voices yet.
 */
export function listenVoice(lang: string, voices: readonly SpeechSynthesisVoice[] = canSpeak() ? window.speechSynthesis.getVoices() : []): SpeechSynthesisVoice | null {
  const code = primaryLanguage(lang);
  const matching = voices.filter((voice) => primaryLanguage(voice.lang) === code);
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

