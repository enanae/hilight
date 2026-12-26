/**
 * The memory of the page a test looks at, as the system counts it. Only the processes of the test's own Chrome: with
 * several runs side by side, each with a Chrome of its own, the largest page on the machine could be another test's
 * (25 Dec 2026: a long book "grew 166 MB" beside other tests, and 72 MB run once more).
 */
import { execFileSync } from 'node:child_process';

const PAGE_PROCESS = '--type=renderer';

/** The processes in what `ps -eo pid=,ppid=,rss=,args=` printed. */
function processesIn(printed) {
  return printed.split('\n').flatMap((line) => {
    const [, pid, parent, kb, command] = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line) ?? [];
    return pid === undefined ? [] : [{ pid: Number(pid), parent: Number(parent), mb: Number(kb) / 1024, command }];
  });
}

/** The memory in MB of the largest page process started by the process `chromePid`, or null when there is none. */
export function largestPageMb(printed, chromePid) {
  const processes = processesIn(printed);
  const parentOf = new Map(processes.map(({ pid, parent }) => [pid, parent]));
  const isOwn = ({ pid }) => {
    for (let at = parentOf.get(pid); at; at = parentOf.get(at)) if (at === chromePid) return true;
    return false;
  };
  const sizes = processes.filter((process) => process.command.includes(PAGE_PROCESS) && isOwn(process)).map(({ mb }) => mb);
  return sizes.length > 0 ? Math.round(Math.max(...sizes)) : null;
}

/** The memory in MB of the largest page of the test's Chrome, or null where `ps` cannot tell. */
export function pageProcessMb({ chromePid }) {
  try {
    return largestPageMb(execFileSync('ps', ['-eo', 'pid=,ppid=,rss=,args='], { encoding: 'utf8' }), chromePid);
  } catch {
    return null;
  }
}
