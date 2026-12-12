/**
 * Compounds whose split a dictionary records (Norwegian: Norsk ordbank's analysis, landsvei = land + s + vei), for
 * the words where the app's own guess (tableSplit in dictionary/compounds.ts) would split elsewhere (land + svei).
 * Built by tools/build-compound-splits.ts; the file holds only the words the guess gets wrong, so every compound the
 * dictionary knows comes out as it records it.
 *
 * File: the header line, then "word split" lines: the first part's length in letters, the linking letters if any,
 * then "p" when the first part is a prefix (utroskap 1p: u- + troskap) and "x" when the head is a suffix
 * (heldigvis 6x: heldig + -vis).
 */
import { gunzipText } from './download';

export const COMPOUND_LIST_HEADER = '#hilight-compounds 1';

/** Languages with a list (public/forms/compounds.<language>.txt.gz). */
const LANGUAGES = new Set(['nb']);

export interface KnownSplit {
  /** The first part, as the dictionary writes it: a prefix with its hyphen (u-). */
  first: string;
  /** The head, as the dictionary writes it: a suffix with its hyphen (-vis). */
  head: string;
  /** The first part and the head as plain words, to try when the dictionary lacks the prefix or suffix. */
  plainFirst: string;
  plainHead: string;
}

export type CompoundList = ReadonlyMap<string, string>;

export function parseCompoundList(text: string): CompoundList {
  const lines = text.split('\n');
  if (lines[0]?.trim() !== COMPOUND_LIST_HEADER) return new Map();
  const list = new Map<string, string>();
  for (const line of lines.slice(1)) {
    const space = line.indexOf(' ');
    if (space > 0) list.set(line.slice(0, space), line.slice(space + 1).trim());
  }
  return list;
}

/** The recorded split of a compound in its dictionary form, or null when the list lacks it or its entry does not fit it. */
export function knownSplit(list: CompoundList, word: string): KnownSplit | null {
  const code = list.get(word);
  const found = code && /^(\d+)(\p{Ll}*?)(p?)(x?)$/u.exec(code);
  if (!found) return null;
  const length = Number(found[1]);
  const linker = found[2] ?? '';
  const plainFirst = word.slice(0, length);
  const plainHead = word.slice(length + linker.length);
  if (plainFirst.length === 0 || plainHead.length === 0 || word.slice(length, length + linker.length) !== linker) return null;
  return {
    first: found[3] ? `${plainFirst}-` : plainFirst,
    head: found[4] ? `-${plainHead}` : plainHead,
    plainFirst,
    plainHead,
  };
}

const loads = new Map<string, Promise<CompoundList | null>>();

/** The language's list, fetched once; null when it has none or the file could not be fetched (tried again next time). */
export function loadCompoundList(language: string, fetcher: typeof fetch = (url) => fetch(url)): Promise<CompoundList | null> {
  if (!LANGUAGES.has(language)) return Promise.resolve(null);
  let pending = loads.get(language);
  if (!pending) {
    const base = typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/';
    // Started inside a promise, so a fetch that throws at once (a bad address) is a failed load, not an error.
    pending = Promise.resolve()
      .then(() => fetcher(`${base}forms/compounds.${language}.txt.gz`))
      .then(async (response) => (response.ok ? parseCompoundList(await gunzipText(new Uint8Array(await response.arrayBuffer()))) : null))
      .catch(() => null)
      .then((list) => {
        if (!list) loads.delete(language);
        return list;
      });
    loads.set(language, pending);
  }
  return pending;
}
