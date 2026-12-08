/**
 * Writes src/app/language-files.json: the size in bytes of each smaller per-language file the app fetches from its
 * own site (word families, the Chinese word counts, the Thai word list), so that Settings, Data, "Downloads" can list
 * them (Ane, 8 Dec 2026). Run after rebuilding any of them: `node tools/language-files.mjs`. tests/language-files.test.ts
 * fails when the sizes here and the files in public/ differ.
 */
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const sizes = (folder, pattern) =>
  Object.fromEntries(
    fs
      .readdirSync(new URL(`public/${folder}/`, root))
      .map((name) => [pattern.exec(name)?.[1], name])
      .filter(([code]) => code)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([code, name]) => [code, fs.statSync(new URL(`public/${folder}/${name}`, root)).size]),
  );

const files = { families: sizes('families', /^([a-z]{2})\.json\.gz$/), words: sizes('words', /^([a-z]{2})\.txt\.gz$/) };
fs.writeFileSync(new URL('src/app/language-files.json', root), JSON.stringify(files, null, 2) + '\n');
console.log(files);
