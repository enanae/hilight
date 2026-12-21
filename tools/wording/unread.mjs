// Lists reader text that has not been read by hand yet (coordinator, 21 Dec 2026: text was missed because each thread
// had to remember to send it to the text check). Every sentence that was read is kept as a short hash in
// tools/wording/read-text.txt. This lists the app text (extract.mjs) and the lines of the release notes and README whose
// hash is not there.
//
// Usage:
//   node tools/wording/unread.mjs --ts <typescript@5 lib/typescript.js>             list what is unread
//   node tools/wording/unread.mjs --ts <...> --check                                 the same, and fail if any
//   node tools/wording/unread.mjs --ts <...> --mark-read                             after reading: record it all as read
// The check runs only on the pull request that takes dev into main (checks.yml), so an urgent fix straight to main is
// not held up; its text is read straight afterwards.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const READ_FILE = 'tools/wording/read-text.txt';
const MARKDOWN = ['docs/release-notes.md', 'README.md'];

function option(name) {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
}

/** True for a string that a reader could see, not a class list, selector, file name or key. */
export function readerText(text) {
  if (!/[A-Za-z]{2}/.test(text)) return false;
  // One token: a key, file, class or id is left out; a label such as "Copy" or "Other" is kept.
  if (/^[\w./{}…@*-]+$/.test(text) && (/[-_./{}@*]|^[a-z]|[a-z][A-Z]|^[A-Z0-9]+$/.test(text))) return false;
  if (text.split(/\s+/).every((token) => /[-_./=[\]]/.test(token) || /^\{…\}$/.test(token))) return false; // class lists
  if (/^<[^>]+>(\{…\}|<[^>]+>)*$/.test(text)) return false; // markup with no words of its own
  return true;
}

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 12);

function appText(ts) {
  const out = join(tmpdir(), `unread-${process.pid}.jsonl`);
  execFileSync(process.execPath, ['tools/wording/extract.mjs', '--ts', ts, '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] });
  return readFileSync(out, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((entry) => readerText(entry.text))
    .map((entry) => ({ where: `${entry.file}:${entry.line}`, text: entry.text }));
}

function markdownText() {
  return MARKDOWN.filter(existsSync).flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .map((line, i) => ({ where: `${file}:${i + 1}`, text: line.trim() }))
      .filter((entry) => readerText(entry.text)),
  );
}

const ts = option('--ts') ?? process.env.WORDING_TS;
if (!ts) throw new Error('Pass --ts <path to typescript@5 lib/typescript.js> (see extract.mjs)');
const all = [...appText(ts), ...markdownText()];

if (process.argv.includes('--mark-read')) {
  const hashes = [...new Set(all.map((entry) => hash(entry.text)))].sort();
  writeFileSync(READ_FILE, `${hashes.join('\n')}\n`);
  console.log(`Recorded ${hashes.length} strings as read in ${READ_FILE}.`);
} else {
  const read = new Set(existsSync(READ_FILE) ? readFileSync(READ_FILE, 'utf8').split('\n') : []);
  const unread = all.filter((entry) => !read.has(hash(entry.text)));
  for (const entry of unread) console.log(`${entry.where}  ${entry.text}`);
  console.log(`\n${unread.length} strings not read by hand yet.`);
  if (unread.length > 0) {
    console.log('Send them to the thread "Check every new sentence by hand". Once they are read and fixed, run this with --mark-read and commit tools/wording/read-text.txt.');
    if (process.argv.includes('--check')) process.exit(1);
  }
}
