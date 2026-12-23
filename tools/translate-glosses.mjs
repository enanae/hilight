#!/usr/bin/env node
/**
 * Translates short dictionary explanations with the app's own on-device engine (Bergamot, public/translation-engine)
 * in Node: { "key": ["explanation", ...] } in, the same with each explanation in the other language out. Used for
 * Bokmålsordboka's Norwegian expressions (tools/ordbok-expressions.mjs), which English Wiktionary lacks.
 *
 *   git clone --depth 1 --filter=blob:none --sparse https://github.com/enanae/hilight-translation-models /tmp/models
 *   (cd /tmp/models && git sparse-checkout set nben)
 *   node tools/translate-glosses.mjs /tmp/bm-expressions.json /tmp/bm-expressions-en.json nb en /tmp/models/nben
 *
 * About 3 minutes for 13,000 explanations. The engine is set up as src/translate/bergamot.worker.ts sets it up. A
 * translation starts in lower case when its source does (the engine capitalises: "Go in" for "gå inn"), and loses a
 * full stop its source did not have.
 *
 * With --expressions, the keys are expressions, and each is translated too. The engine knows many idioms whole ("gå seg
 * vill": get lost, where its explanation came out as "messing away"), and a translated expression fits English
 * Wiktionary's definition more often than its translated explanation does: 131 against 96 of the 243 Norwegian
 * expressions both dictionaries have (11 Dec 2026). But where the engine did not read the words as an expression, it
 * gives them word by word ("se seg for": look for; it means watch out). It then gives the same translation with one of
 * the expression's words left out ("se for": look for): it has passed over that word. So the expression's own
 * translation is used, alone, unless leaving out one of its words gives the same; else the explanations are.
 */
import fs from 'node:fs';
import { loadTranslator } from './translation-engine.mjs';

const expressions = process.argv.includes('--expressions');
const [input, output, from, to, MODELS] = process.argv.slice(2).filter((arg) => arg !== '--expressions');
if (!input || !output || !from || !to || !MODELS) throw new Error('usage: translate-glosses <in.json> <out.json> <from> <to> <models folder>');
const BATCH = 64;
/** English words that carry no meaning of their own here. */
const GLUE = new Set('a an the to of be is it its one oneself himself herself themselves someone something some his her their'.split(' '));


const t0 = Date.now();
const { translate: translateBatch, memoryMb } = await loadTranslator(from, to, MODELS);
const t1 = Date.now();
console.error(`engine and model ready in ${t1 - t0} ms`);

/** The texts translated, in order, tidied: lower case where the source is, no full stop the source had not. */
function translateAll(texts) {
  const results = new Array(texts.length);
  for (let i = 0; i < texts.length; i += BATCH) {
    const chunk = texts.slice(i, i + BATCH);
    translateBatch(chunk).forEach((t, j) => {
      const src = chunk[j].trim();
      let en = t.trim();
      if (!/[.!?]$/.test(src) && /\.$/.test(en) && !/\.\.\.$/.test(en)) en = en.slice(0, -1);
      if (/^\p{Ll}/u.test(src) && /^\p{Lu}\p{Ll}/u.test(en) && !/^I\b/u.test(en)) en = en[0].toLowerCase() + en.slice(1);
      results[i + j] = en;
    });
    if ((i / BATCH) % 40 === 0) console.error(`${i + chunk.length}/${texts.length} ${Date.now() - t1} ms`);
  }
  return results;
}

const data = JSON.parse(fs.readFileSync(input, 'utf8'));
const flat = [];
for (const [k, list] of Object.entries(data)) list.forEach((s, i) => flat.push([k, i, s]));
const results = translateAll(flat.map((c) => c[2]));
const outObj = {};
flat.forEach(([k, idx], n) => { (outObj[k] ??= [])[idx] = results[n]; });
if (expressions) {
  // Each expression as written (its first alternative: "[glatt|sleip] som en ål" as "glatt som en ål"), then once
  // with each of its words left out.
  const asked = [];
  for (const key of Object.keys(data)) {
    const words = key.replace(/\[([^|\]]+)[^\]]*\]/gu, '$1').split(/\s+/u).filter(Boolean);
    if (words.length < 2) continue;
    asked.push([key, -1, words.join(' ')]);
    words.forEach((_, i) => asked.push([key, i, [...words.slice(0, i), ...words.slice(i + 1)].join(' ')]));
  }
  const answers = translateAll(asked.map((a) => a[2]));
  const whole = new Map();
  const passedOver = new Set();
  asked.forEach(([key, i], n) => {
    if (i === -1) whole.set(key, answers[n]);
    else if (answers[n].toLowerCase() === whole.get(key)?.toLowerCase()) passedOver.add(key);
  });
  // Each word alone, to tell a translation made word by word ("i veien": in the road; "på tide": on time).
  const single = [...new Set([...whole.keys()].flatMap((key) => key.split(/\s+/u)))];
  const alone = new Map(translateAll(single).map((t, i) => [single[i], t]));
  let used = 0;
  let literal = 0;
  for (const [key, translation] of whole) {
    if (passedOver.has(key) || !translation) continue;
    if (wordByWord(key, translation) && !shareAWord(translation, outObj[key] ?? [])) {
      literal++;
      continue;
    }
    outObj[key] = [translation];
    used++;
  }
  console.log(`expressions translated whole: ${used} of ${whole.size}; ${passedOver.size} passed over a word, ${literal} word by word`);

  /**
   * Whether every word of the translation is one of the expression's words or one of their translations alone. Such
   * a translation is kept only where an explanation says the same ("gi opp": give up); else it is likely the words
   * and not the expression ("i veien" is in the way, not "in the road"), and the explanations are used.
   */
  function wordByWord(key, translation) {
    const known = new Set(key.split(/\s+/u).flatMap((word) => [word, ...(alone.get(word) ?? '').split(/\s+/u)]).map(stem));
    const own = translation.split(/[^\p{L}']+/u).filter((word) => word && !GLUE.has(word.toLowerCase())).map(stem);
    return own.length > 0 && own.every((word) => known.has(word));
  }
}

/** A word without its common English endings, in lower case, to compare forms ("growing", "grow"). */
function stem(word) {
  const lower = word.toLowerCase();
  for (const end of ['ing', 'ed', 'es', 's']) if (lower.endsWith(end) && lower.length > end.length + 2) return lower.slice(0, -end.length);
  return lower;
}

/** Whether the translation shares a word of meaning with one of the explanations. */
function shareAWord(translation, explanations) {
  const words = (text) => new Set(text.split(/[^\p{L}']+/u).filter((word) => word && !GLUE.has(word.toLowerCase())).map(stem));
  const own = words(translation);
  return explanations.some((explanation) => [...words(explanation)].some((word) => own.has(word)));
}
fs.writeFileSync(output, JSON.stringify(outObj, null, 0));
const t2 = Date.now();
console.log(`expressions ${Object.keys(outObj).length}, explanations ${flat.length}`);
console.log(`setup ${t1 - t0} ms, translation ${t2 - t1} ms, total ${t2 - t0} ms, memory ${memoryMb()} MiB`);
const step = Math.floor(flat.length / 30);
for (let n = 0; n < 30; n++) { const [k, , s] = flat[n * step]; console.log(`[${k}] ${s}  =>  ${results[n * step]}`); }
