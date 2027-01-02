/**
 * A small table of word forms for the browser tests, in the encoding of
 * public/forms/ (see src/forms/table.ts), written into the test build as
 * e2e-forms/ with its own tables.json. A page made with `formTables: 'small'`
 * gets it in place of public/forms/ (see lib/network.mjs); the default,
 * 'none', answers public/forms/ with 404, so the other tests run as without
 * tables; 'real' lets the real tables through.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/**
 * Words of the Spanish test book's first chapter: preguntaba/preguntó, bajaba/bajó, casa (casa, casar); and of the
 * third chapter's last paragraphs (phrases-partial.e2e.mjs): darse, dio and dieron of dar, cuenta; and los and una, each a
 * dictionary form of its own as well as a form of el and un (form-tables.e2e.mjs). Sorted by code point.
 */
export const SMALL_SPANISH = [
  '#hilight-forms 1 lemma-edits',
  'bajar 4ba 3ó',
  'casa 4|0 4s',
  'casar 4|1 4ba 4ban 4mos',
  'cuenta',
  'dar 3se 1io 1ieron',
  'el 0los|1',
  'los 3|0',
  'preguntar 8ba 7ó',
  'un 2a|1',
  'una 3|0',
].join('\n') + '\n';

export function writeFormTables(dir) {
  mkdirSync(dir, { recursive: true });
  const bytes = gzipSync(Buffer.from(SMALL_SPANISH, 'utf8'), { level: 9 });
  writeFileSync(join(dir, 'forms.es.txt.gz'), bytes);
  writeFileSync(join(dir, 'NOTICE.txt'), 'Test table for the browser tests.\n');
  const manifest = {
    format: 1,
    built: '2026-11-30',
    notice: 'NOTICE.txt',
    languages: {
      es: {
        files: [
          {
            path: 'forms.es.txt.gz',
            bytes: bytes.length,
            sha256: createHash('sha256').update(bytes).digest('hex').slice(0, 16),
            forms: 12,
            pairs: 15,
            lemmas: 6,
            source: 'Browser-test table',
            licence: 'CC BY-SA 4.0',
            licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
            credit: 'A table written for the browser tests.',
            changes: 'None.',
          },
        ],
      },
    },
  };
  writeFileSync(join(dir, 'tables.json'), JSON.stringify(manifest, null, 2));
}
