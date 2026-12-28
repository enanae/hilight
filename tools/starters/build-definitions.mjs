/**
 * Builds the starter books' own definitions (definitions.ts), four languages at a time:
 *
 *   node tools/starters/build-definitions.mjs            every language
 *   node tools/starters/build-definitions.mjs uk th      these
 *
 * Run it after a starter book or a downloadable dictionary changed (tests/starter-definitions.test.ts says so), and
 * after a change to how words are split or looked up: a word that is not in the file is only slower, never wrong.
 */
import { execFile, execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { promisify } from 'node:util';

const AT_ONCE = 4;
const run = promisify(execFile);
const every = readdirSync('public/starters').flatMap((name) => /^([a-z]{2})\.epub$/u.exec(name)?.[1] ?? []);
const waiting = process.argv.length > 2 ? process.argv.slice(2) : every;

execFileSync('npx', ['rolldown', '-c', 'tools/starters/definitions.config.mjs']);

async function buildNext() {
  for (let language = waiting.shift(); language; language = waiting.shift()) {
    const { stdout } = await run('node', ['--import', './tools/compare-lookups/browser-parts.mjs', '/tmp/starter-definitions.mjs', language], { maxBuffer: 1 << 26 });
    process.stdout.write(stdout);
  }
}

await Promise.all(Array.from({ length: AT_ONCE }, buildNext));
