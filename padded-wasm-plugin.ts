/**
 * Build step for WebAssembly imported with `?padded-url`: the file is built with its largest functions padded
 * (tools/pad-wasm.mjs), so that Safari leaves them to its plainer compiler instead of spending hundreds of megabytes
 * optimising them (WebKit bug 304810). Like `?url`, the import is the built file's address. The dev server and the unit
 * tests take it as a plain `?url` import, of the file as it is.
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Plugin } from 'vite';
// @ts-expect-error: a plain JavaScript module of the tools, without types
import { padLargeFunctions } from './tools/pad-wasm.mjs';

const QUERY = '?padded-url';
const PREFIX = '\0padded-wasm:';

export function paddedWasm(): Plugin {
  let serving = false;
  return {
    name: 'padded-wasm',
    enforce: 'pre',
    configResolved(config) {
      serving = config.command === 'serve';
    },
    async resolveId(source, importer) {
      if (!source.endsWith(QUERY)) return null;
      if (serving) return this.resolve(`${source.slice(0, -QUERY.length)}?url`, importer, { skipSelf: true });
      const file = await this.resolve(source.slice(0, -QUERY.length), importer, { skipSelf: true });
      return file ? `${PREFIX}${file.id}` : null;
    },
    load(id) {
      if (!id.startsWith(PREFIX)) return null;
      const file = id.slice(PREFIX.length);
      const { module } = padLargeFunctions(readFileSync(file)) as { module: Uint8Array };
      const reference = this.emitFile({ type: 'asset', name: basename(file), source: module });
      return `export default import.meta.ROLLUP_FILE_URL_${reference};`;
    },
  };
}
