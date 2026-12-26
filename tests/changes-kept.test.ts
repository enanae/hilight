// @vitest-environment node
// Keeping a change to many words for a later undo (src/vocab/changes.ts) when something goes wrong meanwhile.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Level } from '../src/types';
import { changesVersion, dropWords, forgetChange, KEEP_CHANGES_MS, listChanges, onChangeKept, recordChange } from '../src/vocab/changes';

const DAY = 86_400_000;
const T = new Date(2026, 11, 7, 12).getTime();
const NOT_MARKED: readonly { word: string; level: Level }[] = [{ word: 'casa', level: 0 }, { word: 'gato', level: 0 }];
const toKnown = () => 2 as Level;

/** Keep a change that made casa and gato Known. */
const keepOne = (at = T) => recordChange('es', { kind: 'forget' }, NOT_MARKED, toKnown, at);

/** The database refuses this many transactions, as Safari does after it dropped the connection while the page was away. */
function refuseTransactions(times: number, error = () => new DOMException('The database connection is closing.', 'InvalidStateError')) {
  const original = IDBDatabase.prototype.transaction;
  let left = times;
  return vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, ...args: Parameters<IDBDatabase['transaction']>) {
    if (left-- > 0) throw error();
    return original.apply(this, args);
  });
}

beforeEach(async () => {
  for (const change of await listChanges(T)) await forgetChange(change.id);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a change to many words', () => {
  it('is told to those who listen until they stop listening', async () => {
    const heard: string[] = [];
    const stop = onChangeKept((language, cause, words) => heard.push(`${language} ${cause} ${words.length}`));
    await keepOne();
    stop();
    await keepOne();
    expect(heard).toEqual(['es forget 2']);
  });

  it('is kept even when one who listens fails', async () => {
    const stop = onChangeKept(() => {
      throw new Error('broken');
    });
    expect(await keepOne()).not.toBeNull();
    stop();
    expect(await listChanges(T)).toHaveLength(1);
  });

  it('is kept on a new connection when the browser has dropped the old one', async () => {
    await keepOne(T - DAY);
    refuseTransactions(1);
    expect(await keepOne()).not.toBeNull();
    expect(await listChanges(T)).toHaveLength(2);
  });

  it('gives no undo, and does not fail, when the database keeps refusing', async () => {
    refuseTransactions(Infinity);
    expect(await keepOne()).toBeNull();
    // The list is empty rather than an error, and taking a change away does nothing.
    expect(await listChanges(T)).toEqual([]);
    await expect(forgetChange('1')).resolves.toBeUndefined();
    await expect(dropWords('1', ['casa'])).resolves.toBeUndefined();
  });

  it('goes after 30 days, when the next change is kept', async () => {
    const old = await keepOne();
    const later = T + KEEP_CHANGES_MS + DAY;
    const recent = await keepOne(later);
    expect((await listChanges(later)).map((change) => change.id)).toEqual([recent]);
    // Gone from the database too, not only left out of the list.
    expect((await listChanges(T)).map((change) => change.id)).not.toContain(old);
  });
});

describe('taking words out of a change', () => {
  it('removes the change once none of its words is left', async () => {
    const id = await keepOne();
    await dropWords(id, ['casa']);
    expect((await listChanges(T))[0]!.words.map((word) => word.word)).toEqual(['gato']);
    await dropWords(id, ['gato']);
    expect(await listChanges(T)).toEqual([]);
  });

  it('changes nothing without a change to take them from', async () => {
    await keepOne();
    const before = changesVersion.value;
    await dropWords(null, ['casa']);
    await dropWords('no such change', ['casa']);
    expect(changesVersion.value).toBe(before);
    expect((await listChanges(T))[0]!.words).toHaveLength(2);
  });
});
