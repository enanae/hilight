/** The memory WebKit holds, for the memory checks (webkit-memory.mjs, backup-closed.mjs). Linux only (`ps`). */
import { execFileSync } from 'node:child_process';

/** The memory of WebKit's largest page process and of all its processes, in MB. */
export function webkitMb() {
  const lines = execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n').filter((line) => /WebKit|webkit/.test(line));
  const mb = (line) => Number(line.trim().split(/\s+/)[0]) / 1024;
  const pages = lines.filter((line) => /WebProcess/.test(line)).map(mb);
  return { page: Math.round(Math.max(0, ...pages)), all: Math.round(lines.reduce((sum, line) => sum + mb(line), 0)) };
}
