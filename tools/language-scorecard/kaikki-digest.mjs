#!/usr/bin/env node
/**
 * Shrinks one language's Wiktextract export (kaikki.org, English Wiktionary) to what the language scorecard needs,
 * so the scorecard can be run again without downloading gigabytes. Reads the export on stdin, writes lines on stdout:
 *
 *   E <word> <part of speech> <flags> [<lemma>|<lemma>...]   one dictionary entry
 *   F <form> <lemma>                                         a form listed in an entry's form table
 *
 * Flags: d = at least one sense with a definition that is not only "form of" or "alternative of" another word;
 *        h = the entry has a word history (etymology text). Lemmas are the entry's "form of" and "alternative of"
 *        targets. Fields are tab-separated.
 *
 *   curl -s https://kaikki.org/dictionary/Danish/kaikki.org-dictionary-Danish.jsonl \
 *     | node tools/language-scorecard/kaikki-digest.mjs | gzip > /tmp/scorecard/da.digest.gz
 */
import { createInterface } from 'node:readline';

const SKIP_FORM_TAGS = new Set(['romanization', 'table-tags', 'inflection-template', 'class', 'transliteration']);
const clean = (s) => String(s).replace(/[\t\n]/g, ' ').trim();

function lemmasOf(entry) {
  const lemmas = new Set();
  for (const sense of entry.senses ?? []) {
    for (const link of [...(sense.form_of ?? []), ...(sense.alt_of ?? [])]) if (link.word) lemmas.add(clean(link.word));
  }
  return [...lemmas];
}

function hasOwnDefinition(entry) {
  return (entry.senses ?? []).some(
    (sense) => (sense.glosses ?? []).length > 0 && !sense.form_of && !sense.alt_of && !(sense.tags ?? []).includes('form-of'),
  );
}

const out = [];
const flush = () => { if (out.length) { process.stdout.write(out.join('\n') + '\n'); out.length = 0; } };
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  if (!line) continue;
  let entry;
  try { entry = JSON.parse(line); } catch { continue; }
  if (!entry.word) continue;
  const word = clean(entry.word);
  const flags = (hasOwnDefinition(entry) ? 'd' : '') + (entry.etymology_text ? 'h' : '');
  out.push(['E', word, entry.pos ?? '', flags || '-', lemmasOf(entry).join('|')].join('\t'));
  const seen = new Set();
  for (const form of entry.forms ?? []) {
    const f = clean(form.form ?? '');
    if (!f || f === word || f === '-' || seen.has(f)) continue;
    if ((form.tags ?? []).some((t) => SKIP_FORM_TAGS.has(t))) continue;
    seen.add(f);
    out.push(['F', f, word].join('\t'));
  }
  if (out.length > 5000) flush();
}
flush();
