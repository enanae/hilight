# Keeping readers' words safe through every update

Ane's first promise to readers (15 December 2026): HiLight will keep changing, but no change may cost a reader their marked words, their places in books, their books, or a working app. This file lists what could break that promise, the guard against each, and the rules every change follows. The report page with the same list is at https://claude.ai/artifact/MUb7rMkzMustpwkJmkgAGy. [`recovery.md`](recovery.md) says what to do when a bad version has already gone out.

## Rules for every change

1. **Stored data only gains.** A new version reads everything every earlier version wrote. A change of format writes the new form and leaves the old one where it is until the new one is written and read back. Only the places listed in `tests/stored-deletes.test.ts` may delete a stored value, each with its reason.
2. **A database version only goes up, and an upgrade only adds** stores and indexes. It never deletes a store or rewrites rows.
3. **A change to how anything is stored adds a golden copy** (`tests/fixtures/golden/`, made with `scripts/make-golden-fixture.ts`). `tests/format-fingerprint.test.ts` fails until it does.
4. **Backup files stay `backup: 1` and only gain fields**, so that an older version of the app still opens a file made by a newer one, leaving out what it does not know.
5. **The web address changes only through a hand-over.** Browsers keep each site's data under its address, so a move would leave every reader's words behind at the old one. HiLight launches at `enanae.github.io/hilight/` (Ane, 15 Dec). Before any move, the old address must hand every reader's words, places and settings to the new one, and that hand-over must be tested.

## Threats and guards

Worst first, by how many readers each could hurt.

| # | Threat | Guards |
|---|---|---|
| 1 | An update breaks the app for everyone | Type check and unit tests on every pull request and before every deploy. The built app is opened in a browser before it is deployed, and the live site is checked after; a failed live check puts the last good version back. If HiLight cannot start, a plain screen offers Try again and Save my words to a file (safe start, in `index.html`, needs none of the app's code). The device keeps the previous version until the new one has started once |
| 2 | The web address changes after launch | Rule 5 and Must 1.13: a tested hand-over page before any move. Every GitHub Pages project on `enanae.github.io` shares that address's storage, so no other project there may clear or fill it |
| 3 | A new version cannot read the old version's data | Rules 1 to 3. `tests/golden-data.test.ts` loads every golden copy into today's code, from the device and from its backup file |
| 4 | A buggy update damages words | Before a new version first runs, a copy of the reader's data is kept on the device (the last three versions), listed in Backups. Recent changes with Undo. Database writes are all or nothing |
| 5 | An old backup file no longer opens | Rule 4. Every golden copy's backup file is restored into an empty browser in `tests/golden-data.test.ts` |
| 6 | The browser deletes the site's data | `navigator.storage.persist()`, a note with Back up now when the browser makes no promise, the backup reminder, the Home Screen invitation on iPhone, an empty start page that offers to open a backup |
| 7 | An old tab keeps running after an update | Other open tabs ask the reader to reload once another tab has moved to the new version, with a Reload button |
| 8 | Storage full or refused | Changes wait in memory and are tried again every 20 seconds; the reader is told what was not saved; a warning when the device is nearly full |
| 9 | Two tabs or two devices disagree | Two tabs share each word as it is marked; the newer change wins and a date in the future never wins; a list of clashes when a copy is opened |
| 10 | A crash in the middle of saving, or a clock change | Each word is one all-or-nothing write; dates from the future never win a clash; changes are saved when Safari puts the page away. A backup being added is kept until all of it is in (`src/app/backup-under-way.ts`): closed in the middle, HiLight adds the rest at the next start, before the reader can change anything, or says that part of it is missing |
