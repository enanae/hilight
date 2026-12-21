/**
 * Backups with odd values in their fields (red-team crash list, 21 Dec 2026): a file from an old version, one edited
 * by hand, or one cut or changed by a sync service. Each is a good backup with some of its values swapped for odd ones,
 * the same ones for the same seed. Used by tests/backup-odd-fields.test.ts (restore and make a backup again) and
 * e2e/odd-backups.e2e.mjs (every screen still opens).
 */

/** Stands for a number JSON cannot hold; `asFileText` writes it as 1e999, which JSON.parse reads as Infinity. */
export const TOO_BIG = '__TOO_BIG__';

/** Values a field may hold in an odd file: wrong types, empty, huge, negative, dates that are no dates, markup. */
export const ODD_VALUES = [
  null,
  true,
  0,
  -1,
  1.5,
  TOO_BIG,
  -1e300,
  9007199254740993,
  '',
  ' ',
  'x'.repeat(200_000),
  '\u0000',
  '__proto__',
  'constructor',
  '<img src=x onerror="window.__oddRan=1">',
  '👩‍👩‍👧‍👦'.repeat(50),
  '2026-13-45T99:99:99Z',
  'NaN',
  [],
  [null],
  {},
  { length: 5 },
];

/** A small seeded random number source, so that a failing seed can be run again. */
export function seeded(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 32;
  };
}

const copy = (value) => JSON.parse(JSON.stringify(value));

/**
 * The backup with about `share` of its values (at every depth, below the file's own app and backup fields) swapped for
 * odd ones or left out. `skip` names fields not to change (a book's bytes, say, to keep the test quick).
 */
export function oddBackup(backup, seed, { share = 0.05, skip = new Set(['data']) } = {}) {
  const next = seeded(seed);
  const odd = () => ODD_VALUES[Math.floor(next() * ODD_VALUES.length)];
  const walk = (value) => {
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        if (next() < share) value[i] = odd();
        else walk(value[i]);
      }
      // Now and then a row twice, as a sync service that joined two copies would leave it.
      if (value.length > 0 && next() < share) value.push(copy(value[Math.floor(next() * value.length)]));
    } else if (value && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        if (skip.has(key)) continue;
        const roll = next();
        if (roll < share / 4) delete value[key];
        else if (roll < share) value[key] = odd();
        else walk(value[key]);
      }
    }
  };
  const result = copy(backup);
  const { app, backup: version } = result;
  delete result.check;
  walk(result);
  return { ...result, app, backup: version };
}

/** One backup per odd value, with every setting the app keeps set to it (as an old or hand-edited file may have them). */
export function oddSettings(backup, names) {
  return ODD_VALUES.map((value) => {
    const result = copy(backup);
    delete result.check;
    result.settings = Object.fromEntries(names.map((name) => [name, value]));
    return result;
  });
}

/** The file text, with TOO_BIG written as a number too big for JSON (read back as Infinity). */
export function asFileText(backup) {
  return JSON.stringify(backup).replaceAll(`"${TOO_BIG}"`, '1e999');
}

/** As a restore reads the file. */
export const asRead = (backup) => JSON.parse(asFileText(backup));
