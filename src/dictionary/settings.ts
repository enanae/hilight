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
