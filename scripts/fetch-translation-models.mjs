#!/usr/bin/env node
/**
 * Download the translation models the app's table names (src/translate/models.json)
 * from Mozilla's official source (Remote Settings, collection translations-models),
 * check each file's size and SHA-256, and lay them out as the app expects:
 *
 *   <folder>/<pair>/<file>     e.g. <folder>/esen/model.esen.intgemm.alphas.bin
 *
 * Upload that folder to any host that sends Access-Control-Allow-Origin, and
 * build the app with VITE_TRANSLATION_MODELS set to the folder's address.
 *
 * Usage:
 *   node scripts/fetch-translation-models.mjs [--out <folder>] [--to-english | --from-english] [language ...]
 *
 * With no languages, every language in the table. --to-english fetches only
 * the models into English (enough to translate every language into English);
 * --from-english only those out of English; the default is both. The default
 * folder is ~/hilight-translation-models (outside the repository). Files
 * already there with the right hash are kept. Never writes into public/: the
 * models are not part of the app's build.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = 'https://firefox.settings.services.mozilla.com/v1';
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const table = JSON.parse(readFileSync(join(REPO, 'src/translate/models.json'), 'utf8')).pairs;

function parseArgs(argv) {
  const options = { out: join(homedir(), 'hilight-translation-models'), directions: ['to', 'from'], languages: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out') options.out = resolve(argv[++i] ?? '');
    else if (arg === '--to-english') options.directions = ['to'];
    else if (arg === '--from-english') options.directions = ['from'];
    else if (arg === '--help' || arg === '-h') {
      console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
      process.exit(0);
    } else if (arg.startsWith('-')) throw new Error(`Unknown option ${arg}`);
    else options.languages.push(arg);
  }
  return options;
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const mb = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;

async function json(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const inPublic = relative(join(REPO, 'public'), options.out);
  if (!inPublic.startsWith('..') && !inPublic.startsWith('/')) throw new Error('Refusing to write into public/: the models are hosted apart from the app.');

  const all = [...new Set(Object.keys(table).map((key) => (key.startsWith('en') ? key.slice(2) : key.slice(0, 2))))];
  const languages = options.languages.length ? options.languages : all;
  const unknown = languages.filter((language) => !all.includes(language));
  if (unknown.length) throw new Error(`No models for: ${unknown.join(', ')}. Known: ${all.join(' ')}`);
  const keys = languages.flatMap((language) => [
    ...(options.directions.includes('to') ? [`${language}en`] : []),
    ...(options.directions.includes('from') ? [`en${language}`] : []),
  ]);

  const attachments = (await json(`${SERVER}/`)).capabilities.attachments.base_url;
  const records = (await json(`${SERVER}/buckets/main/collections/translations-models/records`)).data;
  const byHash = new Map(records.filter((record) => record.attachment).map((record) => [record.attachment.hash, record.attachment]));

  let total = 0;
  for (const key of keys) {
    for (const file of table[key].files) {
      const path = join(options.out, key, file.name);
      total += file.size;
      if (existsSync(path) && sha256(readFileSync(path)) === file.sha256) {
        console.log(`have ${key}/${file.name}`);
        continue;
      }
      const attachment = byHash.get(file.sha256);
      if (!attachment) throw new Error(`${key}/${file.name}: Mozilla no longer lists a file with this hash; the app's table needs updating.`);
      const response = await fetch(new URL(attachment.location, attachments));
      if (!response.ok) throw new Error(`${key}/${file.name}: HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length !== file.size || sha256(bytes) !== file.sha256) throw new Error(`${key}/${file.name}: the download does not match its size or hash`);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes);
      console.log(`got  ${key}/${file.name} (${mb(file.size)})`);
    }
  }
  console.log(`\n${keys.length} models, ${mb(total)}, in ${options.out}`);
  console.log('Licence: Mozilla Public License 2.0 (https://github.com/mozilla/firefox-translations-models). Keep a copy of the licence next to the files where you host them.');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
