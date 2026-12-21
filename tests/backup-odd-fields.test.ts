/**
 * Backups with odd values in their fields (red-team crash list, 21 Dec 2026): an old file, one edited by hand, or one a
 * sync service changed. Restoring one either says the file can't be read or keeps only what is sound, and afterwards
 * the app can still make a backup that restores again. Seeds are fixed, so a failing one can be run again alone.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { BACKED_UP_SETTINGS, BackupError, makeBackup, restoreBackup } from '../src/app/backup';
// @ts-expect-error A fixture module of the browser tests, written in plain JavaScript.
import { makeFullProfile } from '../e2e/fixtures/full-book.mjs';
// @ts-expect-error Likewise.
import { asRead, oddBackup, oddSettings } from '../e2e/fixtures/odd-backups.mjs';

type Backup = Record<string, unknown>;

let good: Backup;

beforeAll(() => {
  good = (makeFullProfile({ withBook: false }) as { backup: Backup }).backup;
});

/** Restore the file; a BackupError (a message for the reader) is a fine answer, anything else is a fault. */
async function restoredOrRefused(file: unknown): Promise<string | null> {
  try {
    await restoreBackup(file);
    return null;
  } catch (error) {
    return error instanceof BackupError ? null : String((error as Error)?.stack ?? error);
  }
}

/** After a restore: a backup can still be made, and it restores again. */
async function stillMakesABackup(): Promise<string | null> {
  try {
    const made = JSON.parse(JSON.stringify(await makeBackup())) as Backup;
    await restoreBackup(made);
    return null;
  } catch (error) {
    return `making or restoring a backup afterwards: ${String((error as Error)?.stack ?? error)}`;
  }
}

describe('a backup with odd values in its fields', () => {
  it('is restored or refused with a message, for every odd value in every setting', async () => {
    const faults: string[] = [];
    for (const [i, file] of (oddSettings(good, BACKED_UP_SETTINGS) as Backup[]).entries()) {
      const fault = (await restoredOrRefused(asRead(file))) ?? (await stillMakesABackup());
      if (fault) faults.push(`odd value ${i}: ${fault}`);
    }
    expect(faults).toEqual([]);
  }, 120_000);

  it('is restored or refused with a message, with odd values anywhere in it', async () => {
    const faults: string[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const fault = (await restoredOrRefused(asRead(oddBackup(good, seed)))) ?? (await stillMakesABackup());
      if (fault) faults.push(`seed ${seed}: ${fault}`);
    }
    expect(faults).toEqual([]);
  }, 300_000);
});
