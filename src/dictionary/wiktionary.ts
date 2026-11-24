import type { Definition, DictionaryEntry } from '../types';

const MAX_PER_PART_OF_SPEECH = 3;
const MAX_TOTAL = 6;

/** Wiktionary's English name for each of the app's languages: the heading of its entries on a page, and the `language` of its entries under "other" in a definition response. */
export const WIKTIONARY_LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ko: 'Korean',
  ja: 'Japanese',
  zh: 'Chinese',
  ar: 'Arabic',
  ru: 'Russian',
  hi: 'Hindi',
  th: 'Thai',
  vi: 'Vietnamese',
  tr: 'Turkish',
  pl: 'Polish',
  nl: 'Dutch',
  sv: 'Swedish',
  nb: 'Norwegian Bokmål',
  da: 'Danish',
  fi: 'Finnish',
};

/** One part of speech in a language's entry. */
export interface Section {
  partOfSpeech: string;
  /** Definitions as HTML. */
  definitions: string[];
}

/** The URL of the English Wiktionary definition endpoint; it answers for words of every language. */
export function wiktionaryUrl(word: string): string {
  return `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toSection(value: unknown): Section | null {
  if (!isRecord(value)) return null;
  const definitions = Array.isArray(value.definitions)
    ? value.definitions.flatMap((d) =>
        isRecord(d) && typeof d.definition === 'string' && d.definition ? [d.definition] : [],
      )
    : [];
  const partOfSpeech = typeof value.partOfSpeech === 'string' ? value.partOfSpeech : '';
  return { partOfSpeech, definitions };
}

/**
 * The sections of a definition response that belong to one language. The
 * response groups entries by the language code of the headword (the
 * definitions are in English); some languages come under "other" with a
 * language name. Never returns another language's entry.
 */
export function sectionsFor(data: unknown, language: string): Section[] {
  if (!isRecord(data)) return [];
  const own = data[language];
  if (Array.isArray(own) && own.length > 0) {
    return own.flatMap((s) => toSection(s) ?? []);
  }
  const name = WIKTIONARY_LANGUAGE_NAMES[language];
  const other = data.other;
  if (name && Array.isArray(other)) {
    return other.flatMap((s) => (isRecord(s) && s.language === name ? (toSection(s) ?? []) : []));
  }
  return [];
}

function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

/** The text of a definition. Wiktionary embeds <style> elements in definitions; their CSS is not text. */
function stripHtml(html: string): string {
  const { body } = parseHtml(html);
  for (const el of body.querySelectorAll('style, script')) el.remove();
  return (body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The word named by a form-of definition, such as "desaparecer" in "third-person plural future of desaparecer". */
function extractLemma(definitionHtml: string): string | null {
  const link = parseHtml(definitionHtml).querySelector('.form-of-definition-link a');
  return link?.textContent?.trim() || null;
}

function firstDefinition(sections: Section[]): string | null {
  for (const section of sections) {
    const first = section.definitions[0];
    if (first) return first;
  }
  return null;
}

/** The entry made of a language's sections: at most 3 definitions per part of speech and 6 in all, as text. Null when there are none. Sets `lemma` when the first definition is a form-of reference. */
export function entryFrom(sections: Section[], word: string): DictionaryEntry | null {
  const definitions: Definition[] = [];
  for (const section of sections) {
    for (const html of section.definitions.slice(0, MAX_PER_PART_OF_SPEECH)) {
      const text = stripHtml(html);
      if (text) definitions.push({ partOfSpeech: section.partOfSpeech, text });
    }
  }
  if (definitions.length === 0) return null;

  const entry: DictionaryEntry = { word, phonetic: '', definitions: definitions.slice(0, MAX_TOTAL) };
  const first = firstDefinition(sections);
  const lemma = first && extractLemma(first);
  if (lemma) entry.lemma = lemma;
  return entry;
}

/** The dictionary form named by a language's sections: the lemma of a form-of definition, the word itself when it has an entry that is not a form-of, null when there are no sections. */
export function lemmaOf(sections: Section[], word: string): string | null {
  if (sections.length === 0) return null;
  const first = firstDefinition(sections);
  return (first && extractLemma(first)) || word;
}
