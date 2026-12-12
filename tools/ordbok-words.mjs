#!/usr/bin/env node
/**
 * Bokmålsordboka's explanations of the words given, one per line on stdin, as JSON: { "nødt": [{ "class": "ADJ",
 * "senses": [["tvunget"], ...] }], ... }, one item per article (homographs apart), one list per sense. For the common
 * Norwegian words English Wiktionary has no entry for (dit, tvert, nødt, samvittighet), which
 * tools/build-word-glosses.mjs turns into the app's own list of English definitions once they are written in English.
 *
 *   node tools/ordbok-words.mjs /tmp/bm-article.json.gz < words.txt > /tmp/bm-words.json
 *
 * The data is Bokmålsordboka's, by Språkrådet and the University of Bergen (https://ordbokene.no/eng/about/open-data),
 * credited in public/forms/NOTICE.txt.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { allDefinitions, explanations } from './ordbok-text.mjs';

const [file] = process.argv.slice(2);
if (!file) throw new Error('usage: ordbok-words <article.json.gz> < words.txt');
const articles = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'));
const wanted = new Set(readFileSync(0, 'utf8').split('\n').map((word) => word.trim()).filter(Boolean));

/** A sense's own explanations: its elements', not those of the senses or expressions inside it. */
function senseExplanations(definition) {
  return explanations({ elements: (definition.elements ?? []).filter((element) => element.type_ === 'explanation') }, { pointers: true });
}

const words = {};
for (const article of Object.values(articles)) {
  for (const lemma of article.lemmas ?? []) {
    const word = lemma.lemma?.toLowerCase();
    if (!wanted.has(word)) continue;
    const senses = allDefinitions(article.body?.definitions ?? []).map(senseExplanations).filter((said) => said.length > 0);
    if (senses.length === 0) continue;
    (words[word] ??= []).push({ class: lemma.paradigm_info?.[0]?.tags?.[0] ?? '', senses });
  }
}
process.stdout.write(JSON.stringify(words));
console.error(`${Object.keys(words).length} of ${wanted.size} words explained`);
