/**
 * Kiwi's WebAssembly is built with its largest function padded with no-ops (tools/pad-wasm.mjs, WebKit bug 304810).
 * The padded module must still be valid, and only that function may change.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the tools, without types
import { padLargeFunctions } from '../tools/pad-wasm.mjs';

const kiwi = () => readFileSync(join(process.cwd(), 'node_modules/kiwi-nlp/dist/kiwi-wasm.wasm'));

describe("Kiwi's WebAssembly, padded", () => {
  it('pads only its one function over 40 KB, to 160,000 bytes', () => {
    const { padded } = padLargeFunctions(kiwi());
    expect(padded).toEqual([{ index: 2768, from: 57_151 }]);
  });

  it('is still a valid module with the same exports', () => {
    const { module } = padLargeFunctions(kiwi());
    expect(WebAssembly.validate(module)).toBe(true);
    const names = (bytes: Uint8Array) => WebAssembly.Module.exports(new WebAssembly.Module(new Uint8Array(bytes))).map((entry) => entry.name);
    expect(names(module)).toEqual(names(kiwi()));
  });

  it('leaves a module with no large function as it was', () => {
    const { module } = padLargeFunctions(kiwi(), { over: 200_000 });
    expect(Buffer.from(module).equals(kiwi())).toBe(true);
  });
});
