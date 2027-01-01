/**
 * Listen: read a word or sentence aloud in the book's language, with the device's own voice or HiLight's built-in one
 * (built-in-voice.ts). HiLight's is used when the reader chose it in Settings, Reading, or when the device has no voice
 * of its own for the language (an online voice sends the text to its maker, so it does not count). The first time,
 * the built-in voice is a download the reader is asked about (voice-download.ts); said No to, Listen goes back to the
 * device's voice, if it has an online one.
 *
 * One thing is read at a time, whichever voice reads it: each press stops what was being read, and only the newest
 * press is read (Ane, 27 Dec 2026: two voices spoke over each other).
 */
import { computed, signal } from '@preact/signals';
import { dismissToast, language, languageName, showAnswer, showError, toasts, type Toast } from './state';
import { listenVoiceChoice, readsAloud } from '../sound/settings';
import { lightVisit } from './crash-guard';
import { canSpeak, letPageSpeak, listenVoice, speak as speakWithDevice, stopSpeaking, voicesListed, voicesToCome } from '../sound/speech';
import { thisDevice } from '../device-kind';
import { builtInVoice } from '../voice/voice-table';
import { sayAhead, soundOf, usesEarlierVoice, voiceDownloadMb, voiceStored } from '../voice/built-in-voice';
import { play, stopPlaying, unlockAudio } from '../voice/play-sound';
import { atStart, downloadVoice, nameOfVoiceInUse, offerNewerVoice, offerVoice, showVoiceDownload, voiceDownload, withdrawVoiceOffer } from './voice-download';

/** The language of the word a voice is being readied for; null when none is. */
const readying = signal<{ lang: string; fraction: null } | null>(null);

/** The language whose voice is being downloaded or readied, and how far the download has got (0 to 1); null when idle. */
export const voiceWorking = computed<{ lang: string; fraction: number | null } | null>(() => voiceDownload.value ?? readying.value);

/** Languages whose built-in voice the reader said No thanks to in this visit: the question is not asked again. */
const declined = new Set<string>();

/** What the reader last asked to hear: anything asked for before it is not read any more. */
interface Asked {
  text: string;
  lang: string;
}
let newest: Asked | null = null;

/** The message that the last word could not be read: it goes when the reader listens again. */
let failure: Toast | undefined;

/** Whether the device has a voice of its own (not an online one) for the language. */
const deviceHasVoice = (lang: string): boolean => canSpeak() && listenVoice(lang)?.localService === true;

/** Whether the device is known to have no voice for the language, its own or an online one. */
const hasNoDeviceVoice = (lang: string): boolean => voicesListed() && listenVoice(lang) === null;

/** Whether Listen can say anything in the language: with the device's voice, or a built-in one that can be downloaded. */
export const canListen = (lang: string): boolean => canSpeak() || builtInVoice(lang) !== null;

/** A new thing to read: what was being read stops. */
function ask(text: string, lang: string): Asked {
  stopSpeaking();
  stopPlaying();
  if (failure) dismissToast(failure);
  failure = undefined;
  newest = { text, lang };
  return newest;
}

/** Wait for `work` with Listen showing that it was pressed. */
async function whileReadying<T>(asked: Asked, work: Promise<T>): Promise<T> {
  readying.value = { lang: asked.lang, fraction: null };
  try {
    return await work;
  } finally {
    if (asked === newest) readying.value = null;
  }
}

/** Say why the word was not read, with Try again. */
function sayFailed(message: string, retry: () => void): void {
  showError(message, retry);
  failure = toasts.peek().find((toast) => toast.kind === 'error');
}

function readFailed(asked: Asked, error: unknown, retry: () => void): void {
  const { text, lang } = asked;
  console.error('[hilight] the built-in voice could not speak:', error);
  if (asked !== newest) return;
  const name = error instanceof Error ? error.name : '';
  // The voice was ended mid-way (out of memory, in iPhone Safari) or could not speak twice: the device's voice reads the word instead.
  if (!['DownloadError', 'NotAllowedError'].includes(name) && canSpeak() && listenVoice(lang) !== null) {
    speakWithDevice(text, lang);
    showAnswer(`${atStart(nameOfVoiceInUse(lang))} stopped working, so the word was read with the voice on your device.`);
    return;
  }
  sayFailed(error instanceof Error && name === 'DownloadError' ? error.message : `Could not read the word aloud with ${nameOfVoiceInUse(lang)}.`, retry);
}

async function sayOnce(asked: Asked): Promise<void> {
  const sound = await whileReadying(asked, soundOf(asked.text, asked.lang));
  if (asked === newest) await play(sound);
}

/** Failures that asking again at once does not help: no memory for the voice, no download, or no press to begin the sound in. */
const LASTING_FAILURES = new Set(['VoiceStopped', 'DownloadError', 'NotAllowedError']);

/** Read with HiLight's voice. A voice that fails starts anew when it is asked again (built-in-voice.ts), which Ane had to do by hand (30 Dec 2026). */
async function readWithBuiltIn(asked: Asked, pressed = true): Promise<void> {
  try {
    await sayOnce(asked).catch((error: unknown) => {
      if (asked !== newest || (error instanceof Error && LASTING_FAILURES.has(error.name))) throw error;
      console.warn('[hilight] the built-in voice is asked once more:', error);
      return sayOnce(asked);
    });
  } catch (error) {
    // The browser let no sound begin, as nothing had been pressed yet: a reader who did not ask for it is told nothing.
    if (!pressed && error instanceof Error && error.name === 'NotAllowedError') return;
    readFailed(asked, error, () => void listen(asked.text, asked.lang));
  }
}

/** Read with the device's voice; where it has none for the language, a reader who pressed Listen is told. */
function readWithDevice({ text, lang }: Asked, pressed: boolean): void {
  if (hasNoDeviceVoice(lang)) {
    if (pressed) showAnswer(`There is no ${languageName(lang)} voice on this device, so the word can't be read aloud.`, 'On most phones and computers, you can add voices in the device settings.');
    return;
  }
  speakWithDevice(text, lang);
}

let heldBackSaid = false;

/** Say once why the voice chosen in Settings does not read: after an unexpected close, a visit does without it (crash-guard.ts). */
function sayHeldBack(): void {
  if (!lightVisit.value || listenVoiceChoice.value !== 'hilight' || heldBackSaid) return;
  heldBackSaid = true;
  showAnswer('HiLight closed unexpectedly last time.', 'To use less memory, words are read with the voice on your device until the next time you open HiLight.');
}

/** Download the voice, then read what the reader last asked to hear in its language. */
async function downloadAndRead(asked: Asked): Promise<void> {
  const { lang } = asked;
  try {
    if (!(await downloadVoice(lang))) return;
  } catch (error) {
    readFailed(newest?.lang === lang ? newest : asked, error, () => void downloadAndRead(ask(asked.text, lang)));
    return;
  }
  // The browser named a voice of the device's only after the question: the reader said yes to this one, so it is the
  // one used, and Settings shows it chosen.
  if (deviceHasVoice(lang)) listenVoiceChoice.value = 'hilight';
  if (newest?.lang === lang) await readWithBuiltIn(newest);
}

function acceptDownload({ text, lang }: Asked): void {
  unlockAudio();
  void downloadAndRead(ask(text, lang));
}

function offerDownload(asked: Asked, mb: number): void {
  const { text, lang } = asked;
  offerVoice({
    lang,
    mb,
    deviceHasVoice: deviceHasVoice(lang),
    accepted: () => acceptDownload(asked),
    declined: () => {
      declined.add(lang);
      readWithDevice(ask(text, lang), false);
    },
  });
}

/** Read `text` aloud in `lang`; `pressed` when the reader pressed Listen for it, not only opened the word. */
async function read(text: string, lang: string, pressed: boolean): Promise<void> {
  const asked = ask(text, lang);
  const voice = builtInVoice(lang);
  const toCome = voicesToCome();
  if (toCome) {
    if (voice) unlockAudio();
    await whileReadying(asked, toCome);
    if (asked !== newest) return;
  }
  // A new press asks again where No thanks left Listen silent, on a device with no voice at all, and where the reader
  // has chosen the voice in Settings: the device's voice went on reading there, as if nothing had been chosen.
  if (pressed && (listenVoiceChoice.value === 'hilight' || listenVoice(lang) === null)) declined.delete(lang);
  if (voice === null || !usesBuiltIn(lang)) {
    readying.value = null;
    withdrawVoiceOffer();
    readWithDevice(asked, pressed);
    if (pressed && voice) sayHeldBack();
    return;
  }
  // The page's sound is readied within the reader's press: iOS needs that.
  unlockAudio();
  if (showVoiceDownload(lang)) return;
  const stored = await whileReadying(asked, voiceStored(lang));
  if (asked !== newest) return;
  if (!stored) return offerDownload(asked, voiceDownloadMb(voice));
  withdrawVoiceOffer();
  if (usesEarlierVoice(lang)) offerNewerVoice({ lang, mb: voiceDownloadMb(voice), accepted: () => acceptDownload(asked) });
  await readWithBuiltIn(asked, pressed);
}

/** Read `text` aloud in `lang`: the reader pressed Listen. */
export const listen = (text: string, lang: string): Promise<void> => read(text, lang, true);

/** Whether Listen reads the language with HiLight's voice, as things stand (the voice may still need its download). */
export function usesBuiltIn(lang: string): boolean {
  return builtInVoice(lang) !== null && !declined.has(lang) && !lightVisit.value && (listenVoiceChoice.value === 'hilight' || !deviceHasVoice(lang));
}

/** Make ready the sound of the words the reader will likely ask for next, the likeliest first, when HiLight's voice reads this language. */
export function listenAhead(texts: readonly string[], lang: string): void {
  if (usesBuiltIn(lang)) sayAhead(texts, lang);
}

/**
 * Read a word or a phrase just opened aloud, when the reader asked for that in Settings (Ane, 17 Dec, as in Vocab Tracker).
 * Otherwise its sound is made ready, so that a reader who then presses Listen does not wait for all of it.
 */
export function readOpenedAloud(text: string, lang: string): void {
  if (!readsAloud.peek()) return listenAhead([text], lang);
  // Called inside the press that opens it, before the rest of its work (actions.ts, openedByTap): a browser whose
  // speech throws costs the reader the sound only.
  read(text, lang, false).catch((error: unknown) => console.warn('[hilight] could not read aloud:', error));
}

/**
 * Ready the page's sound in the first press of the visit, for a reader who has words read aloud as they are opened:
 * Safari on an iPhone lets sound begin only in a press, and a finger that slides over a phrase is none, so a phrase
 * picked before any word was opened was not read (iPhone simulator, 27 Dec 2026). Before the first press of all,
 * nothing can be done: the reader can press Listen.
 */
export function readySoundInFirstPress(): void {
  if (!['iPhone', 'iPad'].includes(thisDevice())) return;
  const ready = () => {
    if (!readsAloud.peek()) return;
    removeEventListener('click', ready, true);
    letPageSpeak();
    if (usesBuiltIn(language.peek())) unlockAudio();
  };
  // On its way down: the book keeps some of its presses to itself.
  addEventListener('click', ready, true);
}
