#!/usr/bin/env node
/**
 * Writes public/forms/tables.json, the list of the tables of word forms the app
 * fetches (src/forms/download.ts), and index.json, the same for the versions up to 2.5 (see AFTER_2_5): per language, its files in load order with
 * size, hash, counts, source and licence lines (from public/forms/NOTICE.txt).
 *
 *   node tools/forms-index.mjs
 *
 * Rebuilding the tables (outside this repo, in ~/hilight-data):
 *   1. python3 build_forms.py over the Wiktextract export (kaikki.org) writes
 *      out/forms.{es,ar,nb}.txt; the Bokmål word bank tables are made by
 *      nb_compare.py from Norsk ordbank (out_nb/forms.nb.ordbank.txt) beside
 *      Wiktionary's (out_nb/forms.nb.wiktionary.txt). decode_forms.py --check
 *      proves a file round-trips.
 *   2. Gzip each into public/forms/ with `gzip -9 -n -c <file> > public/forms/<file>.gz`
 *      (-n: no name or time in the header, so an unchanged table gives the same bytes).
 *   3. Run this script, and update `built`, the export dates in SOURCES and
 *      NOTICE.txt when they change.
 * A changed file gets a new hash, so the app fetches it again and drops the old one.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'forms');
const BUILT = '2026-11-30';

const SOURCES = {
  cor: {
    source: 'COR (Det Centrale Ordregister), Dansk Sprognævn, through DanNet (export of 2026-10-02)',
    licence: 'CC0 1.0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    credit: 'Inflected forms from COR (Det Centrale Ordregister, Dansk Sprognævn, https://ordregister.dk), as included in DanNet (https://wordnet.dk/dannet), export of 2026-10-02.',
    changes: 'Only the forms Wiktionary\'s table lacks, of words that have a definition, were kept; spellings were lower-cased; the pairs were re-encoded in a compact format.',
  },
  wiktionary: {
    source: 'English Wiktionary, through the Wiktextract export (export of 2026-10)',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    credit:
      'Derived from English Wiktionary (https://en.wiktionary.org), contributors listed in each entry\'s page history, through the Wiktextract export (https://kaikki.org, Tatu Ylonen, "Wiktextract: Wiktionary as Machine-Readable Structured Data", LREC 2022), export of 2026-10.',
    changes:
      'Only the pairs of an inflected form and its dictionary form were kept; spellings were lower-cased and normalised, and entries with spaces or hyphens were removed; the pairs were re-encoded in a compact text format. This table is shared under the same licence, CC BY-SA 4.0.',
  },
  ordbank: {
    source: 'Norsk ordbank bokmål, dump of 1 February 2022, Språkbanken, Nasjonalbiblioteket',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    credit: 'Derived from Norsk ordbank bokmal, dump of 1 February 2022, Sprakbanken, Nasjonalbiblioteket (https://www.nb.no/sprakbanken/ressurskatalog/oai-nb-no-sbr-5/).',
    changes: 'Only form-to-base-word pairs of single words were kept (from fullformsliste.txt and lemma.txt); spellings were lower-cased and normalised; the pairs were re-encoded in a compact format.',
  },
};

/**
 * Per language, the files in load order. Norwegian: Wiktionary's table first,
 * so that its first candidate decides where it knows the form (the word bank
 * lists some inflected forms, "dragen", as base words of their own); then the
 * word bank's.
 */
const LANGUAGES = {
  es: [['forms.es.txt.gz', 'wiktionary']],
  ar: [['forms.ar.txt.gz', 'wiktionary']],
  // Built in this repo from the Wiktextract export (tools/build-forms.py, 14 Dec 2026).
  it: [['forms.it.txt.gz', 'wiktionary']],
  pt: [['forms.pt.txt.gz', 'wiktionary']],
  fr: [['forms.fr.txt.gz', 'wiktionary']],
  de: [['forms.de.txt.gz', 'wiktionary']],
  ru: [['forms.ru.txt.gz', 'wiktionary']],
  uk: [['forms.uk.txt.gz', 'wiktionary']],
  id: [['forms.id.txt.gz', 'wiktionary']],
  tr: [['forms.tr.txt.gz', 'wiktionary']],
  sv: [['forms.sv.txt.gz', 'wiktionary']],
  // Danish: Wiktionary's table first, then the forms of COR it lacks (lækkert, stråler; tools/build-danish-dannet.py).
  da: [
    ['forms.da.txt.gz', 'wiktionary'],
    ['forms.da.cor.txt.gz', 'cor'],
  ],
  nl: [['forms.nl.txt.gz', 'wiktionary']],
  en: [['forms.en.txt.gz', 'wiktionary']],
  pl: [['forms.pl.txt.gz', 'wiktionary']],
  fi: [['forms.fi.txt.gz', 'wiktionary']],
  // Hindi noun, adjective and verb forms (sprint 2, 15 Dec 2026: तैयारियां, पहुंचेंगे and माताएं had no definition).
  hi: [['forms.hi.txt.gz', 'wiktionary']],
  // Nynorsk forms Bokmål lacks, or knows only as rare words (kjem, gjekk): first, so that such a form is first read
  // as the Nynorsk word (tools/build-nynorsk-forms.py). It holds no form the Bokmål tables read otherwise.
  nb: [
    ['forms.nb.nynorsk.txt.gz', 'wiktionary'],
    ['forms.nb.wiktionary.txt.gz', 'wiktionary'],
    ['forms.nb.ordbank.txt.gz', 'ordbank'],
  ],
};

/**
 * Languages that got a table after version 2.5.0 (src/app/first-table.ts). That version would use one as soon as it is
 * listed, and join levels that the new version keeps apart, so index.json, which it reads, leaves them out.
 */
const AFTER_2_5 = ['en'];

const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Counts as the app reads the file (src/forms/table.ts): distinct forms with a dictionary form, form–dictionary-form pairs, lines. */
function counts(text) {
  const lines = text.split('\n');
  if (lines[0] !== '#hilight-forms 1 lemma-edits') throw new Error('not a forms table');
  const forms = new Set();
  let pairs = 0;
  let lemmas = 0;
  for (const line of lines.slice(1)) {
    if (!line) continue;
    lemmas++;
    const [lemma, ...edits] = line.split(' ');
    for (const edit of edits) {
      pairs++;
      const bar = edit.indexOf('|');
      forms.add(lemma.slice(0, B36.indexOf(edit[0])) + edit.slice(1, bar < 0 ? undefined : bar));
    }
  }
  return { forms: forms.size, pairs, lemmas };
}

function file(path, source) {
  const bytes = readFileSync(join(DIR, path));
  return {
    path,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex').slice(0, 16),
    ...counts(gunzipSync(bytes).toString('utf8')),
    ...SOURCES[source],
  };
}

const manifest = {
  format: 1,
  built: BUILT,
  notice: 'NOTICE.txt',
  languages: Object.fromEntries(Object.entries(LANGUAGES).map(([code, files]) => [code, { files: files.map(([path, source]) => file(path, source)) }])),
};
const write = (name, list) => writeFileSync(join(DIR, name), `${JSON.stringify(list, null, 2)}\n`);
write('tables.json', manifest);
write('index.json', { ...manifest, languages: Object.fromEntries(Object.entries(manifest.languages).filter(([code]) => !AFTER_2_5.includes(code))) });
for (const [code, { files }] of Object.entries(manifest.languages)) {
  for (const f of files) console.log(`${code} ${f.path}: ${f.bytes} bytes, ${f.forms} forms, ${f.pairs} pairs, ${f.lemmas} lines`);
}
