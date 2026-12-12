/**
 * Compound nouns the table file has no row for, made from their last noun, in languages that write compounds as one
 * word and inflect only the last part: Norwegian eselbarnet is a form of eselbarn, which takes barn's table (eselbarn,
 * eselbarnet, eselbarn, eselbarna). A Scandinavian genitive (bestemors, honningguidens) is the form without its -s.
 *
 * The longest last part that is a noun is used, where the first part is a word of the table too (a form of one, or
 * one with a joining -s or -e: landsvei, barnehage); each part has at least three letters. So a name that only ends
 * in a noun (Simbegwire: wire) never finds one. Words that end in a noun but are no compound
 * (kanskje: kan + skje "spoon"; alltid; allerede) are listed in the file (`unsplit`), as tools/build-paradigms-ordbank.py
 * finds them with this same rule; the rule applies only where the file has that list.
 */
import { spellingsOf, type Paradigm, type ParadigmTable } from './paradigms';

const FIRST = 3;
const LAST = 3;

/** Languages whose genitive is the form with -s added (bestemor, bestemors). */
const S_GENITIVE = new Set(['nb', 'nn', 'sv', 'da']);

export function withCompoundHeads(language: string, table: ParadigmTable): ParadigmTable {
  const unsplit = table.unsplit;
  if (!unsplit) return table;
  const genitive = S_GENITIVE.has(language);
  const isWord = (part: string) => table.lemmasOf(part).length > 0 || table.of(part).length > 0;
  const firstPart = (part: string) => isWord(part) || (/[se]$/u.test(part) && part.length > FIRST && isWord(part.slice(0, -1)));
  const nounsOf = (form: string) => table.lemmasOf(form).filter((lemma) => table.of(lemma).some((p) => p.kind === 'noun'));
  const compoundOf = (form: string): string[] => {
    if (unsplit.has(form)) return [];
    for (let start = FIRST; start <= form.length - LAST; start++) {
      if (!firstPart(form.slice(0, start))) continue;
      const heads = nounsOf(form.slice(start));
      if (heads.length > 0) return heads.map((head) => form.slice(0, start) + head);
    }
    return [];
  };
  const withoutS = (form: string) => (genitive && form.length > LAST && form.endsWith('s') && !unsplit.has(form) ? form.slice(0, -1) : null);
  const compounded: ParadigmTable = {
    unsplit,
    of(word) {
      const own = table.of(word);
      if (own.length > 0 || unsplit.has(word)) return own;
      for (let start = FIRST; start <= word.length - LAST; start++) {
        if (!firstPart(word.slice(0, start))) continue;
        const nouns = table.of(word.slice(start)).filter((paradigm) => paradigm.kind === 'noun');
        if (nouns.length > 0) return nouns.slice(0, 1).map((paradigm) => withFront(paradigm, word.slice(0, start), word));
      }
      return [];
    },
    lemmasOf(form) {
      const lower = form.toLowerCase();
      const own = table.lemmasOf(lower);
      if (own.length > 0) return own;
      const stem = withoutS(lower);
      const genitive = stem !== null ? nounsOf(stem) : [];
      if (genitive.length > 0) return genitive;
      const found = compoundOf(lower);
      // Only a compound whose own table, made from its head, holds the form (the same head is found both ways).
      return (found.length > 0 || stem === null ? found : compoundOf(stem)).filter((lemma) => compounded.of(lemma).some((p) => [...p.cells.keys()].some((cell) => spellingsOf(p, cell).some((f) => f === lower || f === stem))));
    },
  };
  return compounded;
}

function withFront(paradigm: Paradigm, front: string, word: string): Paradigm {
  const others = paradigm.others && new Map([...paradigm.others].map(([name, forms]) => [name, forms.map((form) => front + form)]));
  return { ...paradigm, word, cells: new Map([...paradigm.cells].map(([name, form]) => [name, front + form])), ...(others && { others }) };
}
