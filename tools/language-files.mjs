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

/** Each language's downloadable dictionary (tools/build-dictionary.py): its parts' bytes together, from its index. */
function dictionaries() {
  const out = {};
  const folder = new URL('public/dictionaries/', root);
  for (const code of fs.existsSync(folder) ? fs.readdirSync(folder).sort() : []) {
    const index = new URL(`${code}/index.json`, folder);
    if (fs.existsSync(index)) out[code] = JSON.parse(fs.readFileSync(index, 'utf8')).bytes;
  }
  return out;
}

const files = { families: sizes('families', /^([a-z]{2})\.json\.gz$/), words: sizes('words', /^([a-z]{2})(?:-[a-z]+)?\.txt\.gz$/), dictionaries: dictionaries() };
fs.writeFileSync(new URL('src/app/language-files.json', root), JSON.stringify(files, null, 2) + '\n');
console.log(files);
