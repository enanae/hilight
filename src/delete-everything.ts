/**
 * Delete everything HiLight keeps on this device (R16 D3): words, phrases, notes, books and reading places, practice,
 * the reading log and every setting, and the downloaded language packs and tables. The app's own files stay, so that
 * it still opens offline.
 *
 * The press asks for it and reloads (`askToDeleteEverything`); the deleting happens on the next start, here, before
 * any other module reads a stored value or opens a database (main.tsx imports this first). A database deleted then has
 * no connection open, and an open asked for later waits behind the delete.
 */

import { noteTabBook } from './tab-book';
import { forgetLaterWrites } from './storage';

/** Kept for one reload, in the tab that asked. */
const ASKED_KEY = 'hilight-delete-everything';

/** The databases the app opens, for a browser that cannot list them. */
const DATABASES = ['hilight-vocab', 'hilight-library', 'hilight-notes', 'hilight-phrases', 'hilight-changes', 'hilight-diary', 'hilight-practice', 'hilight-copies', 'hilight-backup-under-way'];

/** The app's own files (the offline copy of the app itself): kept. */
const APP_CACHE_PREFIX = 'hilight-app-';

/** Ask for everything to be deleted, and start again. */
export function askToDeleteEverything(): void {
  // A store's write that waits would put its key back as the page goes.
  forgetLaterWrites();
  try {
    sessionStorage.setItem(ASKED_KEY, 'yes');
  } catch {
    // Without session storage, everything is deleted now; the open databases go when this page does.
    void deleteEverythingNow();
  }
  location.reload();
}

/** The local and session storage keys of the app: every one starts with "hilight". */
function clearStoredValues(): void {
  // A store's write that waits would put its key back after the page goes.
  forgetLaterWrites();
  noteTabBook(null);
  for (const store of [localStorage, sessionStorage]) {
    try {
      for (const key of Object.keys(store)) if (key.startsWith('hilight')) store.removeItem(key);
    } catch {
      // Storage refused: nothing kept there to delete.
    }
  }
}

function deleteDatabase(name: string): void {
  try {
    indexedDB.deleteDatabase(name);
  } catch {
    // No IndexedDB: nothing kept there.
  }
}

async function deleteEverythingNow(): Promise<void> {
  // At once, before anything is awaited: the app's own databases are then deleted before any open asks for them.
  clearStoredValues();
  for (const name of DATABASES) deleteDatabase(name);
  // Any other of its databases a browser can list.
  const listed = typeof indexedDB?.databases === 'function' ? await indexedDB.databases().catch(() => []) : [];
  for (const { name } of listed) if (name?.startsWith('hilight') && !DATABASES.includes(name)) deleteDatabase(name);
  if (typeof caches !== 'undefined') {
    const keys = await caches.keys().catch(() => [] as string[]);
    await Promise.all(keys.filter((key) => key.startsWith('hilight') && !key.startsWith(APP_CACHE_PREFIX)).map((key) => caches.delete(key).catch(() => false)));
  }
}

// On start: delete, at once for what is read at once (stored values), and the rest in order before it is opened.
try {
  if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(ASKED_KEY) === 'yes') {
    sessionStorage.removeItem(ASKED_KEY);
    void deleteEverythingNow();
  }
} catch {
  // Session storage refused: nothing was asked here.
}
