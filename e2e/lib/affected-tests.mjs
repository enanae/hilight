/**
 * Chooses the browser tests that a change can affect, from a record of the functions each test runs (used-code.mjs).
 * Most of the app's code runs in nearly every test, so a changed function gives one vote, shared by the tests that run
 * it: a function only two tests run says much about those two, one that every test runs says almost nothing.
 */

/** The changed places of `git diff -U0`: { file, from, count } in lines of the older version, and the lines' own text. */
export function changedPlaces(diff) {
  const places = [];
  let [oldFile, file] = [null, null];
  for (const line of diff.split('\n')) {
    const names = /^(---|\+\+\+) (?:[ab]\/)?(.*?)\t?$/.exec(line);
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (names?.[1] === '---') oldFile = names[2];
    else if (names) file = oldFile === '/dev/null' ? names[2] : oldFile;
    else if (hunk) {
      const [from, count = 1, newFrom, newCount = 1] = hunk.slice(1).map((number) => (number === undefined ? undefined : Number(number)));
      places.push({ file, from, count, newFrom, newCount, text: [] });
    } else if (/^[-+]/.test(line)) places.at(-1)?.text.push(line.slice(1));
  }
  return places;
}

/** Where a line of the older version of a file stands in the newer one, given the places that differ between them. */
export function lineInNewer(line, places) {
  let moved = 0;
  for (const { from, count, newFrom, newCount } of places) {
    if (count > 0 && line >= from && line < from + count) return newFrom;
    const isAfter = count === 0 ? line > from : line >= from + count;
    if (isAfter) moved += newCount - count;
  }
  return line + moved;
}

/** The record as it is kept in a file. Many functions are run by the same tests, so each set of tests is written once. */
export function packRecord(commit, tests) {
  const ids = Object.keys(tests).sort();
  const testsOf = new Map();
  ids.forEach((id, number) => {
    for (const place of tests[id].functions) testsOf.set(place, [...(testsOf.get(place) ?? []), number]);
  });
  const sets = new Map();
  const files = {};
  for (const place of [...testsOf.keys()].sort()) {
    const [, file, from, to] = /^(.*):(\d+)-(\d+)$/.exec(place);
    const set = testsOf.get(place).join(' ');
    if (!sets.has(set)) sets.set(set, sets.size);
    (files[file] ??= []).push([Number(from), Number(to), sets.get(set)]);
  }
  return { commit, seconds: Object.fromEntries(ids.map((id) => [id, tests[id].seconds])), sets: [...sets.keys()], files };
}

/** The tests that ran each function a place touches: the innermost function around each line, else all of the file's. */
function functionsAt(record, { file, from, count }) {
  const functions = record.files[file] ?? [];
  const touched = new Set();
  for (let line = from; line < from + Math.max(1, count); line++) {
    const around = functions.filter(([first, last]) => first <= line && line <= last);
    if (around.length > 0) touched.add(around.reduce((a, b) => (b[1] - b[0] < a[1] - a[0] ? b : a)));
  }
  // A list or a setting at the top of a file is used by the functions below it.
  return touched.size > 0 ? [...touched] : functions;
}

/** The words of a changed list (its first column) and the class names of a changed style, to look for in the tests. */
export function namesIn({ file, text }) {
  if (file.endsWith('.txt')) return text.map((line) => line.split('\t')[0].trim()).filter((word) => word.length > 1);
  if (file.endsWith('.css')) return text.flatMap((line) => [...line.matchAll(/[.#]([a-z][\w-]*[a-z])/gi)].map(([, name]) => name));
  return [];
}

const mentions = (code, name) => {
  const isLetter = (character) => character !== undefined && /[\p{L}\p{N}_-]/u.test(character);
  for (let at = code.indexOf(name); at !== -1; at = code.indexOf(name, at + 1)) {
    if (!isLetter(code[at - 1]) && !isLetter(code[at + name.length])) return true;
  }
  return false;
};

/**
 * The tests a change can affect, the most likely first, as [{ id, votes }].
 * `places` are in lines of the record's version; `codeOf` gives the code of each test by its id.
 */
export function affectedTests(places, record, codeOf) {
  const ids = Object.keys(record.seconds);
  const votes = new Map();
  const share = (voters) => {
    for (const id of voters) votes.set(id, (votes.get(id) ?? 0) + 1 / voters.length);
  };
  for (const [, , set] of new Set(places.flatMap((place) => functionsAt(record, place)))) {
    share(record.sets[set].split(' ').map((number) => ids[Number(number)]));
  }
  for (const name of new Set(places.flatMap(namesIn))) {
    share([...codeOf].filter(([, code]) => mentions(code, name)).map(([id]) => id));
  }
  return [...votes].map(([id, count]) => ({ id, votes: count })).sort((a, b) => b.votes - a.votes || (a.id < b.id ? -1 : 1));
}

/**
 * The tests that tell most within `seconds` of testing, at least one. A short test comes before a long one with as many
 * votes, and each further test of one file counts less, since tests of one file mostly find the same faults.
 * On 14 faults of 23 to 25 December 2026 this found 9 within 5 minutes, where taking them by votes alone found 6.
 */
export function mostTelling(tests, secondsOf, seconds) {
  const left = tests.map(({ id, votes }) => ({ id, votes, seconds: Math.max(1, secondsOf(id)), file: id.split(':')[0] }));
  const takenOf = new Map();
  const worth = (test) => test.votes / Math.sqrt(test.seconds) / (1 + (takenOf.get(test.file) ?? 0));
  const chosen = [];
  let used = 0;
  while (left.length > 0) {
    const best = left.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    left.splice(left.indexOf(best), 1);
    if (chosen.length > 0 && used + best.seconds > seconds) continue;
    used += best.seconds;
    takenOf.set(best.file, (takenOf.get(best.file) ?? 0) + 1);
    chosen.push(best.id);
  }
  return chosen;
}
