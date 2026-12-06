/**
 * Where the Sudachi Japanese analyser's files are served from: public/sudachi/<version>/
 * on HiLight's own site (put there at build time by tools/sudachi-files.mjs, see sudachi-files.json).
 */
import list from './sudachi-files.json';
import type { SizedFile } from './download';

/** Sudachi's WebAssembly, then its dictionary, each with its address on this site. */
export function sudachiFiles(): [wasm: SizedFile, dictionary: SizedFile] {
  const base = `${import.meta.env.BASE_URL}sudachi/${list.version}/`;
  const [wasm, dictionary] = list.files.map(({ name, bytes }) => ({ url: `${base}${name}`, bytes }));
  return [wasm!, dictionary!];
}

/** Every file the Sudachi analyser downloads. */
export function sudachiUrls(): string[] {
  return sudachiFiles().map((file) => file.url);
}

/** The share of Sudachi's load progress that is downloading; starting it and splitting the shown book take the rest. */
export const SUDACHI_DOWNLOAD_SHARE = 0.8;
