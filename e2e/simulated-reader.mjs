#!/usr/bin/env node
/**
 * A device with HiLight on it for a simulated reader: a Claude agent that sees only pictures of the screen and uses it as
 * a person would. docs/simulated-readers.md says how to run a test with it and what the reader may be given.
 *
 *   node e2e/simulated-reader/build-version.mjs --out /tmp/today
 *   node e2e/simulated-reader.mjs --version today=/tmp/today --language es --setup iphone-15 --record <folder>
 *
 * --version <name>=<folder>  a build of HiLight. Given twice, the reader uses both, one after the other, in an order drawn
 *                     by lot. Only which-version.json in the record says which came first, for after the answers are judged
 * --app <url>         or one HiLight that is served already
 * --record <folder>   where the record goes: actions.jsonl, one line per press. The reader must not know of it
 * --setup <name>      the device (simulated-reader/setups.mjs); iphone-15 when left out
 * --language <code>   the language the reader learns; es when left out
 * --port <n>          the reader's address; 9401 when left out. The experimenter's is the next one
 * --theme light|sepia|dark, --reduced-motion, --more-contrast
 * --setting key=value a setting as HiLight stores it (localStorage), as often as needed
 * --files <folder>    files the reader has on the device, copied there
 * --storage <file>    start with a reader's earlier use (seed-reader-state.mjs, or /savestate at the experimenter's address)
 * --date <ISO date>   the device's date, which runs on from there
 * --dictionary <file> Wiktionary's recorded answers; new ones are added. e2e/.artifacts/reader-dictionary.json.gz when left out
 * --answer-ms <n>     how long each dictionary answer takes; 400 when left out, as on a mobile network
 */
import { randomInt } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { freePort, previewServer } from './lib/preview-server.mjs';
import { ReaderDictionary } from './simulated-reader/dictionary.mjs';
import { openExperimenterDoor, openReaderDoor } from './simulated-reader/doors.mjs';
import { Session } from './simulated-reader/session.mjs';

const E2E = dirname(fileURLToPath(import.meta.url));
const text = { type: 'string' };
const flag = { type: 'boolean', default: false };

const { values } = parseArgs({
  options: {
    app: text,
    version: { ...text, multiple: true, default: [] },
    record: text,
    setup: { ...text, default: 'iphone-15' },
    language: { ...text, default: 'es' },
    port: { ...text, default: '9401' },
    theme: { ...text, default: 'light' },
    'reduced-motion': flag,
    'more-contrast': flag,
    setting: { ...text, multiple: true, default: [] },
    files: text,
    storage: text,
    date: text,
    dictionary: { ...text, default: join(E2E, '.artifacts', 'reader-dictionary.json.gz') },
    'answer-ms': { ...text, default: '400' },
  },
});
if (!values.record || Boolean(values.app) === values.version.length > 0) throw new Error('--record and either --version or --app are needed; see the top of this file');

/** "key=value", where the value may hold "=" too. */
const namedValue = (setting) => [setting.slice(0, setting.indexOf('=')), setting.slice(setting.indexOf('=') + 1)];

/** A folder for the files of each device that says nothing about the test, with copies of the reader's own. */
function filesOnDevices(own, count) {
  const folder = mkdtempSync(join(tmpdir(), 'files-'));
  for (let n = 1; own && n <= count; n++) cpSync(own, join(folder, `device-${n}`), { recursive: true });
  return folder;
}

function inAnyOrder(items) {
  const left = [...items];
  return items.map(() => left.splice(randomInt(left.length), 1)[0]);
}

const servers = [];
/** Serves the versions, in an order drawn by lot, and keeps that order in the record. Answers with their addresses. */
async function serveVersions(versions, record) {
  const order = inAnyOrder(versions.map(namedValue));
  writeFileSync(join(record, 'which-version.json'), JSON.stringify(Object.fromEntries(order.map(([name], i) => [i + 1, name])), null, 1));
  for (const [, folder] of order) servers.push(previewServer(resolve(folder), await freePort()));
  await Promise.all(servers.map((server) => server.start()));
  return servers.map(({ url }) => url);
}
process.on('exit', () => servers.forEach((server) => server.kill()));

const record = resolve(values.record);
mkdirSync(record, { recursive: true });
mkdirSync(dirname(values.dictionary), { recursive: true });
const versions = values.app ? [values.app] : await serveVersions(values.version, record);
const session = await Session.start({
  versions,
  record,
  setup: values.setup,
  language: values.language,
  theme: values.theme,
  settings: Object.fromEntries(values.setting.map(namedValue)),
  storage: values.storage,
  date: values.date,
  reducedMotion: values['reduced-motion'],
  moreContrast: values['more-contrast'],
  files: filesOnDevices(values.files, versions.length),
  dictionary: new ReaderDictionary(values.dictionary, { answerMs: Number(values['answer-ms']) }),
});
const port = Number(values.port);
const doors = [await openReaderDoor(session, port), await openExperimenterDoor(session, port + 1)];
console.log(`The reader's address: http://127.0.0.1:${port}/\nThe experimenter's: http://127.0.0.1:${port + 1}/ (state, eval, info, clock, later, network, wipe, savestate)\nThe record: ${session.recordFile}`);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    for (const door of doors) door.close();
    await session.close();
    process.exit(0);
  });
}
