# Releasing a version

HiLight gets a new version number every Friday, with notes on what changed that week. Readers see the number at the end of Help, next to a Release notes button, and every problem report names it.

## The numbers

- **Every Friday** the middle number goes up by one and the last goes back to 0: 2.1.0, then 2.2.0.
- **An urgent fix between Fridays** that readers should know about raises only the last number: 2.1.1. Its notes may be a single line.
- **The first number** goes up only for a change readers must act on, such as a move to a new web address.

## Each Friday

Only what is on `main` reaches readers ([`branches.md`](branches.md)). While a sprint's work waits on `dev`, the Friday version holds the week's urgent fixes, which went into `main` directly (Ane, 20 Dec 2026: "urgent fixes still go in on Fridays"). A week with no urgent fix on `main` has no Friday version. When `dev` is released, the version is raised in `dev` first, with notes on everything it brings, and the Friday version pull request goes into `main` like an urgent fix.

1. List what reached `main` since the last version: `git log v<last version>..origin/main --format='%s'`.
2. Write a new section at the top of [`release-notes.md`](release-notes.md), under `## HiLight <new version>`, starting with the line `Released on <day> <month> <year>, with the changes from <first day> to <last day>.`
   - Write for readers, not for us: what they can now do or will notice, in plain English (style guide 2.9 and [`interface-text.md`](interface-text.md)). Leave out tests, tooling, the website's internals and changes that were undone in the same week.
   - Group the lines under the same headings as the last version where they fit (Grammar and phrases, Reading, Languages, Keeping your words safe, Other). At least three headings and ten lines.
   - Add a before and after picture or GIF only for a change that is really nice to see (Ane, 29 Dec 2026), two or three at most. Take them with the free books, put them in `docs/release-pictures/<new version>/`, and name them in the notes as `release-pictures/<new version>/<file>`. They are not part of the app's own download.
   - Send the new section to the thread that checks reader text by hand before merging.
3. Set the new version in `package.json` and `package-lock.json` (`npm version <new version> --no-git-tag-version`).
4. Open one pull request with both changes. `tests/release-notes.test.ts` checks that the notes are headed by the version in `package.json`.
5. Once it merges, [`release.yml`](../.github/workflows/release.yml) tags the commit `v<new version>` and publishes a GitHub release with the same notes. Check it at <https://github.com/enanae/hilight/releases>.
6. In `dev`, fetch the new tag (`git fetch origin tag v<new version>`), run `node tools/reworded-definitions.mjs --released <new version>`, and commit the file it writes. From then on, `tests/reworded-definitions.test.ts` fails when one of HiLight's own definitions gets another text and `src/dictionary/reworded/` does not say what it was before: a definition a reader picked is kept as its text, and would be lost. `node tools/reworded-definitions.mjs` prints the texts that need a line.

The same run then measures the code and its tests, and adds a row to [the table of measurements](https://github.com/enanae/hilight/tree/measurements) ([`code-measures.md`](code-measures.md)).

To see one version's notes as the release will show them: `node tools/release-notes.mjs 2.1.0`.
