// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { APP_CACHE_PREFIX, cacheName, fillWorker, precacheFiles } from '../offline-plugin';
import source from '../src/service-worker.js?raw';

const BUNDLE = [
  'index.html',
  'assets/index-CFQ0Zgb8.js',
  'assets/index-CFQ0Zgb8.js.map',
  'assets/index-65WrYAUN.css',
  'assets/chinese-DsrTfHeL.js',
  'assets/hanzi-table-DW2FjtyC.js',
  'assets/lindera_wasm-DU1C-sTF.js',
  'assets/lindera_wasm_bg-DuaLSbjx.wasm',
  'assets/lindera_wasm_bg-AinV4Vn5.wasm',
  'assets/literata-latin-opsz-normal-B1x2y3z4.woff2',
  'sw.js',
];

describe('precacheFiles', () => {
  it('leaves out the tables of word forms, which the page fetches and keeps itself', () => {
    // public/forms/ is a folder: the plugin reads public/ one level deep, so it sees "forms" only.
    const files = precacheFiles(BUNDLE, ['icon.svg', 'forms', 'forms/index.json', 'forms/forms.es.txt.gz', 'forms/NOTICE.txt']);
    expect(files.filter((file) => file.startsWith('forms'))).toEqual([]);
  });

  it('keeps the page, scripts, styles, book font, manifest and icons, sorted', () => {
    expect(precacheFiles(BUNDLE, ['icon.svg', 'icon-192.png', 'manifest.webmanifest', 'test-multilingual.epub'])).toEqual([
      'assets/chinese-DsrTfHeL.js',
      'assets/hanzi-table-DW2FjtyC.js',
      'assets/index-65WrYAUN.css',
      'assets/index-CFQ0Zgb8.js',
      'assets/lindera_wasm-DU1C-sTF.js',
      'assets/literata-latin-opsz-normal-B1x2y3z4.woff2',
      'icon-192.png',
      'icon.svg',
      'index.html',
      'manifest.webmanifest',
    ]);
  });

  it('leaves out the analyser WASM files, source maps, the worker itself and other public files', () => {
    const files = precacheFiles(BUNDLE, ['test-multilingual.epub']);
    expect(files.some((name) => name.endsWith('.wasm') || name.endsWith('.map'))).toBe(false);
    expect(files).not.toContain('sw.js');
    expect(files).not.toContain('test-multilingual.epub');
  });
});

describe('cacheName', () => {
  const files: [string, string][] = [
    ['index.html', '<html>'],
    ['assets/index-a.js', 'code'],
  ];

  it('is the same for the same files and worker', async () => {
    expect(await cacheName(files, 'worker')).toBe(await cacheName([...files], 'worker'));
  });

  it('changes when a file, a file name or the worker changes', async () => {
    const base = await cacheName(files, 'worker');
    expect(await cacheName([files[0]!, ['assets/index-a.js', 'code2']], 'worker')).not.toBe(base);
    expect(await cacheName([files[0]!, ['assets/index-b.js', 'code']], 'worker')).not.toBe(base);
    expect(await cacheName(files, 'worker2')).not.toBe(base);
  });

  it('starts with the prefix the worker clears, which never matches the analyser cache', async () => {
    expect(await cacheName(files, 'worker')).toMatch(new RegExp(`^${APP_CACHE_PREFIX}[0-9a-f]{12}$`));
    expect('hilight-word-data'.startsWith(APP_CACHE_PREFIX)).toBe(false);
  });
});

describe('fillWorker', () => {
  it('fills in the cache name, prefix and file list of the real worker source', () => {
    const filled = fillWorker(source, 'hilight-app-abc', ['index.html', 'assets/a.js']);
    expect(filled).toContain(`const CACHE = "hilight-app-abc";`);
    expect(filled).toContain(`const PREFIX = "${APP_CACHE_PREFIX}";`);
    expect(filled).toContain(`const FILES = ["index.html","assets/a.js"];`);
  });

  it('refuses a source whose placeholders are missing', () => {
    expect(() => fillWorker('const FILES = [];', 'hilight-app-abc', [])).toThrow(/placeholder/);
  });
});
