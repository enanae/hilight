#!/usr/bin/env node
/**
 * Put the Sudachi Japanese analyser's two files into public/sudachi/<version>/,
 * where the build copies them so the app downloads them from HiLight's own
 * site. The files are too big for git (the dictionary alone is 217 MB, 72 MB
 * compressed), so they are not committed: the deploy workflow runs this
 * before testing and building, and so does a developer once
 * (npm run sudachi-files).
 *
 * - sudachi.wasm: the WebAssembly of sudachi.rs from the sudachi-wasm333
 *   package (Apache licence 2.0), which carries it inside its script as
 *   base64; the app loads it beside its own copy of the script's glue
 *   (src/text/analysers/sudachi-glue.js).
 * - system-dic-gzip.bin: SudachiDict's core dictionary (Apache licence 2.0, by
 *   Works Applications) from its wheel on PyPI, checked against its SHA-256,
 *   compressed with gzip; the app unpacks it as it arrives. Not named .gz,
 *   because some servers (vite preview) would then send it as already compressed. The 2026
 *   dictionaries need a newer sudachi.rs than sudachi-wasm333 is built from.
 *
 * Files already in place are left alone.
 *
 * Usage: node tools/sudachi-files.mjs [destination folder]
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { unzipSync } from 'fflate';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const list = JSON.parse(readFileSync(join(root, 'src/text/analysers/sudachi-files.json'), 'utf8'));

const WHEEL = {
  url: 'https://files.pythonhosted.org/packages/06/c3/85a157f2774cf84c85dcdcad45f035b7c0336e4b116c0eef4c962056c4f8/sudachidict_core-20250825-py3-none-any.whl',
  sha256: '9ec36a79cc6e9aa70f74205c5877a44c397a578c6eb08e55a6023ee637d9d879',
  entry: 'sudachidict_core/resources/system.dic',
};

const destination = process.argv[2] ?? join(root, 'public', 'sudachi', list.version);
mkdirSync(destination, { recursive: true });

/** Write the file through a temporary name, so a stopped run leaves no half file that looks done. */
function writeWhole(name, bytes) {
  const path = join(destination, name);
  writeFileSync(`${path}.part`, bytes);
  renameSync(`${path}.part`, path);
}

function sizeOf(name) {
  const file = list.files.find((f) => f.name === name);
  if (!file) throw new Error(`${name} is not in sudachi-files.json`);
  return file.bytes;
}

if (!existsSync(join(destination, 'sudachi.wasm'))) {
  const script = readFileSync(join(root, 'node_modules/sudachi-wasm333/sudachi.js'), 'utf8');
  const base64 = script.match(/const wasmBASE64 = '([A-Za-z0-9+/=]+)'/)?.[1];
  if (!base64) throw new Error('No WebAssembly found in sudachi-wasm333/sudachi.js');
  const wasm = Buffer.from(base64, 'base64');
  if (wasm.length !== sizeOf('sudachi.wasm')) throw new Error(`sudachi.wasm is ${wasm.length} bytes, sudachi-files.json says ${sizeOf('sudachi.wasm')}`);
  writeWhole('sudachi.wasm', wasm);
}

if (!existsSync(join(destination, 'system-dic-gzip.bin'))) {
  const response = await fetch(WHEEL.url);
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`);
  const wheel = new Uint8Array(await response.arrayBuffer());
  const digest = createHash('sha256').update(wheel).digest('hex');
  if (digest !== WHEEL.sha256) throw new Error(`Unexpected wheel: SHA-256 ${digest}, wanted ${WHEEL.sha256}`);
  const dictionary = unzipSync(wheel, { filter: (file) => file.name === WHEEL.entry })[WHEEL.entry];
  if (!dictionary) throw new Error(`${WHEEL.entry} is missing from the wheel`);
  // The compressed size depends a little on the zlib build, so only the wheel is checked; the json's size is for progress.
  writeWhole('system-dic-gzip.bin', gzipSync(dictionary, { level: 9 }));
}
console.log(`Sudachi ${list.version}: files in ${destination}`);
