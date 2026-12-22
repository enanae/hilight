/**
 * Makes a golden fixture for tests/golden-data.test.ts (safety epic, S4): the
 * same reader's data, saved by one version of HiLight's own code, as a
 * backup file and as a dump of everything kept on the device.
 *
 * To add a fixture after a change to how anything is stored:
 *   1. git worktree add ../hilight-golden <commit>, and link node_modules in.
 *   2. Copy this file to tests/ there, as make-golden.test.ts. If vitest
 *      refuses the linked node_modules, add server: { fs: { strict: false } }
 *      to that checkout's vite.config.ts.
 *   3. GOLDEN_OUT=/somewhere/backup-x.json GOLDEN_CREATED=<ISO date> npx vitest run tests/make-golden.test.ts
 *   4. Copy backup-x.json and device-x.json to
 *      tests/fixtures/golden/<date>-<n>-<commit>/backup.json and device.json.
 * Not run with the unit tests: it lives outside tests/ on purpose.
 */
import { it } from 'vitest';
import { makeBackup } from '../src/app/backup';
import { vocabulary } from '../src/vocab/vocabulary';
import { phraseStore } from '../src/phrases/store';

it('writes a golden backup', async () => {
  const { writeFileSync } = await import('node:fs');
  localStorage.setItem('hilight-theme', 'sepia');
  localStorage.setItem('hilight-corrections', JSON.stringify({ es: { joins: ['casa blanca'], splits: [], forms: [], names: ['Marta'] } }));
  localStorage.setItem('hilight-book-positions', JSON.stringify([{ book: 'Libro\nAutora', sectionIndex: 2, scrollFraction: 0.5 }]));
  await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }, { word: 'gato', level: 3 }, { word: 'río', level: 4 }]);
  await vocabulary.set('fr', [{ word: 'chat', level: 2 }]);
  await phraseStore.put({
    language: 'es', id: 'no mostraba señales', text: 'no mostraba señales', words: ['no', 'mostraba', 'señales'],
    translation: 'showed no signs', sentence: 'No mostraba señales.', book: 'Libro', level: 1, saved: '2026-11-29T10:00:00.000Z',
  } as never);
  try {
    const where = '../src/notes/notes';
    const { notes } = await import(/* @vite-ignore */ where);
    await notes.set('es', 'casa', 'a house, also home');
  } catch {
    // Before notes existed.
  }
  try {
    // Since 14 Dec: a definition picked by hand and forms left as they are (backed up since then).
    const picks = '../src/app/sense-picks';
    const left = '../src/vocab/forms-left';
    (await import(/* @vite-ignore */ picks)).pickSense('es', 'banco', 'bench');
    (await import(/* @vite-ignore */ left)).leaveForms('es', ['casas']);
  } catch {
    // Before these were kept.
  }
  // A word's and a phrase's place in practice (in localStorage until 22 Dec, since then in a database).
  const practice = await import('../src/practice/store');
  practice.saveRecord('es', 'casa', { box: 2, due: Date.parse('2027-01-01'), step: 3, level: 1, answers: 'rmr' });
  practice.saveRecord('es', 'no mostraba señales', { box: 1, due: Date.parse('2026-12-30'), step: 1, level: 1 }, practice.PHRASE_PRACTICE_KEY);
  const backup = (await makeBackup()) as unknown as Record<string, unknown>;
  backup.created = process.env.GOLDEN_CREATED ?? '2026-12-03T12:00:00.000Z';
  let sealed: Record<string, unknown> = backup;
  try {
    const where = '../src/app/backup-check';
    const { sealBackup } = await import(/* @vite-ignore */ where);
    sealed = await sealBackup(backup);
  } catch {
    // Before backups were sealed.
  }
  writeFileSync(process.env.GOLDEN_OUT!, JSON.stringify(sealed, null, 1) + '\n');
  writeFileSync(process.env.GOLDEN_OUT!.replace('backup-', 'device-'), JSON.stringify(await dumpDevice(), null, 1) + '\n');
});

/** Every IndexedDB database and localStorage key, as this version stored them. */
async function dumpDevice() {
  const databases = [];
  for (const { name, version } of await indexedDB.databases()) {
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      const request = indexedDB.open(name!);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const stores = [];
    for (const storeName of Array.from(db.objectStoreNames)) {
      const store = db.transaction(storeName).objectStore(storeName);
      const all = <T,>(request: IDBRequest<T>) => new Promise<T>((resolve) => (request.onsuccess = () => resolve(request.result)));
      const keys = await all(store.getAllKeys());
      const values = await all(store.getAll());
      stores.push({
        name: storeName,
        keyPath: store.keyPath,
        autoIncrement: store.autoIncrement,
        indexes: Array.from(store.indexNames, (index) => ({ name: index, keyPath: store.index(index).keyPath, multiEntry: store.index(index).multiEntry, unique: store.index(index).unique })),
        rows: store.keyPath === null ? keys.map((key, i) => ({ key, value: values[i] })) : values.map((value) => ({ value })),
      });
    }
    db.close();
    databases.push({ name, version, stores });
  }
  const storage = Object.fromEntries(Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)]));
  return { databases, localStorage: storage };
}
