// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { appPaths, changeId, passedBefore } from '../tools/same-app-change.mjs';

const PATHS = [':(glob)src/**'];
const LINES = Array.from({ length: 40 }, (_, i) => `line ${i}`);

describe('the same change to the app', () => {
  let cwd: string;
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' }).trim();
  const write = (path: string, lines: string[]) => writeFileSync(join(cwd, path), `${lines.join('\n')}\n`);
  const commit = () => {
    git('add', '-A');
    git('commit', '-qm', 'change');
    return git('rev-parse', 'HEAD');
  };
  const idOf = (head: string) => changeId(head, 'dev', PATHS, { cwd }) as string;
  const withLine = (at: number, text: string, lines = LINES) => lines.map((line, i) => (i === at ? text : line));

  let first: string;
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), 'same-change-'));
    git('init', '-qb', 'dev');
    mkdirSync(join(cwd, 'src'));
    write('src/app.ts', LINES);
    commit();
    git('checkout', '-qb', 'pull');
    write('src/app.ts', withLine(30, 'changed'));
    first = commit();
  });
  afterEach(() => rmSync(cwd, { recursive: true, force: true }));

  it('is recognised after a push of tests or documents', () => {
    write('README.md', ['more']);
    expect(idOf(commit())).toBe(idOf(first));
  });

  it('is recognised once the newest dev is merged in, also when its lines have moved', () => {
    git('checkout', '-q', 'dev');
    write('src/app.ts', ['new at the top', ...LINES]);
    commit();
    git('checkout', '-q', 'pull');
    git('merge', '-q', '--no-edit', 'dev');
    expect(idOf('HEAD')).toBe(idOf(first));
  });

  it('is another change as soon as a line of the app differs, if only by a space', () => {
    write('src/app.ts', withLine(30, 'changed '));
    expect(idOf(commit())).not.toBe(idOf(first));
  });

  it('is another change when a file of the app is added', () => {
    write('src/more.ts', ['more']);
    expect(idOf(commit())).not.toBe(idOf(first));
  });
});

describe('a change that passed before', () => {
  const NOW = Date.parse('2026-12-25T18:00:00Z');
  const run = (head_sha: string, updated_at = '2026-12-25T17:00:00Z') => ({ head_sha, updated_at });
  const same = () => 'id';

  it('is found among the runs that passed', () => {
    expect(passedBefore([run('b'), run('a')], 'id', (sha: string) => (sha === 'a' ? 'id' : 'other'), NOW)).toEqual(run('a'));
  });

  it('is measured again after a day, when the app around it has changed', () => {
    expect(passedBefore([run('a', '2026-12-24T17:00:00Z')], 'id', same, NOW)).toBeNull();
  });

  it('is measured when an earlier commit cannot be read, or nothing of the app is found to compare', () => {
    const unreadable = () => {
      throw new Error('no such commit');
    };
    expect(passedBefore([run('a')], 'id', unreadable, NOW)).toBeNull();
    expect(passedBefore([run('a')], '', () => '', NOW)).toBeNull();
  });
});

it('reads the files that count from the workflow', () => {
  const paths = appPaths(readFileSync('.github/workflows/speed-budget.yml', 'utf8'));
  expect(paths).toContain(':(glob)src/**');
  expect(paths).toContain(':(glob).github/workflows/speed-budget.yml');
});
