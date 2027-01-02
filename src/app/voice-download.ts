/**
 * Downloading a language's built-in voice, and the messages about it: the question before the first download, how far
 * the download has got, and that the voice is ready. Each answers the reader's own press, so it comes up at once
 * (toasts.ts, `answers`). What is read aloud, and with which voice, is decided in listen.ts.
 */
import { signal } from '@preact/signals';
import type { DownloadBytes } from '../downloads/file-store';
import { readyVoice, stopVoiceDownload, voiceInUse } from '../voice/built-in-voice';
import { deviceSaysOffline } from '../dictionary/network';
import { keptSetting } from '../kept-setting';
import { voiceName } from '../voice/voice-table';
import { actionToast, languageName, showAnswer } from './state';

/** The language whose voice is being downloaded, and how far the download has got (0 to 1); null when none is. */
export const voiceDownload = signal<{ lang: string; fraction: number } | null>(null);

/** "the Supertonic Korean voice". */
export const voiceNameOf = (lang: string): string => voiceName(lang, languageName(lang)) ?? `the ${languageName(lang)} voice`;

/** The name of the voice that reads the language now: Piper, for a reader who has not downloaded a newer one. */
export const nameOfVoiceInUse = (lang: string): string => voiceName(lang, languageName(lang), voiceInUse(lang)) ?? voiceNameOf(lang);

/** "The Supertonic Korean voice", to begin a sentence. */
export const voiceNameFirst = (lang: string): string => atStart(voiceNameOf(lang));

export const atStart = (name: string): string => name.replace(/^t/, 'T');

const OFFER = 'voice-offer';

export interface VoiceOffer {
  lang: string;
  mb: number;
  /** The device has a voice of its own for the language: the reader chose the other one in Settings. */
  deviceHasVoice: boolean;
  accepted: () => void;
  declined: () => void;
}

/** Ask before the first download of the language's voice. */
export function offerVoice({ lang, mb, deviceHasVoice, accepted, declined }: VoiceOffer): void {
  actionToast.value = {
    id: `${OFFER}-${lang}`,
    message: deviceHasVoice ? `To use ${voiceNameOf(lang)}, download it once.` : `There is no ${languageName(lang)} voice on this device. You can download ${voiceNameOf(lang)}.`,
    detail: `${mb} MB. It stays on this device and works offline.`,
    label: 'Download',
    answers: true,
    run: accepted,
    dismissed: declined,
  };
}

/** The languages whose earlier voice the reader chose to keep, kept on this device: they are not asked about the newer one again. */
const KEPT_VOICES_KEY = 'hilight-kept-voices';
const keptVoices = keptSetting<string[]>(KEPT_VOICES_KEY, { read: (stored) => (stored ?? '').split(',').filter(Boolean), write: (langs) => langs.join(','), first: '' });
/** Languages whose newer voice was offered in this visit, whatever the reader did with the message. */
const offeredNewer = new Set<string>();

/**
 * Offer the language's newer voice to a reader whose earlier one goes on reading: at most once a visit, never again after
 * a no, and not offline, where it could not be downloaded.
 */
export function offerNewerVoice({ lang, mb, accepted }: Pick<VoiceOffer, 'lang' | 'mb' | 'accepted'>): void {
  if (offeredNewer.has(lang) || keptVoices.value.includes(lang) || deviceSaysOffline()) return;
  offeredNewer.add(lang);
  actionToast.value = {
    id: `${OFFER}-${lang}`,
    message: `${voiceNameFirst(lang)} is easier to understand than ${nameOfVoiceInUse(lang)} you have now.`,
    detail: `${mb} MB. It stays on this device and works offline.`,
    label: 'Download',
    answers: true,
    run: accepted,
    dismissed: () => (keptVoices.value = [...keptVoices.value, lang]),
  };
}

/** The reader chose the downloaded voice in Settings: the newer one may be offered again. */
export function offerNewerVoiceAgain(lang: string): void {
  offeredNewer.delete(lang);
  if (keptVoices.value.includes(lang)) keptVoices.value = keptVoices.value.filter((kept) => kept !== lang);
}

/** The question no longer applies: a word is being read aloud without the download. */
export function withdrawVoiceOffer(): void {
  if (actionToast.peek()?.id?.startsWith(OFFER)) actionToast.value = null;
}

/** One download, from the reader's yes until the voice can speak. */
interface UnderWay {
  lang: string;
  id: string;
  /** How much has arrived, in percent; null once all has, while the voice starts. */
  percent: number | null;
  /** The reader pressed Stop, or downloads another voice instead. */
  stopped: boolean;
  /** The reader put the message away with ×; the Listen button goes on filling. */
  hidden: boolean;
}

let underWay: UnderWay | null = null;
let downloads = 0;

/** Percent in steps of five, so that the message changes every few seconds rather than many times a second. */
const roughPercent = ({ received, total }: DownloadBytes): number | null => (received >= total ? null : Math.floor((received / total) * 20) * 5);

function stop(download: UnderWay): void {
  download.stopped = true;
  stopVoiceDownload();
}

/**
 * Say how far the download has got, and that it happens only once (Ane, 18 Dec 2026: a long first wait is fine when
 * the reader sees progress, why it takes long and that next time is quicker). Another message keeps its place.
 */
function sayProgress(download: UnderWay): void {
  const { lang, id, percent } = download;
  const shown = actionToast.peek();
  if (download.stopped || download.hidden || (shown !== null && shown.id !== id && !shown.id?.startsWith(OFFER))) return;
  actionToast.value = {
    id,
    // No colon: the message line reads "word: state" as a word and its level (message-words.ts).
    message: percent === null ? `Starting ${voiceNameOf(lang)}` : `Downloading ${voiceNameOf(lang)} (${percent}%)`,
    detail: percent === null ? 'This can take a few seconds.' : 'You download it only once, and it is kept on this device.',
    label: 'Stop',
    answers: true,
    run: () => stop(download),
    dismissed: () => (download.hidden = true),
  };
}

/** Whether the language's voice is being downloaded now; its message comes back if the reader had put it away. */
export function showVoiceDownload(lang: string): boolean {
  if (underWay?.lang !== lang || underWay.stopped) return false;
  underWay.hidden = false;
  sayProgress(underWay);
  return true;
}

/**
 * Download the language's voice and start it, saying how it goes: true once it can speak, false when it was stopped.
 * Throws when it could not be downloaded or started.
 */
export async function downloadVoice(lang: string): Promise<boolean> {
  if (underWay) stop(underWay);
  const download: UnderWay = { lang, id: `voice-download-${++downloads}`, percent: 0, stopped: false, hidden: false };
  underWay = download;
  voiceDownload.value = { lang, fraction: 0 };
  sayProgress(download);
  try {
    await readyVoice(lang, (fraction, bytes) => {
      if (underWay !== download) return;
      voiceDownload.value = { lang, fraction };
      const percent = bytes ? roughPercent(bytes) : download.percent;
      if (percent === download.percent) return;
      download.percent = percent;
      sayProgress(download);
    });
  } catch (error) {
    // Stopped here, or the voices were removed in Settings meanwhile.
    if (download.stopped || (error instanceof Error && error.name === 'AbortError')) return false;
    throw error;
  } finally {
    if (underWay === download) {
      underWay = null;
      voiceDownload.value = null;
    }
    if (actionToast.peek()?.id === download.id) actionToast.value = null;
  }
  if (download.stopped) return false;
  showAnswer(`${voiceNameFirst(lang)} is ready.`, `${languageName(lang)} words are now read aloud with it.`);
  return true;
}
