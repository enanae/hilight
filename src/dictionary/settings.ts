import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import type { DictionarySetting } from '../types';

const KEY = 'hilight-dict-settings';

/** Stored shape: language to { provider?, urlTemplate? }. */
type Stored = Record<string, { provider?: string; urlTemplate?: string }>;

function load(): Stored {
  try {
    const parsed: unknown = JSON.parse(readStored(KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

/** The custom dictionary of a language, or null when it uses Wiktionary. */
export function getDictionarySetting(language: string): DictionarySetting | null {
  const saved = load()[language];
  const template = saved?.urlTemplate;
  if (typeof template === 'string' && template && (saved?.provider === undefined || saved.provider === 'custom')) {
    return { customUrl: template };
  }
  return null;
}

/** Save the custom dictionary of a language, or remove it (null) to use Wiktionary. */
export function setDictionarySetting(language: string, setting: DictionarySetting | null): void {
  const stored = load();
  if (setting) stored[language] = { provider: 'custom', urlTemplate: setting.customUrl };
  else delete stored[language];
  writeStored(KEY, JSON.stringify(stored));
}

/** Settings → Look up words in advance (fetch-ahead.ts): off, on Wi-Fi only (where the browser can tell), always. */
export const FETCH_AHEAD_KEY = 'hilight-fetch-ahead';
export const FETCH_AHEAD_VALUES = ['off', 'wifi', 'always'] as const;
export type FetchAheadValue = (typeof FETCH_AHEAD_VALUES)[number];

export function isFetchAheadValue(value: unknown): value is FetchAheadValue {
  return FETCH_AHEAD_VALUES.includes(value as FetchAheadValue);
}

const storedFetchAhead = readStored(FETCH_AHEAD_KEY);
/** On Wi-Fi at first. */
export const fetchAheadSetting = signal<FetchAheadValue>(isFetchAheadValue(storedFetchAhead) ? storedFetchAhead : 'wifi');
effect(() => void writeStored(FETCH_AHEAD_KEY, fetchAheadSetting.value));
