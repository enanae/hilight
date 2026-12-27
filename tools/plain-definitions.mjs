/**
 * Writes the definitions of phrases as the app's own are written: "To grow rapidly." is "to grow rapidly".
 *
 *   node tools/plain-definitions.mjs    rewrite the lists in src/phrases/expressions/ and tools/expressions-own-*.txt in place
 *
 * In every language a definition speaks to the reader, in British spelling: "to lose one's head" is "to lose your
 * head", "as one pleases" is "as you please". Capitals and stops are changed in English alone. The entries of English in Wiktionary come with a capital and a full stop, which look like sentences in the word
 * panel; those of other languages do not. A first word keeps its capital if the list writes it so inside a definition
 * ("Chinese", "I"), and so does a sentence that is asked or called out ("Do you agree?").
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LISTS = fileURLToPath(new URL('../src/phrases/expressions/', import.meta.url));
const OWN_LISTS = fileURLToPath(new URL('./', import.meta.url));
/** A stop that belongs to the word before it: "etc.", "p.m.", "U.S.". */
const ABBREVIATED = /(?:\betc|\besp|\bvs|\bsb|\bsth|\bsmth|\bMr|\bMrs|\bDr|\bJr|\bSt|\b\p{L}\.\p{L}|\b\p{Lu})\.$/u;

/** How often each word stands inside a definition as written, with its capital or without. */
export function wordsInside(definitions) {
  const counts = new Map();
  for (const definition of definitions) {
    for (const [word] of definition.matchAll(/(?<=[\p{Ll},] )\p{L}+/gu)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return counts;
}

export function plainDefinition(definition, inside) {
  const [, mark, senses] = /^([\^~] )?(.*)$/su.exec(definition);
  return (mark ?? '') + senses.split('; ').map((sense) => withoutStop(withoutCapital(sense, inside))).join('; ');
}

function withoutCapital(sense, inside) {
  const first = /^\p{Lu}\p{Ll}*(?!\p{L})/u.exec(sense)?.[0];
  if (!first || /[?!]$/u.test(sense)) return sense;
  const lower = first.toLowerCase();
  return (inside.get(first) ?? 0) > (inside.get(lower) ?? 0) ? sense : lower + sense.slice(first.length);
}

const withoutStop = (sense) => (sense.endsWith('..') || ABBREVIATED.test(sense) ? sense : sense.replace(/\.$/u, ''));

/** "one's" of a person anyone may be, not of a loved one or of one of several. */
const ANYONES = /(?<!\b(?:no|every|any|some|each|loved|this|that|the|little|dear) )\bone['’]s\b/gu;
/** "as one pleases": the verb after "one" loses its -s with "you". */
const ONE_DOES = /\b(as|when|if|that|what|who|where|how|before|until|whether|than|something|everything|way|because|whatever) one (least )?(\p{Ll}+[^s\P{Ll}]s)\b/gu;
/** "a situation one does not like", and not "a bad one is" or "each one has". */
const ONE_IS = /(?<!\b(?:an?|the|this|which|no|any|every|each|some|only|other|bad|good|new|old|last|first|next|or|and|of) )\bone (is|has|does|was|did|had|goes|can|cannot|could|will|would|should|may|might|must)\b/gu;
const WITH_YOU = { is: 'are', has: 'have', does: 'do', was: 'were', goes: 'go' };
const withYou = (verb) => WITH_YOU[verb] ?? verb.replace(/(?<=sh|ch|ss|x)es$/u, '').replace(/ies$/u, 'y').replace(/s$/u, '');
const BRITISH = [
  [/\b(col|fav|hon|lab|hum|rum|harb|flav|neighb|behavi)or(?=(?:s|ed|ing|able|ably|ite|ites|hood|hoods|less|ful|al)?\b)/gu, '$1our'],
  [/\b(theat|cent)er(s?)\b/gu, '$1re$2'],
  [/\b(def|off)ense\b/gu, '$1ence'],
  [/\bgray\b/gu, 'grey'],
  [/\bplow(?=s|ed|ing|\b)/gu, 'plough'],
  [/\bjewelry\b/gu, 'jewellery'],
];

/** A definition as one that speaks to the reader, in British spelling. */
export function saidToTheReader(definition) {
  const toYou = definition
    .replace(ANYONES, 'your')
    .replace(/\boneself\b/gu, 'yourself')
    .replace(ONE_IS, (_, verb) => `you ${WITH_YOU[verb] ?? verb}`)
    .replace(ONE_DOES, (_, before, least, verb) => `${before} you ${least ?? ''}${withYou(verb)}`);
  return BRITISH.reduce((text, [american, british]) => text.replace(american, british), toYou);
}

function rewriteList(path, change) {
  const lines = readFileSync(path, 'utf8').split('\n').map((line) => (line.startsWith('#') ? [line] : line.split('\t')));
  const definitions = lines.flatMap(([, definition]) => definition ?? []);
  const plain = change(definitions);
  writeFileSync(path, lines.map(([phrase, ...rest]) => (rest[0] ? [phrase, plain(rest[0]), ...rest.slice(1)] : [phrase, ...rest]).join('\t')).join('\n'));
}

function rewriteLists() {
  const sources = [[LISTS, /^expressions-\w+\.txt$/u], [OWN_LISTS, /^expressions-own-\w+\.txt$/u]];
  for (const path of sources.flatMap(([folder, name]) => readdirSync(folder).filter((file) => name.test(file)).map((file) => folder + file))) {
    rewriteList(path, () => saidToTheReader);
  }
  rewriteList(`${LISTS}expressions-en.txt`, (definitions) => {
    const inside = wordsInside(definitions);
    return (definition) => plainDefinition(definition, inside);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) rewriteLists();
