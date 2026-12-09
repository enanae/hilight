/**
 * Bundles a measuring tool in tools/ that uses the app's own code, for node:
 *
 *   TOOL=measure-families npx rolldown -c tools/rolldown-tool.config.mjs && node /tmp/measure-families.mjs ...
 *
 * Files the app loads by URL (`...wasm?url`) become empty strings, and the base URL is "/": the tools load what they
 * need from disk.
 */
const tool = process.env.TOOL ?? 'measure-families';

export default {
  input: `tools/${tool}.ts`,
  platform: 'node',
  // As Vite would give it; the URLs are not used.
  transform: { define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false', __APP_VERSION__: '"tool"' } },
  output: { file: `/tmp/${tool}.mjs`, format: 'esm', codeSplitting: false },
  plugins: [
    {
      name: 'url-as-empty-string',
      resolveId: (id) => (id.endsWith('?url') ? `\0url:${id}` : null),
      load: (id) => (id.startsWith('\0url:') ? 'export default "";' : null),
    },
  ],
};
