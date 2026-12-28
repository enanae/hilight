/**
 * Which built-in voice reads each language (voices.json, written by scripts/fetch-voices.mjs) and where its files are
 * hosted: the sites listed in the build-time variable VITE_VOICES, in order, separated by commas (see README, "Built-in
 * voices"). The voices come to more than one GitHub Pages site may hold, so each voice names its site by number.
 * Without the variable no language has a built-in voice, and Listen uses the device's voices only.
 */
import { currentPlace } from '../home-screen';
import type { ExpectedFile } from '../downloads/fetch-checked';
import table from './voices.json';
import { primaryLanguage } from '../text/word-key';

export type VoiceEngine = 'piper' | 'supertonic';

interface VoiceEntry {
  engine: VoiceEngine;
  site: number;
  licence: string;
  files: { name: string; size: number; sha256: string }[];
}

/** A built-in voice, ready to download: its files with their addresses. */
export interface BuiltInVoice {
  id: string;
  engine: VoiceEngine;
  files: ExpectedFile[];
  /** The download, in whole MB. */
  downloadMb: number;
  /** About how much memory it takes while it speaks, in MB (measured in Chrome, 17 Dec 2026). */
  memoryMb: number;
}

const voices = table.voices as Record<string, VoiceEntry>;
const languages = table.languages as Record<string, string>;
/** The smaller voice of some languages, for an iPhone or iPad. */
const onIPhone = table.onIPhone as Record<string, string>;
/** The voice a language had before its present one, where that is not the one for an iPhone. */
const earlier = table.earlier as Record<string, string>;

/** Memory while speaking, per engine, the engine and espeak-ng's data included. */
const MEMORY_MB: Record<VoiceEngine, number> = { piper: 250, supertonic: 450 };

/** Files the voices need that no voice speaks from: their model cards and licences, kept on the site for the record. */
const NOT_LOADED = new Set(['MODEL_CARD', 'LICENSE']);

/** The sites' addresses, each ending in '/', from VITE_VOICES; none when it is not set. */
export function voiceSites(): string[] {
  const raw = (import.meta.env.VITE_VOICES as string | undefined)?.trim() ?? '';
  return raw
    .split(',')
    .map((site) => site.trim())
    .filter(Boolean)
    .map((site) => (site.endsWith('/') ? site : `${site}/`));
}

/** The built-in voice for a language, or null when it has none or its site is not set. */
export function builtInVoice(lang: string): BuiltInVoice | null {
  return voiceFrom(voiceForThisDevice(primaryLanguage(lang)));
}

/**
 * The voice that read the language before this device's present one (Piper, before Supertonic), or null. A reader who has it
 * goes on hearing it until the new one is downloaded; it is never downloaded any more.
 */
export function earlierVoice(lang: string): BuiltInVoice | null {
  const language = primaryLanguage(lang);
  return builtInVoice(language)?.engine === 'supertonic' ? voiceFrom(earlier[language] ?? onIPhone[language]) : null;
}

function voiceFrom(id: string | undefined): BuiltInVoice | null {
  const entry = id ? voices[id] : undefined;
  const site = entry ? voiceSites()[entry.site - 1] : undefined;
  if (!id || !entry || !site) return null;
  const files = entry.files.filter((file) => !NOT_LOADED.has(file.name)).map((file) => ({ url: new URL(`${id}/${file.name}`, new URL(site, location.href)).href, size: file.size, sha256: file.sha256 }));
  const bytes = files.reduce((sum, file) => sum + file.size, 0);
  return { id, engine: entry.engine, files, downloadMb: Math.round(bytes / 1e6), memoryMb: MEMORY_MB[entry.engine] };
}

/**
 * Whether this device has the memory for the engine. Supertonic crashed a Korean book on an iPhone (Ane, 17 Dec 2026),
 * and in the iPhone simulator (18 Dec) it took the page to about 600 MB while it spoke: on an iPhone or iPad those
 * languages use a Piper voice (onIPhone) or the device's own until it is tested there with a language pack running.
 */
function fitsThisDevice(engine: VoiceEngine): boolean {
  return engine !== 'supertonic' || currentPlace() === 'elsewhere';
}

/** The id of the language's voice here: its best one, else the smaller one it has for an iPhone or iPad. */
function voiceForThisDevice(language: string): string | undefined {
  const best = languages[language];
  return best && fitsThisDevice(voices[best]!.engine) ? best : onIPhone[language];
}

/** The model of a voice the language has but this device leaves out (Supertonic on an iPhone), or null when a voice reads it here. */
export function voiceLeftOut(lang: string): VoiceEngine | null {
  const language = primaryLanguage(lang);
  const best = languages[language];
  return best && !voiceForThisDevice(language) ? voices[best]!.engine : null;
}

/** The voice model's own name, as readers see it (Ane, 18 Dec 2026: name the models, not "HiLight's voice"). */
export const ENGINE_NAMES: Record<VoiceEngine, string> = { piper: 'Piper', supertonic: 'Supertonic' };

/** "the Supertonic Korean voice": the downloadable voice for a language, by its model's name; null when it has none. */
export function voiceName(lang: string, languageName: string, voice = builtInVoice(lang)): string | null {
  return voice ? `the ${ENGINE_NAMES[voice.engine]} ${languageName} voice` : null;
}

/** The language codes that have a built-in voice in the table, hosted or not (for the record pages). */
export const languagesWithVoices = (): string[] => Object.keys(languages);

/** Whether this build has built-in voices at all (VITE_VOICES is set). */
export const hasBuiltInVoices = (): boolean => voiceSites().length > 0;
