/**
 * The lists HiLight fetches from its own site while the reader reads: word lists, word families, tables of forms,
 * counting words. Each is a gzipped text of up to about 1 MB, fetched the first time it is needed, once however often it
 * is asked for, and held until the page is closed. The service worker keeps a copy on the device for reading offline
 * (DATA_FILES in service-worker.js). A list that cannot be fetched is null, and the next who asks tries again: the app
 * does without it, so the reader is told nothing.
 */

/** Fetches a file of the site; a test or a tool gives its own. */
export type FetchFile = (url: string) => Promise<Response>;

const fromSite: FetchFile = (url) => fetch(url);

/** The address of one of the site's folders, ending in "/". */
export function siteFolder(name: string): string {
  const root = typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/';
  return new URL(`${root}${name}/`, typeof location === 'undefined' ? 'http://localhost/' : location.href).href;
}

export async function gunzipText(bytes: Uint8Array): Promise<string> {
  // Already plain text: a server that sent it with Content-Encoding has had it decompressed by the browser.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
  if (typeof DecompressionStream === 'function') {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).text();
  }
  const { gunzipSync } = await import('fflate');
  return new TextDecoder().decode(gunzipSync(bytes));
}

/** The text of a gzipped file of the site ("words/th.txt.gz"), or null when the site does not have it. Rejects without a connection. */
export async function siteText(path: string, fetchFile: FetchFile = fromSite): Promise<string | null> {
  const [folder, name] = path.split('/') as [string, string];
  const response = await fetchFile(`${siteFolder(folder)}${name}`);
  return response.ok ? gunzipText(new Uint8Array(await response.arrayBuffer())) : null;
}

export interface OnceEach<T> {
  /** What is made for this key, made once; null when it could not be, and tried again the next time. */
  load(key: string, fetchFile?: FetchFile): Promise<T | null>;
  /** What was made for this key, or null while it has not been: for what is drawn at once and cannot wait. */
  held(key: string): T | null;
  /** Make it again the next time. */
  forget(key: string): void;
}

/** Have `make` run once for each key, such as a language, for as long as it gives something. */
export function onceEach<T>(make: (key: string, fetchFile?: FetchFile) => Promise<T | null>): OnceEach<T> {
  const made = new Map<string, Promise<T | null>>();
  const held = new Map<string, T>();
  const load = (key: string, fetchFile?: FetchFile): Promise<T | null> => {
    const before = made.get(key);
    if (before) return before;
    const making = make(key, fetchFile)
      .catch(() => null)
      .then((result) => {
        if (made.get(key) !== making) return result;
        if (result === null) made.delete(key);
        else held.set(key, result);
        return result;
      });
    made.set(key, making);
    return making;
  };
  const forget = (key: string): void => {
    made.delete(key);
    held.delete(key);
  };
  return { load, held: (key) => held.get(key) ?? null, forget };
}

/** A list of the site for each key: its file, and how its text is read. */
export function siteLists<T>(path: (key: string) => string, read: (text: string, key: string) => T | Promise<T>): OnceEach<T> {
  return onceEach(async (key, fetchFile) => {
    const text = await siteText(path(key), fetchFile);
    return text === null ? null : read(text, key);
  });
}
