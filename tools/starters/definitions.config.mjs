/** Bundles definitions.ts for node, with recording-dictionary.ts where a page is asked for. */
import { resolve } from 'node:path';
import tool from '../rolldown-tool.config.mjs';

const recordPagesAskedFor = {
  name: 'record-pages-asked-for',
  resolveId: (id, importer) =>
    id === './offline-dictionary' && importer?.endsWith('/wiktionary-lookup.ts') ? resolve('tools/starters/recording-dictionary.ts') : null,
};

export default {
  ...tool,
  input: 'tools/starters/definitions.ts',
  output: { ...tool.output, file: '/tmp/starter-definitions.mjs' },
  plugins: [recordPagesAskedFor, ...tool.plugins],
};
