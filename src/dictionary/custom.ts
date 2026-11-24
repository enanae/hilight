import type { Definition, DictionaryEntry } from '../types';

const MAX_PER_MEANING = 2;
const MAX_FLAT = 4;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** The URL for a word: `{word}` is replaced by the encoded word and `{lang}` by the language code. */
export function customUrl(template: string, language: string, word: string): string {
  return template.replace('{word}', encodeURIComponent(word)).replace('{lang}', language);
}

function fromMeanings(meanings: unknown[]): Definition[] {
  return meanings.flatMap((m) => {
    if (!isRecord(m) || !Array.isArray(m.definitions)) return [];
    return m.definitions
      .slice(0, MAX_PER_MEANING)
      .flatMap((d) => (isRecord(d) ? [{ partOfSpeech: str(m.partOfSpeech), text: str(d.definition) || str(d.text) }] : []));
  });
}

/** Older shape: `meaning` maps a part of speech to a list of `{ definition }`. */
function fromMeaningMap(meaning: Record<string, unknown>): Definition[] {
  return Object.entries(meaning).flatMap(([partOfSpeech, list]) =>
    Array.isArray(list)
      ? list.slice(0, MAX_PER_MEANING).flatMap((d) => (isRecord(d) ? [{ partOfSpeech, text: str(d.definition) }] : []))
      : [],
  );
}

function fromFlatList(list: unknown[]): Definition[] {
  return list
    .slice(0, MAX_FLAT)
    .flatMap((d) => (isRecord(d) ? [{ partOfSpeech: str(d.partOfSpeech), text: str(d.definition) || str(d.text) }] : []));
}

function definitionsOf(entry: unknown): Definition[] {
  if (typeof entry === 'string') return [{ partOfSpeech: '', text: entry }];
  if (!isRecord(entry)) return [];
  if (Array.isArray(entry.meanings)) return fromMeanings(entry.meanings);
  if (isRecord(entry.meaning)) return fromMeaningMap(entry.meaning);
  if (Array.isArray(entry.definitions)) return fromFlatList(entry.definitions);
  if (typeof entry.definition === 'string') return [{ partOfSpeech: '', text: entry.definition }];
  return [];
}

/**
 * Read the JSON answer of a custom dictionary, trying the common shapes: a
 * `meanings` list, a `meaning` map, a flat `definitions` list, a single
 * `definition`, or a bare string. An array answer is read by its first item.
 * Null when no definitions were found.
 */
export function parseCustom(data: unknown, word: string): DictionaryEntry | null {
  const entry = Array.isArray(data) ? data[0] : data;
  const definitions = definitionsOf(entry).filter((d) => d.text);
  if (definitions.length === 0) return null;
  const record = isRecord(entry) ? entry : {};
  return {
    word: str(record.word) || word,
    phonetic: str(record.phonetic) || str(record.pronunciation),
    definitions,
  };
}
