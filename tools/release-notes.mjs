// Prints the notes of one version from docs/release-notes.md, without its "## HiLight x.y.z" heading, for the GitHub
// release that .github/workflows/release.yml publishes when the version in package.json changes (docs/releasing.md).
//   node tools/release-notes.mjs            the version in package.json
//   node tools/release-notes.mjs 2.1.0      another version
// A picture is named in the notes by where it lies beside them (release-pictures/2.6.0/…), so that it shows wherever the
// notes are read in the repository. A release lies elsewhere, so there it gets its whole address, at the version's tag.
import { readFileSync } from 'node:fs';

/** The text under "## HiLight <version>", up to the next version's heading; null when the notes have no such version. */
export function notesFor(notes, version) {
  const sections = notes.split(/^## /m).slice(1);
  const section = sections.find((s) => s.startsWith(`HiLight ${version}\n`));
  return section ? section.slice(section.indexOf('\n') + 1).trim() : null;
}

const PICTURE = /(!\[[^\]]*\]\()(release-pictures\/)/g;

/** The notes with the whole address of every picture. */
export function withPictureAddresses(notes, version) {
  return notes.replace(PICTURE, `$1https://raw.githubusercontent.com/enanae/hilight/v${version}/docs/$2`);
}

function main() {
  const version = process.argv[2] ?? JSON.parse(readFileSync('package.json', 'utf8')).version;
  const notes = notesFor(readFileSync('docs/release-notes.md', 'utf8'), version);
  if (notes === null) {
    console.error(`docs/release-notes.md has no "## HiLight ${version}" section.`);
    process.exit(1);
  }
  console.log(withPictureAddresses(notes, version));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
