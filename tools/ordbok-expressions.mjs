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

const [file] = process.argv.slice(2);
if (!file) throw new Error('usage: ordbok-expressions <article.json.gz>');
const articles = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'));

const SHORT_FORMS = { e_l: 'e.l.', f_eks: 'f.eks.', bl_a: 'bl.a.', o_l: 'o.l.', jf: 'jf.', osv: 'osv.' };
/** An explanation that only points elsewhere: "jf. X", "forkortet X", "fork. X", "se X". */
const POINTER = /^(?:jf|fork|forkortet|se|sml|motsatt)\b/u;

/** An explanation's text: its "$" marks filled with the words or references they stand for. */
function filled(element) {
  let text = element.content ?? '';
  for (const item of element.items ?? []) {
    const word = item.text ?? item.lemmas?.[0]?.lemma ?? item.id ?? '';
    text = text.replace('$', SHORT_FORMS[word] ?? word);
  }
  return text.replace(/\b(e_l|f_eks|bl_a|o_l)\b/gu, (short) => SHORT_FORMS[short]).replace(/\s+/gu, ' ').trim();
}

/** The explanations in a sub-article's body, not its examples. */
function explanations(body) {
  const found = [];
  const walk = (node) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') {
      if (node.type_ === 'explanation') {
        const text = filled(node);
        if (text && !POINTER.test(text)) found.push(text);
      }
      for (const [key, value] of Object.entries(node)) if (key !== 'quote' && key !== 'items') walk(value);
    }
  };
  walk(body);
  return [...new Set(found)];
}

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
process.stdout.write(JSON.stringify(expressions));
console.error(`${Object.keys(expressions).length} expressions`);
