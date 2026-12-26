import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { finishBackup, restoreBackupFile } from '../src/app/backup';
import { BACKUP_UNDER_WAY_KEY, backupLeftUnderWay, backupOnceKept } from '../src/app/backup-under-way';
import * as practice from '../src/practice/store';
import { toasts } from '../src/app/state';
import { vocabulary } from '../src/vocab/vocabulary';

const NEVER = new Promise<never>(() => {});
const noSwitch = async () => {};
const OLD = Date.parse('2026-11-01');

let language = 0;
/** Each test has words in a language of its own, so that none finds another's. */
const LANGUAGES = ['es', 'fr', 'it', 'pt', 'nl', 'sv', 'da'];

function backupFile(code: string): File {
  const words = [{ language: code, word: 'sol', level: 1, changed: OLD }];
  const record = { box: 1, due: OLD };
  return new File([JSON.stringify({ app: 'hilight', backup: 1, created: new Date(OLD).toISOString(), words, practice: { [code]: { sol: record } }, settings: {} })], 'mine.json');
}

/** Add the backup, and stop for good once the words are in, as when HiLight is closed there. */
async function closedAfterTheWords(file: File, ask?: Parameters<typeof restoreBackupFile>[3]): Promise<void> {
  const stopped = vi.spyOn(practice, 'mergeRecords').mockReturnValue(NEVER);
  void restoreBackupFile(file, undefined, undefined, ask);
  await vi.waitFor(() => expect(stopped).toHaveBeenCalled());
  stopped.mockRestore();
}

const messages = () => toasts.value.map((t) => t.message);
const levelOf = (code: string, word: string) => vocabulary.saved(code).find((w) => w.word === word)?.level;

describe('a backup that HiLight was closed in the middle of adding', () => {
  let code: string;
  beforeEach(() => {
    code = LANGUAGES[language++]!;
    toasts.value = [];
    localStorage.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  it('is added whole at the next start, and Undo puts back the levels from before all of it', async () => {
    await vocabulary.set(code, [{ word: 'sol', level: 3, changed: OLD - 1 }], { dated: true });
    await closedAfterTheWords(backupFile(code));
    expect(backupLeftUnderWay()).toBe(true);

    await finishBackup(noSwitch);
    expect(messages()).toEqual(['HiLight was closed while your backup was being added. The rest has now been added.']);
    expect(practice.records(code)['sol']).toBeDefined();
    expect(levelOf(code, 'sol')).toBe(1);
    expect(backupLeftUnderWay()).toBe(false);

    const [toast] = toasts.value;
    await (toast as { undo(): Promise<unknown> }).undo();
    expect(levelOf(code, 'sol')).toBe(3);
  });

  it('is not tried a third time: the reader is told that not all of it was added', async () => {
    await closedAfterTheWords(backupFile(code));
    const stopped = vi.spyOn(practice, 'mergeRecords').mockReturnValue(NEVER);
    void finishBackup(noSwitch);
    await vi.waitFor(() => expect(stopped).toHaveBeenCalled());
    stopped.mockRestore();

    await finishBackup(noSwitch);
    expect(messages()).toEqual(['Not all of your backup could be added. To add the rest, open the backup file again on the Backups page.']);
    expect(backupLeftUnderWay()).toBe(false);
  });

  it('is told of when the device had no room to keep the file', async () => {
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...row) {
      if (this.name === 'backup') throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, row);
    });
    await closedAfterTheWords(backupFile(code));
    await finishBackup(noSwitch);
    expect(messages()).toEqual([expect.stringContaining('Not all of your backup could be added')]);
    expect(levelOf(code, 'sol')).toBe(1);
  });

  it('is added whole also when the browser was closed before it wrote the stored values down', async () => {
    await closedAfterTheWords(backupFile(code));
    localStorage.clear();
    expect(await backupOnceKept()).toBe(true);
    await finishBackup(noSwitch);
    expect(messages()).toEqual([expect.stringContaining('The rest has now been added.')]);
    expect(practice.records(code)['sol']).toBeDefined();
  });

  it('is not said to be missing when all of it is in, though an old stored value came back', async () => {
    await closedAfterTheWords(backupFile(code));
    const old = localStorage.getItem(BACKUP_UNDER_WAY_KEY)!;
    await finishBackup(noSwitch);
    toasts.value = [];
    localStorage.setItem(BACKUP_UNDER_WAY_KEY, old);
    await finishBackup(noSwitch);
    expect(messages()).toEqual([]);
    expect(backupLeftUnderWay()).toBe(false);
  });

  it('replaces no words when the reader has marked some since', async () => {
    await closedReplacing(code);
    await vocabulary.set(code, [{ word: 'luna', level: 2 }]);
    await finishBackup(noSwitch);
    expect(levelOf(code, 'luna')).toBe(2);
    expect(messages()).toEqual([expect.stringContaining('Not all of your backup could be added')]);
  });

  it('leaves nothing behind when all of it is added, or when it fails', async () => {
    await restoreBackupFile(backupFile(code));
    expect(localStorage.getItem(BACKUP_UNDER_WAY_KEY)).toBeNull();
    vi.spyOn(practice, 'mergeRecords').mockRejectedValue(new Error('broken'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await restoreBackupFile(backupFile(code));
    expect(localStorage.getItem(BACKUP_UNDER_WAY_KEY)).toBeNull();
  });
});

/** Replace the words with the backup's, and stop for good before the levels are stored. */
async function closedReplacing(code: string): Promise<void> {
  const stopped = vi.spyOn(vocabulary, 'set').mockReturnValue(NEVER);
  void restoreBackupFile(backupFile(code), undefined, undefined, async () => ({ kind: 'replace', language: code }));
  await vi.waitFor(() => expect(stopped).toHaveBeenCalled());
  stopped.mockRestore();
}
