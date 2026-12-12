#!/usr/bin/env node
/**
 * Reads the fixed expressions ("faste uttrykk") of Bokmålsordboka's open data and writes them as JSON, each with its
 * Norwegian explanations: { "se seg for": ["passe på", ...], ... }. English Wiktionary has about 800 Norwegian
 * expressions; Bokmålsordboka about 9,000, among them se seg for, slå til and ta seg av (Ane, 11 Dec 2026).
 * tools/translate-glosses.mjs turns the explanations into English, and tools/build-expressions.mjs adds them.
 *
 *   curl -s -o /tmp/bm-article.json.gz https://ord.uib.no/bm/fil/article.json.gz
 *   node tools/ordbok-expressions.mjs /tmp/bm-article.json.gz > /tmp/bm-expressions.json
 *
 * The data is Bokmålsordboka's, by Språkrådet and the University of Bergen (https://ordbokene.no/eng/about/open-data),
 * credited in public/forms/NOTICE.txt. Explanations that only point to another word ("jf. hundreogen", "forkortet
 * mht.") are left out; the dictionary's short forms written with underscores (e_l) are written out as Norwegian does.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { allDefinitions, explanations, filled } from './ordbok-text.mjs';

const [file] = process.argv.slice(2);
if (!file) throw new Error('usage: ordbok-expressions <article.json.gz>');
const articles = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'));

const expressions = {};
const walk = (node) => {
  if (Array.isArray(node)) node.forEach(walk);
  else if (node && typeof node === 'object') {
    if (node.type_ === 'sub_article') {
      const said = explanations(node.article?.body ?? {});
      for (const lemma of node.lemmas ?? []) if (said.length > 0 && !(lemma in expressions)) expressions[lemma] = said;
    }
    for (const value of Object.values(node)) walk(value);
  }
};
for (const article of Object.values(articles)) walk(article.body ?? {});
const fixed = Object.keys(expressions).length;

/**
 * Constructions: a definition's short examples that show what the word takes, with "noe" or "noen" for what may stand
 * there ("lengte etter noe", "få lov til noe", "gi noen lov til å gjøre noe"). The dictionary gives them as examples,
 * not as expressions, yet they are how the word is used with its preposition (Ane, 11 Dec: "fikk ikke lov til å gå"
 * read lov as "law", "lengtet etter" had no outline). Each is explained by its definition's explanations, and
 * tools/translate-glosses.mjs --expressions translates the construction itself where it can.
 */
const PLACEHOLDER = /(?:^|\s)(?:noe|noen|ens)(?:\s|$)/u;
const MOST_WORDS = 6;
/** Norwegian prepositions, as counted in real text (src/text/grammar/nb.txt). */
const PREPOSITIONS = new Set((readFileSync('src/text/grammar/nb.txt', 'utf8').split('\n').find((line) => line.startsWith('prepositions:')) ?? '').slice('prepositions:'.length).trim().split(' '));
let constructions = 0;
for (const article of Object.values(articles)) {
  for (const definition of allDefinitions(article.body?.definitions ?? [])) {
    const said = explanations({ elements: (definition.elements ?? []).filter((element) => element.type_ === 'explanation') });
    if (said.length === 0) continue;
    for (const element of definition.elements ?? []) {
      if (element.type_ !== 'example' || !element.quote) continue;
      const text = filled(element.quote);
      const words = text.split(' ');
      if (!PLACEHOLDER.test(text) || words.length < 2 || words.length > MOST_WORDS || !/^[\p{Ll} ]+$/u.test(text)) continue;
      // What the word takes, not a free example ("kjøpe noe til lav pris"): a preposition, and besides prepositions,
      // seg and the placeholders at most two words ("få lov til noe").
      const own = words.filter((word) => !PLACEHOLDER.test(word));
      if (!own.some((word) => PREPOSITIONS.has(word))) continue;
      if (own.filter((word) => !PREPOSITIONS.has(word) && word !== 'seg' && word !== 'å').length > 2) continue;
      if (!(text in expressions)) {
        expressions[text] = said;
        constructions++;
      }
    }
  }
}

process.stdout.write(JSON.stringify(expressions));
console.error(`${fixed} expressions, ${constructions} constructions`);
