/**
 * Reading Bokmålsordboka's open data (https://ord.uib.no/bm/fil/article.json.gz): an explanation's text with its
 * "$" marks filled in, a body's explanations, and every definition of an article. Shared by
 * tools/ordbok-expressions.mjs and tools/ordbok-words.mjs.
 */
const SHORT_FORMS = { e_l: 'e.l.', f_eks: 'f.eks.', bl_a: 'bl.a.', o_l: 'o.l.', jf: 'jf.', osv: 'osv.' };
/** An explanation that only points elsewhere: "jf. X", "forkortet X", "fork. X", "se X". */
const POINTER = /^(?:jf|fork|forkortet|se|sml|motsatt)\b/u;

/** An explanation's text: its "$" marks filled with the words or references they stand for. */
export function filled(element) {
  let text = element.content ?? '';
  for (const item of element.items ?? []) {
    const word = item.text ?? item.lemmas?.[0]?.lemma ?? item.id ?? '';
    text = text.replace('$', SHORT_FORMS[word] ?? word);
  }
  return text.replace(/\b(e_l|f_eks|bl_a|o_l)\b/gu, (short) => SHORT_FORMS[short]).replace(/\s+/gu, ' ').trim();
}

/**
 * The explanations in a sub-article's body, not its examples. `pointers`: keep those that only point to another word
 * ("forkortet kilometer"): for a word with nothing else, they are what it means.
 */
export function explanations(body, { pointers = false } = {}) {
  const found = [];
  const walk = (node) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') {
      if (node.type_ === 'explanation') {
        const text = filled(node);
        if (text && (pointers || !POINTER.test(text))) found.push(text);
      }
      for (const [key, value] of Object.entries(node)) if (key !== 'quote' && key !== 'items') walk(value);
    }
  };
  walk(body);
  return [...new Set(found)];
}

/** Every definition of an article, those inside others too. */
export function allDefinitions(definitions) {
  return definitions.flatMap((definition) => [definition, ...allDefinitions((definition.elements ?? []).filter((element) => element.type_ === 'definition'))]);
}

