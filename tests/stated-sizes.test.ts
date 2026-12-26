/**
 * Every download size the app states is the size of the files it downloads (launch checklist F11). On 17 Dec 2026
 * the Korean language pack still said "about 103 MB" for a model it no longer downloaded; it was 46.9 MB.
 */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { allAnalysers } from '../src/text/analysers';
import kiwiList from '../src/text/analysers/kiwi-files.json';
import { KIWI_WASM } from '../src/text/analysers/kiwi-urls';
import { CEDICT_WASM, IPADIC_WASM } from '../src/text/analysers/lindera-urls';
import sudachiList from '../src/text/analysers/sudachi-files.json';

vi.mock('../src/text/analysers/japanese-ipadic', () => ({ loadJapanese: vi.fn() }));
vi.mock('../src/text/analysers/korean-kiwi', () => ({ loadKiwi: vi.fn() }));
vi.mock('../src/text/analysers/japanese-sudachi', () => ({ loadSudachi: vi.fn() }));

const bytesOf = (path: string) => statSync(join(process.cwd(), path)).size;
const sum = (files: { bytes: number }[]) => files.reduce((total, file) => total + file.bytes, 0);
/** As the app states a size: megabytes of a million bytes, to one decimal. */
const inMb = (bytes: number) => Math.round(bytes / 1e5) / 10;

describe('the sizes the language packs state', () => {
  const stated = (credit: string) => allAnalysers().find((info) => info.credit.includes(credit))!.sizeMb;

  it('Korean: the Kiwi WebAssembly and its model files', () => {
    expect(KIWI_WASM.size).toBe(bytesOf('node_modules/kiwi-nlp/dist/kiwi-wasm.wasm'));
    expect(stated('Kiwi')).toBe(inMb(KIWI_WASM.size + sum(kiwiList.files)));
  });

  it('Japanese, the smaller pack: the lindera IPADIC WebAssembly', () => {
    expect(IPADIC_WASM.size).toBe(bytesOf('node_modules/lindera-wasm-ipadic-web/lindera_wasm_bg.wasm'));
    expect(stated('IPADIC')).toBe(inMb(IPADIC_WASM.size));
  });

  it('Japanese, the larger pack: Sudachi and its dictionary', () => {
    expect(stated('SudachiDict')).toBe(inMb(sum(sudachiList.files)));
  });

  it('Chinese: the lindera CC-CEDICT WebAssembly', () => {
    expect(CEDICT_WASM.size).toBe(bytesOf('node_modules/lindera-wasm-cc-cedict-web/lindera_wasm_bg.wasm'));
    expect(stated('CC-CEDICT')).toBe(inMb(CEDICT_WASM.size));
  });

  // The README said 102.8 MB for Kiwi and 750 MB of memory for Korean for days after the app said 46.9 and 370 (20 Dec).
  it('are the sizes and memory the README states', () => {
    const readme = new TextDecoder().decode(readFileSync(join(process.cwd(), 'README.md')));
    for (const info of allAnalysers()) {
      expect(readme).toContain(`(${info.sizeMb} MB`);
      expect(readme).toMatch(new RegExp(`(about|or) ${info.memoryMb} MB`));
    }
  });
});
