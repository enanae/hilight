/**
 * Every setting a backup holds comes back (code health week, 23 Dec 2026, before backup.ts is split up): each has a
 * value here that a new device does not have, the whole file is restored on an empty device, and a backup made there
 * holds the same. backup-every-key.test.ts checks that every stored name is in a backup or left out on purpose; this
 * checks that none of those in it is lost on the way. A setting added to backups needs a value here.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { BACKED_UP_SETTINGS, makeBackup, restoreBackup } from '../src/app/backup';
import { CHOSEN, fileWith } from './chosen-settings';

/** Not put back as they are, each for a reason tested elsewhere. */
const NOT_AS_THEY_ARE: Record<string, string> = {
  dictionaries: 'in the file, never restored from it (backup.test.ts)',
  wordsMovedToPack: 'taken in with the words it is about (marked-without-pack.test.ts)',
  markedWithoutPack: 'taken in with the words it is about (marked-without-pack.test.ts)',
  bothJapanesePacks: 'read again with the Japanese words (both-japanese-packs.test.ts)',
};

beforeEach(() => {
  localStorage.clear();
});

describe('every setting in a backup', () => {
  it('has a value in this test, or a reason not to', () => {
    const named = [...Object.keys(CHOSEN), ...Object.keys(NOT_AS_THEY_ARE)];
    expect([...BACKED_UP_SETTINGS].sort()).toEqual(named.sort());
  });

  it('is one a new device does not have, so that the next test proves it was restored', async () => {
    const { settings } = JSON.parse(JSON.stringify(await makeBackup())) as { settings: Record<string, unknown> };
    const already = Object.keys(CHOSEN).filter((name) => name in settings && name !== 'backupTimes' && JSON.stringify(settings[name]) === JSON.stringify(CHOSEN[name]));
    expect(already).toEqual([]);
  });

  it('is in the next backup made on the device it was restored to, with the same value', async () => {
    await restoreBackup(fileWith(CHOSEN));
    const { settings } = JSON.parse(JSON.stringify(await makeBackup())) as { settings: Record<string, unknown> };
    for (const [name, value] of Object.entries(CHOSEN)) expect.soft({ [name]: settings[name] }).toEqual({ [name]: value });
  });

  it('is kept when the same backup is added a second time', async () => {
    await restoreBackup(fileWith(CHOSEN));
    const once = (await makeBackup()).settings;
    await restoreBackup(fileWith(CHOSEN));
    expect((await makeBackup()).settings).toEqual(once);
  });

  it('leaves the word panel as it is where the backup is from a version without one', async () => {
    const { wordPanel, ...earlier } = CHOSEN;
    await restoreBackup(fileWith(earlier));
    expect(JSON.parse(JSON.stringify((await makeBackup()).settings))).not.toHaveProperty('wordPanel');
    await restoreBackup(fileWith({ wordPanel }));
    await restoreBackup(fileWith(earlier));
    expect((await makeBackup()).settings).toMatchObject({ wordPanel });
  });
});
