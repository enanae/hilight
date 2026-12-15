// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

/**
 * Launch checklist 5.2: everything HiLight is built from keeps its licence, and the index of licences
 * (public/licences/README.txt) names it. These checks fail when a package or a folder of outside data
 * is added without saying where its licence is.
 */
const fs = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string; existsSync(path: string): boolean }>('node:fs');
const read = (path: string): string => fs.readFileSync(path, 'utf8');
const index = read('public/licences/README.txt');
const packageJson = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };

describe('the licences index', () => {
  it('names every package the app is built from', () => {
    const missing = Object.keys(packageJson.dependencies).filter((name) => !index.includes(name));
    expect(missing).toEqual([]);
  });

  it('names every folder of outside data the site serves', () => {
    const folders = ['forms', 'families', 'words', 'kiwi', 'sudachi', 'translation-engine', 'starters'];
    expect(folders.filter((folder) => !index.includes(`${folder}/`))).toEqual([]);
  });

  it('points only to licence files that exist', () => {
    const named = [...index.matchAll(/(?<![\w/.-])((?:[\w-]+\/)?[\w.-]+\.(?:txt|md|gz)|[\w-]+\/(?:LICENSE|NOTICE))\b/g)].map(([, file]) => file ?? '');
    const exists = (file: string): boolean =>
      file === 'packages.md' || fs.existsSync(file.includes('/') ? `public/${file}` : `public/licences/${file}`);
    expect(named.length).toBeGreaterThan(10);
    expect(named.filter((file) => !exists(file))).toEqual([]);
  });

  it('carries the full text of each font licence and names every font', () => {
    const fonts = read('public/licences/fonts.txt');
    expect(fonts).toContain('SIL OPEN FONT LICENSE Version 1.1');
    for (const font of ['Literata', 'Eczar', 'Noto Sans Thai Looped', 'Noto Serif KR', 'Noto Serif SC', 'Noto Serif TC', 'Scheherazade New', 'Zen Old Mincho']) {
      expect(fonts, font).toContain(font);
    }
  });

  it('has the build write the licences of the bundled packages beside it', () => {
    expect(read('vite.config.ts')).toMatch(/license:\s*\{\s*fileName:\s*'licences\/packages\.md'/);
  });
});
