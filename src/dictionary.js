/**
 * Dictionary API integration with multiple providers.
 *
 * Built-in providers:
 * - Wiktionary REST API (free, excellent multi-language coverage)
 * - Free Dictionary API v2 (dictionaryapi.dev, English only)
 * - Custom URL template (user provides a URL with {word} placeholder)
 *
 * Each language has a default provider. Users can override per-language
 * via the settings modal (choose a provider or supply a custom URL).
 */

import { getCachedDefinition, cacheDefinition } from './vocab-store.js';

const SETTINGS_KEY = 'hilight-dict-settings';
const LOOKUP_TIMEOUT_MS = 8000;

/**
 * The JSON answer for a URL, or null when the service answers with an error
 * status. The whole answer must arrive within LOOKUP_TIMEOUT_MS; a timeout
 * throws a TypeError, as being offline does.
 */
async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res.ok ? await res.json() : null;
  } catch (err) {
    throw err.name === 'AbortError' ? new TypeError('lookup timed out') : err;
  } finally {
    clearTimeout(timer);
  }
}

// ─── Providers ────────────────────────────────────────────────────────

/**
 * Registry of built-in dictionary providers.
 * Each provider has: name, buildUrl(lang, word), parse(data, lang).
 */
export const PROVIDERS = {
  wiktionary: {
    id: 'wiktionary',
    name: 'Wiktionary',
    description: 'Free, excellent coverage for all languages',
    // The definition endpoint only exists on en.wiktionary.org,
    // but it returns entries for words in all languages, keyed by lang code.
    buildUrl: (_lang, word) =>
      `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`,
    parse: parseWiktionary,
  },

  'free-dict': {
    id: 'free-dict',
    name: 'Free Dictionary API',
    description: 'Good for English; limited other-language support',
    buildUrl: (lang, word) =>
      `https://api.dictionaryapi.dev/api/v2/entries/${lang}/${encodeURIComponent(word)}`,
    parse: parseFreeDictV2,
  },
};

/** Default provider per language. */
const DEFAULT_PROVIDER = {
  en: 'free-dict',
  // Everything else falls back to wiktionary
};

function getDefaultProviderId(lang) {
  return DEFAULT_PROVIDER[lang] || 'wiktionary';
}

// ─── Parsers ──────────────────────────────────────────────────────────

/** Strip HTML tags from a string. */
function stripHtml(html) {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, '').trim();
}

/** Wiktionary names of the languages whose entries come under "other". */
const OTHER_LANGUAGE_NAMES = {
  nb: 'Norwegian Bokmål',
  nn: 'Norwegian Nynorsk',
  da: 'Danish',
  sv: 'Swedish',
  fi: 'Finnish',
};

/**
 * The sections of a Wiktionary definition response that belong to one
 * language. The response groups entries by the language of the headword
 * (all definitions are in English); a few languages come under "other"
 * with a language name. Returns [] when the language has no entry, never
 * another language's entry.
 */
export function wiktionarySections(data, lang) {
  if (Array.isArray(data?.[lang]) && data[lang].length > 0) return data[lang];
  const name = OTHER_LANGUAGE_NAMES[lang];
  if (name && Array.isArray(data?.other)) return data.other.filter(s => s.language === name);
  return [];
}

/**
 * The lemma named by a "form-of" definition, for example "desaparecer" in
 * "third-person plural future indicative of <a>desaparecer</a>"; null when
 * the definition is not a form-of reference.
 */
export function extractLemma(definitionHtml) {
  if (!definitionHtml) return null;
  const match = definitionHtml.match(/form-of-definition-link[^>]*>.*?<a[^>]*>([^<]+)<\/a>/);
  return match ? match[1].trim() : null;
}

/** The first definition of the sections, or null when there is none. */
export function firstDefinition(sections) {
  for (const section of sections) {
    for (const d of (section.definitions || [])) {
      if (d.definition) return d.definition;
    }
  }
  return null;
}

/**
 * Parse a Wiktionary definition response for the book language.
 * When the first definition is a form-of reference ("plural of libro"),
 * result.lemma names the dictionary form, so the caller can fetch it too.
 */
function parseWiktionary(data, lang) {
  if (!data || typeof data !== 'object') return null;
  const sections = wiktionarySections(data, lang);
  if (sections.length === 0) return null;

  const defs = [];
  for (const section of sections) {
    const pos = section.partOfSpeech || '';
    for (const d of (section.definitions || []).slice(0, 3)) {
      const text = stripHtml(d.definition);
      if (text) defs.push({ partOfSpeech: pos, definition: text });
    }
  }
  if (defs.length === 0) return null;

  const result = { word: '', phonetic: '', definitions: defs.slice(0, 6) };
  const lemma = extractLemma(firstDefinition(sections));
  if (lemma) result.lemma = lemma;
  return result;
}

/**
 * Parse Free Dictionary API v2 response.
 * v2 uses "meanings" array with partOfSpeech + definitions array.
 */
function parseFreeDictV2(data) {
  if (!Array.isArray(data) || data.length === 0) return null;
  const entry = data[0];
  const meanings = entry.meanings || [];
  const defs = [];
  for (const m of meanings) {
    for (const d of (m.definitions || []).slice(0, 2)) {
      if (d.definition) {
        defs.push({ partOfSpeech: m.partOfSpeech || '', definition: d.definition });
      }
    }
  }
  if (defs.length === 0) return null;
  return {
    word: entry.word,
    phonetic: entry.phonetic || '',
    definitions: defs,
  };
}

/**
 * Generic parser for custom API responses.
 * Tries common JSON shapes: v2-style (meanings), v1-style (meaning), flat definitions array.
 */
function parseGeneric(word, data) {
  const entry = Array.isArray(data) ? data[0] : data;
  if (!entry) return null;

  const definitions = [];

  if (entry.meanings) {
    for (const m of entry.meanings) {
      for (const d of (m.definitions || []).slice(0, 2)) {
        definitions.push({ partOfSpeech: m.partOfSpeech || '', definition: d.definition || d.text || '' });
      }
    }
  } else if (entry.meaning && typeof entry.meaning === 'object') {
    for (const [pos, defList] of Object.entries(entry.meaning)) {
      if (!Array.isArray(defList)) continue;
      for (const d of defList.slice(0, 2)) {
        definitions.push({ partOfSpeech: pos, definition: d.definition || '' });
      }
    }
  } else if (entry.definitions) {
    for (const d of entry.definitions.slice(0, 4)) {
      definitions.push({ partOfSpeech: d.partOfSpeech || '', definition: d.definition || d.text || '' });
    }
  } else if (entry.definition) {
    definitions.push({ partOfSpeech: '', definition: entry.definition });
  } else if (typeof entry === 'string') {
    definitions.push({ partOfSpeech: '', definition: entry });
  }

  return {
    word: entry.word || word,
    phonetic: entry.phonetic || entry.pronunciation || '',
    definitions,
  };
}

// ─── Settings persistence ─────────────────────────────────────────────

/**
 * Load saved dictionary settings from localStorage.
 * Shape: { [languageCode]: { provider: string, urlTemplate?: string, name?: string } }
 */
export function loadDictSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
  } catch {
    return {};
  }
}

/** Save dictionary settings. */
export function saveDictSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

// ─── Public API ───────────────────────────────────────────────────────

/**
 * Get the active provider ID for a language (user override or default).
 */
export function getActiveProviderId(language) {
  const settings = loadDictSettings();
  const saved = settings[language];
  if (saved?.provider) return saved.provider;
  return getDefaultProviderId(language);
}

/**
 * Get the list of provider IDs available for a language.
 */
export function getProviderChoices() {
  return Object.values(PROVIDERS);
}

/**
 * Look up a word in the book language.
 * Returns { word, phonetic, definitions } on success, with lemma and
 * lemmaDefinitions when the word is an inflected form,
 * or { error: 'offline' | 'not-found' } on failure.
 * A definition cached from the same source is returned without a network
 * call, unless fresh is set.
 */
export async function lookupWord(language, word, { fresh = false } = {}) {
  const saved = loadDictSettings()[language];
  const custom = saved?.urlTemplate && (saved.provider === 'custom' || !saved.provider);
  const providerId = custom ? null : (saved?.provider || getDefaultProviderId(language));
  const source = custom ? `custom:${saved.urlTemplate}` : providerId;

  if (!fresh) {
    const cached = await getCachedDefinition(language, word, source).catch(() => null);
    if (cached) return cached;
  }
  const result = custom
    ? await fetchCustom(saved.urlTemplate, language, word)
    : await fetchFromProvider(PROVIDERS[providerId], language, word);
  if (!result.error && result.definitions?.length > 0) {
    cacheDefinition(language, word, result, source).catch(() => {});
  }
  return result;
}

async function fetchFromProvider(provider, language, word) {
  if (!provider) return { error: 'not-found' };
  try {
    const data = await fetchJson(provider.buildUrl(language, word));
    const result = data && provider.parse(data, language);
    if (!result) return { error: 'not-found' };
    if (!result.word) result.word = word;

    // An inflected form ("third-person plural future of desaparecer"):
    // also fetch the definitions of its lemma.
    if (result.lemma && result.lemma !== word) {
      try {
        const lemmaData = await fetchJson(provider.buildUrl(language, result.lemma));
        const lemmaResult = lemmaData && provider.parse(lemmaData, language);
        if (lemmaResult?.definitions?.length > 0) {
          result.lemmaDefinitions = lemmaResult.definitions;
        }
      } catch { /* the lemma lookup is best-effort */ }
    }
    return result;
  } catch (err) {
    // Network errors (offline, DNS failure, CORS, timeout)
    if (err instanceof TypeError) return { error: 'offline' };
    return { error: 'not-found' };
  }
}

async function fetchCustom(urlTemplate, language, word) {
  const url = urlTemplate
    .replace('{word}', encodeURIComponent(word))
    .replace('{lang}', language);

  try {
    const data = await fetchJson(url);
    return (data && parseGeneric(word, data)) || { error: 'not-found' };
  } catch (err) {
    if (err instanceof TypeError) return { error: 'offline' };
    return { error: 'not-found' };
  }
}

/** Check if a dictionary is configured for a language. */
export function hasDictionary(language) {
  const settings = loadDictSettings();
  const saved = settings[language];
  if (saved?.urlTemplate && (saved.provider === 'custom' || !saved.provider)) return true;
  const providerId = saved?.provider || getDefaultProviderId(language);
  return !!PROVIDERS[providerId];
}
