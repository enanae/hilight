/**
 * Where the Sudachi Japanese analyser's files are served from: public/sudachi/<version>/
 * on HiLight's own site (put there at build time by tools/sudachi-files.mjs, see sudachi-files.json).
 */
import type { ExpectedFile } from '../../downloads/fetch-checked';
import list from './sudachi-files.json';

/** Sudachi's WebAssembly, then its dictionary, each with its address on this site. */
export function sudachiFiles(): [wasm: ExpectedFile, dictionary: ExpectedFile] {
  const base = `${import.meta.env.BASE_URL}sudachi/${list.version}/`;
  const [wasm, dictionary] = list.files.map(({ name, bytes }) => ({ url: `${base}${name}`, size: bytes }));
  return [wasm!, dictionary!];
}

/** The share of Sudachi's load progress that is downloading; starting it and splitting the shown book take the rest. */
export const SUDACHI_DOWNLOAD_SHARE = 0.8;
