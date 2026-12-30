// @vitest-environment node
/**
 * An update downloads only the scripts that changed (23 Dec 2026): one changed sentence gave 73 of the app's files new
 * names, as each script named the others by a hash of their contents, and every reader downloaded them all again.
 * A small site is built twice with the app's own build settings, and only the changed file may have a new name.
 */
import { build, type Rolldown } from 'vite';
import { describe, expect, it, vi } from 'vitest';
import { buildName, buildNameInPage } from '../build-name-plugin';
import { csp, inlineScripts, scriptHash } from '../csp-plugin';
import config from '../vite.config';

const { mkdtempSync, writeFileSync } = await vi.importActual<{ mkdtempSync(prefix: string): string; writeFileSync(path: string, text: string): void }>('node:fs');

// One folder for every build: the names that stay are made from each file's place in it.
const root = mkdtempSync('/tmp/hilight-build-');

/** A page whose script loads two parts later, which share a script: `sentence` stands in the shared one. */
async function built(sentence: string) {
  const files = {
    'index.html': '<!DOCTYPE html><html><head><meta charset="UTF-8" /></head><body><script type="module" src="/main.js"></script></body></html>',
    'main.js': "import('./one.js'); import('./two.js');",
    'one.js': "import { said } from './shared.js'; console.log('one', said());",
    'two.js': "import { said } from './shared.js'; console.log('two', said());",
    'shared.js': `export function said() { return document.title + ${JSON.stringify(sentence)}; }`,
  };
  for (const [name, text] of Object.entries(files)) writeFileSync(`${root}/${name}`, text);
  const result = (await build({
    root,
    configFile: false,
    logLevel: 'silent',
    base: '/hilight/',
    plugins: [buildNameInPage(), csp()],
    build: { ...config.build, license: false, write: false },
  })) as Rolldown.RolldownOutput;
  const page = result.output.find((file) => file.fileName === 'index.html') as Rolldown.OutputAsset;
  return { scripts: result.output.filter((file) => file.type === 'chunk').map((file) => file.fileName), html: String(page.source) };
}

/** ms. Beside all other tests, on GitHub's machine, one build has taken more than the usual 5 s. */
const BUILDS = 30_000;

const nameIn = (html: string) => /<meta name="build" content="(\w+)"/.exec(html)?.[1];

describe('an update', { timeout: BUILDS }, () => {
  it('gives a new name to the changed script alone, and to the build', async () => {
    const [before, after] = [await built('Marked Known'), await built('Marked as Known')];
    expect(before.scripts).toHaveLength(4);
    expect(after.scripts.filter((name) => !before.scripts.includes(name))).toEqual([expect.stringContaining('shared-')]);
    expect(nameIn(before.html)).toBeTruthy();
    expect(nameIn(after.html)).not.toBe(nameIn(before.html));
  });

  it('has a page whose policy allows the map of the scripts', async () => {
    const { html } = await built('Marked Known');
    const map = inlineScripts(html).find((script) => script.includes('"imports"'));
    expect(map).toBeDefined();
    expect(html).toContain(`'${await scriptHash(map!)}'`);
  });
});

describe("the build's name", () => {
  it('is the same for the same files in any order, and another for others', async () => {
    expect(await buildName(['a-1.js', 'b-1.js'])).toBe(await buildName(['b-1.js', 'a-1.js']));
    expect(await buildName(['a-1.js'])).not.toBe(await buildName(['a-2.js']));
  });
});
