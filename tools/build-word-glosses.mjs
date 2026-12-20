#!/usr/bin/env node
/**
 * Writes the app's own English definitions of words English Wiktionary has no entry for, from a reviewed JSON file,
 * as src/dictionary/glosses/glosses-<lang>.txt: one line per dictionary article, "word<TAB>part of speech<TAB>
 * definition<TAB>definition...", most useful article first (read by src/dictionary/word-glosses.ts).
 *
 *   node tools/build-word-glosses.mjs nb tools/words-nb-reviewed.json
 *   node tools/build-word-glosses.mjs da tools/words-da-reviewed.json glosses-da-own.txt
 *
 * Norwegian (12 Dec 2026): about 3,000 common words (nødt, dit, tvert, samvittighet, km) of the 50,000 most used
 * spellings had no definition. Their English definitions were written from Bokmålsordboka's explanations
 * (tools/ordbok-words.mjs; Språkrådet and the University of Bergen, CC BY 4.0, credited in public/forms/NOTICE.txt)
 * and reviewed; common English words whose Norwegian article is a rare homograph (being, used, hope) were left out,
 * since in a Norwegian book they are English.
 *
 * Danish (18 Dec 2026, reviewed 20 Dec): about 1,000 words of the Danish treebank (DDT) that neither Wiktionary nor
 * DanNet's English equivalents define (pressemeddelelse, lovgivning, fremover, iflg), written from DanNet's Danish
 * definitions. They go to their own file, glosses-da-own.txt, since glosses-da.txt is built by
 * tools/build-danish-dannet.py. Names, English words (you, all, new) and single letters were left out.
 */
import { readFileSync, writeFileSync } from 'node:fs';

/** Universal Dependencies word classes, as Wiktionary names parts of speech. */
const PARTS_OF_SPEECH = {
  NOUN: 'Noun', PROPN: 'Proper noun', VERB: 'Verb', AUX: 'Verb', ADJ: 'Adjective', ADV: 'Adverb', PRON: 'Pronoun',
  DET: 'Determiner', ADP: 'Preposition', CCONJ: 'Conjunction', SCONJ: 'Conjunction', INTJ: 'Interjection',
  NUM: 'Numeral', SYM: 'Symbol', ABBR: 'Abbreviation', PART: 'Particle',
};

const [language, file, out = `glosses-${language}.txt`] = process.argv.slice(2);
if (!language || !file) throw new Error('usage: build-word-glosses <language> <reviewed.json> [output file name]');
const words = JSON.parse(readFileSync(file, 'utf8'));
const clean = (text) => text.replace(/[\t\n]+/gu, ' ').trim();
const lines = [];
for (const word of Object.keys(words).sort()) {
  for (const article of words[word]) {
    const glosses = article.glosses.map(clean).filter(Boolean);
    if (glosses.length > 0) lines.push([word, PARTS_OF_SPEECH[article.class] ?? '', ...glosses].join('\t'));
  }
}
writeFileSync(`src/dictionary/glosses/${out}`, `${lines.join('\n')}\n`);
console.error(`${lines.length} articles of ${Object.keys(words).length} words`);
