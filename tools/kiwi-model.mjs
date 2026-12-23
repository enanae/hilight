#!/usr/bin/env node
/**
 * Fetch the Kiwi Korean analyser's model files into public/kiwi/<version>/,
 * where the build copies them so the app downloads them from HiLight's own
 * site. The files are too big for git (the language model alone is 36 MB),
 * so they are not committed: the deploy workflow runs this before testing and
 * building, and so does a developer once (npm run kiwi-model).
 *
 * The files come from kiwipiepy_model's source archive on PyPI (Apache
 * licence 2.0, by bab2min), checked against its SHA-256 before anything is
 * unpacked. Files already in place are left alone.
 *
 * Usage: node tools/kiwi-model.mjs [destination folder]
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const list = JSON.parse(readFileSync(join(root, 'src/text/analysers/kiwi-files.json'), 'utf8'));
const KIWI_MODEL_VERSION = list.version;
const KIWI_MODEL_FILES = list.files.map((file) => file.name);

const ARCHIVE = {
  url: 'https://files.pythonhosted.org/packages/06/1b/9bded3c32a52abd34cf4fe236afed4849ebbb2ab3e2b5b495d450e6be311/kiwipiepy_model-0.21.0.tar.gz',
  sha256: '046fd96bfc1d7487fc8f0eebf0b8e7f24c5c41e1ff2fb4a72ae77e9f9ca2d459',
  folder: `kiwipiepy_model-${KIWI_MODEL_VERSION}/kiwipiepy_model`,
};

const destination = process.argv[2] ?? join(root, 'public', 'kiwi', KIWI_MODEL_VERSION);
const missing = KIWI_MODEL_FILES.filter((name) => !existsSync(join(destination, name)));
if (missing.length === 0) {
  console.log(`Kiwi model ${KIWI_MODEL_VERSION}: already in ${destination}`);
  process.exit(0);
}

const response = await fetch(ARCHIVE.url);
if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
const digest = createHash('sha256').update(bytes).digest('hex');
if (digest !== ARCHIVE.sha256) throw new Error(`Unexpected archive: SHA-256 ${digest}, wanted ${ARCHIVE.sha256}`);

const work = mkdtempSync(join(tmpdir(), 'kiwi-model-'));
try {
  const archive = join(work, 'model.tar.gz');
  writeFileSync(archive, bytes);
  execFileSync('tar', ['-xzf', archive, '-C', work, ...missing.map((name) => `${ARCHIVE.folder}/${name}`)]);
  mkdirSync(destination, { recursive: true });
  // Copied, not moved: the temporary folder can be on another disk (in a container on GitHub).
  for (const name of missing) copyFileSync(join(work, ARCHIVE.folder, name), join(destination, name));
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(`Kiwi model ${KIWI_MODEL_VERSION}: ${missing.length} files into ${destination}`);
