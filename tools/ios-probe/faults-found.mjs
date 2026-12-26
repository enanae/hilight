/**
 * The faults a probe found, from its reports (report.jsonl): prints each with the step it came after, and ends with an
 * error when there is one or when the probe did not get to its end.
 */
import { existsSync, readFileSync } from 'node:fs';

export function faultsIn(lines) {
  const reports = lines.filter(Boolean).map((line) => JSON.parse(line));
  const found = reports.flatMap(({ step, faults = [], error }) => [...faults, ...(error ? [error] : [])].map((fault) => `${step}: ${fault}`));
  return reports.some(({ step }) => step === 'done') ? found : [...found, 'the probe did not get to its end'];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const path = process.argv[2];
  const found = faultsIn(existsSync(path) ? readFileSync(path, 'utf8').split('\n') : []);
  for (const fault of found) console.log(`FAULT ${fault}`);
  if (found.length === 0) console.log('No faults.');
  process.exitCode = found.length === 0 ? 0 : 1;
}
