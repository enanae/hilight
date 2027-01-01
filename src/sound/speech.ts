/**
 * Reading a word or phrase aloud with the browser's own voices (Listen, when HiLight's own voice is not
 * used: see app/listen.ts).
 */
import { primaryLanguage } from '../text/word-key';

/** Whether this browser can read a word aloud. */
export const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';

const deviceVoices = (): readonly SpeechSynthesisVoice[] => (canSpeak() ? window.speechSynthesis.getVoices() : []);

/** Whether the browser has named the device's voices: Chrome answers the first question of a page with an empty list. */
export const voicesListed = (): boolean => deviceVoices().length > 0;

/** The longest to wait for the browser's list; one that has no voices at all never sends it. */
const LIST_WAIT_MS = 1000;
let waitedForList = false;

/**
 * The wait for the browser's list of voices, or null when there is nothing to wait for. Taken for the whole list, the
 * empty one made HiLight say that a Mac with an Arabic voice had none, and offer a download (Ane, 27 Dec 2026).
 */
export function voicesToCome(): Promise<void> | null {
  if (!canSpeak() || waitedForList || voicesListed()) return null;
  const speech = window.speechSynthesis;
  return new Promise((resolve) => {
    const listed = () => {
      if (!voicesListed()) return;
      done();
    };
    const done = () => {
      clearTimeout(timer);
      speech.removeEventListener?.('voiceschanged', listed);
      waitedForList = true;
      resolve();
    };
    const timer = setTimeout(done, LIST_WAIT_MS);
    speech.addEventListener?.('voiceschanged', listed);
  });
}

/**
 * The Mac's and iPhone's voices that sound like a machine or are made for fun, listed among the others and, in Chrome,
 * before them: "Eddy" read Spanish, Finnish, Japanese, Korean and Chinese on a Mac that has Mónica, Satu, Kyoko, Yuna and
 * Tingting (27 Dec 2026). Each is named with its language in brackets, or by its address in Safari.
 */
const MACHINE_VOICES = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b|^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Fred|Good News|Jester|Junior|Kathy|Organ|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox)$/;
const MACHINE_ADDRESSES = /com\.apple\.(eloquence|speech\.synthesis\.voice)\./;
const soundsNatural = ({ name, voiceURI }: SpeechSynthesisVoice): boolean => !MACHINE_VOICES.test(name) && !MACHINE_ADDRESSES.test(voiceURI);

/** Better recordings of the same voice, which the reader downloaded in the device's settings. */
const soundsBetter = ({ name, voiceURI }: SpeechSynthesisVoice): boolean => /\b(enhanced|premium)\b/i.test(`${name} ${voiceURI}`);

/** The region of a language tag, or the one where most of its readers live: FR for "fr", TW for "zh-TW". */
function regionOf(tag: string): string | undefined {
  try {
    return new Intl.Locale(tag.replaceAll('_', '-')).maximize().region;
  } catch {
    return undefined;
  }
}

/**
 * The voice that reads a language aloud: one on this device when there is one, since an online voice (Chrome's
 * "Google" voices on a computer) sends the text to its maker. Settings, Data, "Downloads" says which kind is used.
 * Among those, a natural voice first, then the device's default, then one of the language's own region, then a better
 * recording. Null when the browser has no voice for the language, or has not listed its voices yet.
 */
export function listenVoice(lang: string, voices: readonly SpeechSynthesisVoice[] = deviceVoices()): SpeechSynthesisVoice | null {
  const code = primaryLanguage(lang);
  const region = regionOf(lang);
  const better = [(voice: SpeechSynthesisVoice) => voice.localService, soundsNatural, (voice: SpeechSynthesisVoice) => voice.default, (voice: SpeechSynthesisVoice) => regionOf(voice.lang) === region, soundsBetter];
  return voices.filter((voice) => primaryLanguage(voice.lang) === code).reduce<SpeechSynthesisVoice | null>((best, voice) => (best === null || isBetter(voice, best, better) ? voice : best), null);
}

/** Whether `voice` wins over `other` on the first of the tests that tells them apart. */
function isBetter(voice: SpeechSynthesisVoice, other: SpeechSynthesisVoice, tests: readonly ((voice: SpeechSynthesisVoice) => boolean)[]): boolean {
  const telling = tests.find((test) => test(voice) !== test(other));
  return telling !== undefined && telling(voice);
}

/** Stop what the device's voice is reading. */
export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}

/** Say nothing, within a press: from then on, Safari on an iPhone lets the page speak outside of one too. */
export function letPageSpeak(): void {
  if (!canSpeak()) return;
  const { speechSynthesis } = window;
  if (!speechSynthesis.speaking && !speechSynthesis.pending) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
}

/** Read the word aloud in its language, stopping anything read before. */
export function speak(text: string, lang: string): void {
  if (!canSpeak()) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  const voice = listenVoice(lang);
  if (voice) utterance.voice = voice;
  stopSpeaking();
  window.speechSynthesis.speak(utterance);
}
