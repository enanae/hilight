/**
 * A store of the browser that fails to be read, as Safari's does for a page that was put away (nightly red-team,
 * 25 Dec 2026). A read that fails is not a store with nothing in it.
 */
import { IDBObjectStore } from 'fake-indexeddb';
import { vi } from 'vitest';

export interface FailingRead {
  store: string;
  method: 'get' | 'getAll';
  /** How many reads fail before the store is read again; every one when left out. */
  times?: number;
  /** Only reads of keys that start with this. */
  keyStart?: string;
}

/** Make reads of a store fail until vi.restoreAllMocks(). */
export function failReads({ store, method, times = Infinity, keyStart }: FailingRead): void {
  const read = IDBObjectStore.prototype[method] as (...args: unknown[]) => IDBRequest;
  let left = times;
  vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (this: IDBObjectStore, ...args: unknown[]) {
    const meant = this.name === store && (keyStart === undefined || String(args[0]).startsWith(keyStart));
    if (meant && left-- > 0) throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError');
    return read.apply(this, args);
  } as never);
}
