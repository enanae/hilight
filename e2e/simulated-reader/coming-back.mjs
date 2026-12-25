/**
 * A reader who comes back days later. When a reader is done, the record keeps their device as they left it, what its
 * clock said, and the short note they wrote for themselves. A new agent goes on from there and knows only that note.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DAY_MS = 24 * 60 * 60 * 1000;
const devicePath = (record, version) => join(record, `device-${version}.json`);
const lastTimePath = (record) => join(record, 'last-time.json');

/** `about` is what the next session has in common with this one, and the reader's `note`. */
export async function putAway(record, version, device, about) {
  const at = await device.now();
  await device.saveState(devicePath(record, version));
  writeFileSync(lastTimePath(record), JSON.stringify({ ...about, at }, null, 1));
}

/**
 * What a session needs in which the reader of `record` comes back after `days`: the date, what they still know, and the
 * device of each version, by the version's name.
 */
export function comingBack(record, days) {
  if (!existsSync(lastTimePath(record))) throw new Error(`the reader of ${record} did not finish with /done, so nothing was kept of their device`);
  const { at, note, ...about } = JSON.parse(readFileSync(lastTimePath(record), 'utf8'));
  const names = JSON.parse(readFileSync(join(record, 'which-version.json'), 'utf8'));
  const numberOf = (name) => {
    const number = Object.keys(names).find((n) => names[n] === name);
    if (!number || !existsSync(devicePath(record, number))) throw new Error(`the reader of ${record} did not use a version called "${name}"`);
    return Number(number);
  };
  return {
    about,
    date: new Date(at + days * DAY_MS).toISOString(),
    lastTime: { days, note },
    numberOf,
    storageOf: (name) => devicePath(record, numberOf(name)),
  };
}
