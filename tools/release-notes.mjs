// Prints the notes of one version from docs/release-notes.md, without its "## HiLight x.y.z" heading, for the GitHub
// release that .github/workflows/release.yml publishes when the version in package.json changes (docs/releasing.md).
//   node tools/release-notes.mjs            the version in package.json
//   node tools/release-notes.mjs 2.1.0      another version
import { readFileSync } from 'node:fs';

/** The text under "## HiLight <version>", up to the next version's heading; null when the notes have no such version. */
export function notesFor(notes, version) {
  const sections = notes.split(/^## /m).slice(1);
  const section = sections.find((s) => s.startsWith(`HiLight ${version}\n`));
  return section ? section.slice(section.indexOf('\n') + 1).trim() : null;
}

function main() {
  const version = process.argv[2] ?? JSON.parse(readFileSync('package.json', 'utf8')).version;
  const notes = notesFor(readFileSync('docs/release-notes.md', 'utf8'), version);
  if (notes === null) {
    console.error(`docs/release-notes.md has no "## HiLight ${version}" section.`);
    process.exit(1);
  }
  console.log(notes);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
