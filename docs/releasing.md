# Releasing a version

HiLight gets a new version number every Friday, with notes on what changed that week. Readers see the number at the end of Help, next to a Release notes button, and every problem report names it.

## The numbers

- **Every Friday** the middle number goes up by one and the last goes back to 0: 2.1.0, then 2.2.0.
- **An urgent fix between Fridays** that readers should know about raises only the last number: 2.1.1.
- **The first number** goes up only for a change readers must act on, such as a move to a new web address.

## Each Friday

While a sprint's work waits on `dev` ([`branches.md`](branches.md)), readers get nothing new, so there is no Friday version that week. The version is raised in the pull request that takes `dev` into `main`, with notes on everything it brings.

1. List what reached `main` since the last version: `git log v<last version>..origin/main --format='%s'`.
2. Write a new section at the top of [`release-notes.md`](release-notes.md), under `## HiLight <new version>`, starting with the line `Released on <day> <month> <year>, with the changes from <first day> to <last day>.`
   - Write for readers, not for us: what they can now do or will notice, in plain English (style guide 2.9 and [`interface-text.md`](interface-text.md)). Leave out tests, tooling, the website's internals and changes that were undone in the same week.
   - Group the lines under the same headings as the last version where they fit (Grammar and phrases, Reading, Languages, Keeping your words safe, Other). At least three headings and ten lines.
   - Send the new section to the thread that checks reader text by hand before merging.
3. Set the new version in `package.json` and `package-lock.json` (`npm version <new version> --no-git-tag-version`).
4. Open one pull request with both changes. `tests/release-notes.test.ts` checks that the notes are headed by the version in `package.json`.
5. Once it merges, [`release.yml`](../.github/workflows/release.yml) tags the commit `v<new version>` and publishes a GitHub release with the same notes. Check it at <https://github.com/enanae/hilight/releases>.

To see one version's notes as the release will show them: `node tools/release-notes.mjs 2.1.0`.
