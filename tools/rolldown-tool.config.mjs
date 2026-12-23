/**
 * Bundles a measuring tool in tools/ that uses the app's own code, for node:
 *
 *   TOOL=measure-families npx rolldown -c tools/rolldown-tool.config.mjs && node /tmp/measure-families.mjs ...
 *
 * Files the app loads by URL (`...wasm?url`) become empty strings, and the base URL is "/": the tools load what they
 * need from disk.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { viteImportGlobPlugin } from 'rolldown/experimental';

const tool = process.env.TOOL ?? 'measure-families';

export default {
  input: `tools/${tool}.ts`,
  platform: 'node',
  // As Vite would give it; the URLs are not used.
  transform: { define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false', __APP_VERSION__: '"tool"' } },
  output: { file: `/tmp/${tool}.mjs`, format: 'esm', codeSplitting: false },
  plugins: [
    // The folders of word lists (import.meta.glob), as Vite gives them.
    viteImportGlobPlugin(),
    {
      name: 'url-as-empty-string',
      resolveId: (id) => (id.endsWith('?url') ? `\0url:${id}` : null),
      load: (id) => (id.startsWith('\0url:') ? 'export default "";' : null),
    },
    {
      // A text file the app imports as a string (`./usual/es.txt?raw`), as Vite gives it.
      name: 'raw-as-string',
      resolveId: (id, importer) => (id.endsWith('?raw') && importer ? `\0raw:${resolve(dirname(importer), id.slice(0, -4))}` : null),
      // As JavaScript: rolldown would otherwise read a .txt id as text and wrap the module itself in a string.
      load: (id) => (id.startsWith('\0raw:') ? { code: `export default ${JSON.stringify(readFileSync(id.slice(5), 'utf8'))};`, moduleType: 'js' } : null),
    },
  ],
};
