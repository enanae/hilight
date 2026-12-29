#!/usr/bin/env node
/**
 * Download the built-in voices that Listen can use (src/voice/voices.json) from
 * sherpa-onnx's model releases on GitHub, which repackage the Piper voices and
 * Supertonic 3, and lay them out for hosting:
 *
 *   <folder>/site-<n>/<voice>/<file>   e.g. <folder>/site-1/no_NO-talesyntese-medium/no_NO-talesyntese-medium.onnx
 *
 * The voices come to more than the 1 GB a GitHub Pages site may hold, so the
 * table puts each voice on one of a few sites (its "site" number): upload each
 * site-<n> folder to its own host that sends Access-Control-Allow-Origin, and
 * build the app with VITE_VOICES set to the sites' addresses, in order and
 * separated by commas.
 *
 * Usage:
 *   node scripts/fetch-voices.mjs [--out <folder>] [--write-table] [language ...]
 *
 * With --write-table the script also writes each file's size and SHA-256, the
 * voice's licence (from its model card) and the site it goes on into
 * src/voice/voices.json. The default folder is ~/hilight-voices (outside the
 * repository). Never writes into public/: the voices are not part of the build.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RELEASES = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models';
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TABLE = join(REPO, 'src/voice/voices.json');
/** A GitHub Pages site may hold 1 GB; each site is filled to this much, to leave room for its licence files. */
const SITE_BYTES = 950e6;

/** The voice for each language: a Piper voice of its own, or the shared Supertonic 3 model. */
const CHOICES = {
  en: 'en_GB-alba-medium',
  fr: 'fr_FR-siwis-medium',
  de: 'de_DE-thorsten-medium',
  vi: 'vi_VN-vais1000-medium',
  tr: 'tr_TR-fahrettin-medium',
  nl: 'nl_NL-ronnie-medium',
  nb: 'no_NO-talesyntese-medium',
  da: 'da_DK-talesyntese-medium',
  // Supertonic 3 where no Piper voice may be shared: Piper's Arabic and Italian voices name no licence, and its Hindi
  // ones allow no commercial use. Chinese and Thai have neither (the one Chinese Piper voice names no licence).
  ar: 'supertonic-3',
  hi: 'supertonic-3',
  it: 'supertonic-3',
  ko: 'supertonic-3',
  ja: 'supertonic-3',
  // Ane's choice (28 Dec 2026). A speech recogniser understood 1 of 46 single words from the Piper voice
  // (fi_FI-harri-medium), and 40 from Supertonic's voice 7, which reads Finnish (SPEAKERS in src/voice/supertonic.ts).
  fi: 'supertonic-3',
  // Ane's choice too (28 Dec 2026), after hearing both: of 40 single words, a speech recogniser understood 5 to 16 from
  // the Piper voices of these languages, and 20 to 37 from Supertonic.
  es: 'supertonic-3',
  pt: 'supertonic-3',
  ru: 'supertonic-3',
  pl: 'supertonic-3',
  sv: 'supertonic-3',
  uk: 'supertonic-3',
};
/** The voice on an iPhone or iPad, which has no room for Supertonic, for languages that also have a Piper voice. */
const ON_IPHONE = {
  es: 'es_ES-davefx-medium',
  pt: 'pt_BR-faber-medium',
  ru: 'ru_RU-dmitri-medium',
  pl: 'pl_PL-gosia-medium',
  sv: 'sv_SE-nst-medium',
  // The small one: 20 MB, and as clear to a speech recogniser as the 77 MB uk_UA-ukrainian_tts-medium (24 Dec 2026).
  uk: 'uk_UA-lada-x_low',
};
/**
 * The voice a language had before, for a reader who has it on a computer and has not downloaded the new one: it goes on
 * reading, and is never downloaded any more. A language in ON_IPHONE had that voice before.
 */
const EARLIER = {
  fi: 'fi_FI-harri-medium',
};
/** Files of our own that go beside a voice: the stressed vowels of its words (src/voice/stress.ts), and its licence where that asks to travel along. */
const ADDED_FILES = {
  'uk_UA-lada-x_low': { 'stress.txt': 'scripts/voice-stress/uk.txt', LICENSE: 'scripts/voice-licences/lada.txt' },
};
const SUPERTONIC = {
  archive: 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11',
  files: ['duration_predictor.int8.onnx', 'text_encoder.int8.onnx', 'vector_estimator.int8.onnx', 'vocoder.int8.onnx', 'tts.json', 'unicode_indexer.bin', 'voice.bin', 'LICENSE'],
  licence: 'OpenRAIL-M (model), MIT (code), Supertone Inc.',
};

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const mb = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;

function parseArgs(argv) {
  const options = { out: join(homedir(), 'hilight-voices'), writeTable: false, languages: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out') options.out = resolve(argv[++i] ?? '');
    else if (arg === '--write-table') options.writeTable = true;
    else if (arg === '--help' || arg === '-h') {
      console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
      process.exit(0);
    } else if (arg.startsWith('-')) throw new Error(`Unknown option ${arg}`);
    else options.languages.push(arg);
  }
  return options;
}

/** The archive's files, unpacked into a fresh folder: the caller removes it. */
async function unpack(archive) {
  const response = await fetch(`${RELEASES}/${archive}.tar.bz2`);
  if (!response.ok) throw new Error(`${archive}: HTTP ${response.status}`);
  const folder = mkdtempSync(join(tmpdir(), 'hilight-voice-'));
  writeFileSync(join(folder, 'archive.tar.bz2'), Buffer.from(await response.arrayBuffer()));
  execFileSync('tar', ['-xjf', 'archive.tar.bz2'], { cwd: folder });
  return { folder, root: join(folder, archive) };
}

/** What a Piper voice's model card says of its data's licence. */
const licenceOf = (card) => /License:\s*(.+)/i.exec(card)?.[1]?.trim() ?? 'not stated';

async function voiceFiles(voice) {
  if (voice === 'supertonic-3') {
    const { folder, root } = await unpack(SUPERTONIC.archive);
    return { folder, root, names: SUPERTONIC.files, licence: SUPERTONIC.licence };
  }
  const { folder, root } = await unpack(`vits-piper-${voice}`);
  const card = existsSync(join(root, 'MODEL_CARD')) ? readFileSync(join(root, 'MODEL_CARD'), 'utf8') : '';
  const added = ADDED_FILES[voice] ?? {};
  for (const [name, file] of Object.entries(added)) copyFileSync(join(REPO, file), join(root, name));
  const names = [`${voice}.onnx`, `${voice}.onnx.json`, 'MODEL_CARD', ...Object.keys(added)].filter((name) => existsSync(join(root, name)));
  return { folder, root, names, licence: licenceOf(card) };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const inPublic = relative(join(REPO, 'public'), options.out);
  if (!inPublic.startsWith('..') && !inPublic.startsWith('/')) throw new Error('Refusing to write into public/: the voices are hosted apart from the app.');
  const languages = options.languages.length > 0 ? options.languages : Object.keys(CHOICES);
  const table = existsSync(TABLE) ? JSON.parse(readFileSync(TABLE, 'utf8')) : { source: '', languages: {}, onIPhone: {}, earlier: {}, voices: {} };
  table.source = `sherpa-onnx GitHub releases, tag tts-models (${RELEASES}), read ${new Date().toISOString().slice(0, 10)}`;
  const done = new Set();
  const siteBytes = [];
  const wanted = languages.flatMap((language) => {
    if (!CHOICES[language]) throw new Error(`No voice chosen for ${language}`);
    table.languages[language] = CHOICES[language];
    if (ON_IPHONE[language]) table.onIPhone[language] = ON_IPHONE[language];
    if (EARLIER[language]) table.earlier[language] = EARLIER[language];
    return [CHOICES[language], ON_IPHONE[language], EARLIER[language]].filter(Boolean).map((voice) => ({ language, voice }));
  });
  for (const { language, voice } of wanted) {
    if (done.has(voice)) continue;
    done.add(voice);
    const { folder, root, names, licence } = await voiceFiles(voice);
    try {
      const files = names.map((name) => {
        const bytes = readFileSync(join(root, name));
        return { name, size: bytes.length, sha256: sha256(bytes) };
      });
      const bytes = files.reduce((sum, file) => sum + file.size, 0);
      let site = siteBytes.findIndex((used) => used + bytes <= SITE_BYTES);
      if (site < 0) site = siteBytes.push(0) - 1;
      siteBytes[site] += bytes;
      const target = join(options.out, `site-${site + 1}`, voice);
      mkdirSync(target, { recursive: true });
      for (const name of names) copyFileSync(join(root, name), join(target, name));
      table.voices[voice] = { engine: voice === 'supertonic-3' ? 'supertonic' : 'piper', site: site + 1, licence, files };
      console.log(`${language}: ${voice}, ${mb(bytes)}, site ${site + 1}, licence ${licence}`);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }
  siteBytes.forEach((bytes, i) => console.log(`site-${i + 1}: ${mb(bytes)}`));
  if (options.writeTable) writeFileSync(TABLE, `${JSON.stringify(table, null, 1)}\n`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
