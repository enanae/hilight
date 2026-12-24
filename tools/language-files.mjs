/**
 * Writes src/app/language-files.json: the size in bytes of each smaller per-language file the app fetches from its
 * own site (word families, the Chinese word counts and entries, the Thai word list) and of each downloadable dictionary, so that Settings, Data, "Downloads" can list
 * them (Ane, 8 Dec 2026). Run after rebuilding any of them: `node tools/language-files.mjs`. tests/language-files.test.ts
 * fails when the sizes here and the files in public/ differ.
 */
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
/** Each language's files in a folder of public/, their sizes added up (zh.txt.gz and zh-entries.txt.gz are one download). */
function sizes(folder, pattern) {
  const out = {};
  for (const name of fs.readdirSync(new URL(`public/${folder}/`, root)).sort()) {
    const code = pattern.exec(name)?.[1];
    if (code) out[code] = (out[code] ?? 0) + fs.statSync(new URL(`public/${folder}/${name}`, root)).size;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/** Which build an index is, as src/dictionary/offline-dictionary.ts dictionaryBuild says: FNV-1a of its parts' names. */
function build(index) {
  let hash = 0x811c9dc5;
  for (const char of [...index.parts, ...(index.simple ?? [])].map((part) => part.file).join(',')) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Each language's downloadable dictionary (tools/build-dictionary.py), from its index: its parts' bytes together, and
 * which build it is, so that the app replaces a dictionary downloaded before a rebuild (offline-dictionaries.ts).
 */
function dictionaries() {
  const bytes = {};
  const builds = {};
  const folder = new URL('public/dictionaries/', root);
  for (const code of fs.existsSync(folder) ? fs.readdirSync(folder).sort() : []) {
    const file = new URL(`${code}/index.json`, folder);
    if (!fs.existsSync(file)) continue;
    const index = JSON.parse(fs.readFileSync(file, 'utf8'));
    bytes[code] = index.bytes;
    builds[code] = build(index);
  }
  return { bytes, builds };
}

const { bytes: dictionarySizes, builds: dictionaryBuilds } = dictionaries();
const files = { families: sizes('families', /^([a-z]{2})\.json\.gz$/), words: sizes('words', /^([a-z]{2})(?:-[a-z]+)?\.txt\.gz$/), dictionaries: dictionarySizes, dictionaryBuilds };
fs.writeFileSync(new URL('src/app/language-files.json', root), JSON.stringify(files, null, 2) + '\n');
console.log(files);
