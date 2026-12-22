/**
 * Where the Kiwi Korean analyser's files are served from: its WebAssembly from
 * the kiwi-nlp package, bundled like the other analysers, and its model files
 * from public/kiwi/<version>/ on HiLight's own site (fetched there at build
 * time by tools/kiwi-model.mjs, see kiwi-files.json).
 */
// Built with its one 57 KB function padded, so that Safari does not spend hundreds of megabytes optimising it
// (padded-wasm-plugin.ts, WebKit bug 304810).
import kiwiWasmUrl from 'kiwi-nlp/dist/kiwi-wasm.wasm?padded-url';
import list from './kiwi-files.json';

export interface KiwiFile {
  name: string;
  url: string;
  bytes: number;
}

/** The size of kiwi-wasm.wasm in kiwi-nlp 0.21.0 as built, padded, for download progress before the server says. */
const WASM_BYTES = 3_444_199;

export const KIWI_WASM: KiwiFile = { name: 'kiwi-wasm.wasm', url: kiwiWasmUrl, bytes: WASM_BYTES };

/** The model files, each with its address on this site. */
export function kiwiModelFiles(): KiwiFile[] {
  const base = `${import.meta.env.BASE_URL}kiwi/${list.version}/`;
  return list.files.map(({ name, bytes }) => ({ name, url: `${base}${name}`, bytes }));
}

/** Every file the Kiwi analyser downloads. */
export function kiwiUrls(): string[] {
  return [KIWI_WASM.url, ...kiwiModelFiles().map((file) => file.url)];
}

/** The share of Kiwi's load progress that is downloading; starting it and splitting the shown book take the rest (korean-kiwi.ts). */
export const KIWI_DOWNLOAD_SHARE = 0.8;
