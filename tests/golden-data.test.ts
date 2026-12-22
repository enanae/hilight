/**
 * Old data always opens (safety epic, S4). Each folder in fixtures/golden (named date, order on that day, commit)
 * holds what one earlier version of HiLight wrote for the same reader: the
 * backup file it saved (backup.json) and everything it kept on the device
 * (device.json: its IndexedDB databases and localStorage). Both are loaded
 * into today's code, which must find the same words, levels, phrase, note,
 * reading place and theme. The files were made by that version's own code
 * (scripts/make-golden-fixture.ts); a change to how anything is stored adds a
 * folder made after it.
 */
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Typed by hand: the project has no @types/node.
const { readdirSync, readFileSync } = await vi.importActual<{
  readdirSync(path: string): string[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('node:fs');

const FOLDER = 'tests/fixtures/golden';
const VERSIONS = readdirSync(FOLDER).filter((name) => /^\d{4}-\d{2}-\d{2}-/.test(name)).sort();

interface StoreDump {
  name: string;
  keyPath: string | string[] | null;
  autoIncrement: boolean;
  indexes: { name: string; keyPath: string | string[]; multiEntry: boolean; unique: boolean }[];
  rows: { key?: IDBValidKey; value: unknown }[];
}
interface DeviceDump {
  databases: { name: string; version: number; stores: StoreDump[] }[];
  localStorage: Record<string, string>;
}

const fixture = <T>(version: string, file: string): T => JSON.parse(readFileSync(`${FOLDER}/${version}/${file}`, 'utf8')) as T;
const hasNotes = (version: string) => Array.isArray(fixture<{ notes?: unknown }>(version, 'backup.json').notes);

/** A browser profile with nothing in it, and today's modules loaded fresh against it. */
async function freshDevice(dump?: DeviceDump) {
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  for (const db of dump?.databases ?? []) await writeDatabase(db);
  for (const [key, value] of Object.entries(dump?.localStorage ?? {})) localStorage.setItem(key, value);
  vi.resetModules();
  return {
    backup: await import('../src/app/backup'),
    state: await import('../src/app/state'),
    vocabulary: (await import('../src/vocab/vocabulary')).vocabulary,
    phrases: (await import('../src/phrases/store')).phraseStore,
    notes: (await import('../src/notes/notes')).notes,
  };
}

function writeDatabase({ name, version, stores }: DeviceDump['databases'][number]): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, version);
    request.onupgradeneeded = () => {
      for (const s of stores) {
        const store = request.result.createObjectStore(s.name, { keyPath: s.keyPath, autoIncrement: s.autoIncrement });
        for (const i of s.indexes) store.createIndex(i.name, i.keyPath, { multiEntry: i.multiEntry, unique: i.unique });
        for (const row of s.rows) store.put(row.value, s.keyPath === null ? row.key : undefined);
      }
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => reject(request.error);
  });
}

type App = Awaited<ReturnType<typeof freshDevice>>;

/** The reader's data that every fixture holds, as today's code finds it. */
async function expectTheReadersData(app: App, version: string): Promise<void> {
  const levels = async (language: string) => {
    await app.vocabulary.load(language);
    return Object.fromEntries(app.vocabulary.saved(language).map((w) => [w.word, w.level]));
  };
  expect(await levels('es')).toEqual({ casa: 1, perro: 2, gato: 3, río: 4 });
  expect(await levels('fr')).toEqual({ chat: 2 });
  await app.phrases.load('es');
  expect(app.phrases.get('es', 'no mostraba señales')).toMatchObject({ translation: 'showed no signs', level: 1 });
  if (hasNotes(version)) {
    await app.notes.load('es');
    expect(app.notes.get('es', 'casa')).toBe('a house, also home');
  }
  expect(app.state.rememberedPosition('Libro\nAutora')).toMatchObject({ sectionIndex: 2, scrollFraction: 0.5 });
  expect(app.state.theme.value).toBe('sepia');
  // In the fixtures made since 22 Dec: places in practice, first in localStorage and then in a database.
  if (fixture<{ practice?: { es?: object } }>(version, 'backup.json').practice?.es) {
    const { loadPractice, PHRASE_PRACTICE_KEY, records } = await import('../src/practice/store');
    await loadPractice();
    expect(records('es').casa).toEqual({ box: 2, due: Date.parse('2027-01-01'), step: 3, level: 1, answers: 'rmr' });
    expect(records('es', PHRASE_PRACTICE_KEY)['no mostraba señales']).toMatchObject({ box: 1, step: 1 });
  }
  // Kept since 14 Dec: a definition picked by hand and forms left as they are.
  if (fixture<{ settings: Record<string, unknown> }>(version, 'backup.json').settings.sensePicks) {
    const { pickedSense } = await import('../src/app/sense-picks');
    const { formsLeft } = await import('../src/vocab/forms-left');
    expect(pickedSense('es', 'banco')).toBe('bench');
    expect([...formsLeft('es')]).toEqual(['casas']);
  }
}

/** The words this version kept on the device, as rows of its words store. */
function storedWords(dump: DeviceDump): unknown[] {
  const words = dump.databases.find((db) => db.name === 'hilight-vocab')?.stores.find((store) => store.name === 'words');
  return words?.rows.map((row) => row.value) ?? [];
}

describe.each(VERSIONS)('data saved by the version of %s', (version) => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('opens on the device it was saved on', async () => {
    const app = await freshDevice(fixture<DeviceDump>(version, 'device.json'));
    await expectTheReadersData(app, version);
  });

  it('goes into a backup made by today\'s code with every word, and that backup restores every word', async () => {
    const dump = fixture<DeviceDump>(version, 'device.json');
    const app = await freshDevice(dump);
    const made = JSON.parse(JSON.stringify(await app.backup.makeBackup())) as { words: unknown[] };
    expect(made.words).toHaveLength(storedWords(dump).length);
    const again = await freshDevice();
    await again.backup.restoreBackup(made);
    await expectTheReadersData(again, version);
  });

  it('restores from its backup file into an empty browser', async () => {
    const app = await freshDevice();
    const file = new File([readFileSync(`${FOLDER}/${version}/backup.json`, 'utf8')], 'backup.json', { type: 'application/json' });
    await app.backup.restoreBackupFile(file);
    expect(app.state.toasts.value.filter((t) => t.kind === 'error')).toEqual([]);
    await expectTheReadersData(app, version);
  });
});

it('has fixtures from the first version, from one with a sealed backup, from 15 Dec, and with practice in localStorage and in its database', () => {
  expect(VERSIONS[0]).toBe('2026-11-30-1-6b2b060');
  expect(VERSIONS).toContain('2026-12-15-1-4641556');
  const keepsPractice = (v: string) => fixture<DeviceDump>(v, 'device.json').databases.some((db) => db.name === 'hilight-practice');
  expect(VERSIONS.some(keepsPractice)).toBe(true);
  expect(VERSIONS.some((v) => !keepsPractice(v) && 'hilight-practice' in fixture<DeviceDump>(v, 'device.json').localStorage)).toBe(true);
  expect(VERSIONS.some((v) => 'check' in fixture<object>(v, 'backup.json'))).toBe(true);
});
