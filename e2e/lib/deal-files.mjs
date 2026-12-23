/**
 * Dealing the test files out to runs that work at the same time: the side-by-side runs of one machine (--jobs) and the
 * machines GitHub runs the tests on (--machine). Every run deals the same way, so that machines which never talk to
 * each other still take each file exactly once between them.
 */

/** Seconds a line of test code takes on average, for a file that has not been timed yet (full run of 23 Dec 2026). */
const SECONDS_PER_LINE = 0.09;

/** How long a file is expected to take: as last timed (e2e/file-times.json), else guessed from its length. */
export function expectedSeconds(file, times, lineCount) {
  return times[file] ?? lineCount(file) * SECONDS_PER_LINE;
}

/** The files in `count` shares of about the same time: the longest file first, each to the share with the least so far. */
export function dealFiles(files, count, secondsOf) {
  const shares = Array.from({ length: count }, () => ({ files: [], seconds: 0 }));
  // By name where the times are equal, so that the order files are listed in makes no difference.
  const longestFirst = [...files].sort((a, b) => secondsOf(b) - secondsOf(a) || (a < b ? -1 : 1));
  for (const file of longestFirst) {
    const lightest = shares.reduce((a, b) => (b.seconds < a.seconds ? b : a));
    lightest.files.push(file);
    lightest.seconds += secondsOf(file);
  }
  return shares;
}

/** "2/6" as { number: 2, of: 6 }: the second of six machines. */
export function parseMachine(text) {
  const [number, of] = (text.match(/^(\d+)\/(\d+)$/)?.slice(1) ?? []).map(Number);
  if (!number || number > of) throw new Error(`--machine=${text}: expected a number out of a total, such as 2/6`);
  return { number, of };
}
