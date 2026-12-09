/**
 * Verbs the table file has no row for, made from their last verb, in languages that conjugate only the verb at the
 * end of a word. Korean 돌아가다 takes 가다's forms (갔다: 돌아갔다), 혼인하다 takes 하다's and 꼬부라지다 takes 지다's;
 * Japanese 飛びまわる takes まわる's (まわった: 飛びまわった) and 抜きはじめる takes はじめる's. The longest last part with a
 * verb row is used, and it is at least two letters (지다, こむ), so a word that only ends in the same letter never
 * finds one.
 */
import type { Paradigm, ParadigmTable } from './paradigms';

/** The words that may be such a verb: Korean ones end in 다; Japanese ones are written in kanji and hiragana. */
const VERB_LIKE: Record<string, RegExp> = {
  ko: /^\p{Script=Hangul}{3,}$/u,
  ja: /^[\p{Script=Han}\p{Script=Hiragana}]{3,}$/u,
};

export function withLastVerbs(language: string, table: ParadigmTable): ParadigmTable {
  const verbLike = VERB_LIKE[language];
  if (!verbLike) return table;
  return {
    of(word) {
      const own = table.of(word);
      if (own.length > 0 || !verbLike.test(word) || (language === 'ko' && !word.endsWith('다'))) return own;
      const letters = [...word];
      for (let start = 1; start <= letters.length - 2; start++) {
        const head = letters.slice(start).join('');
        const verbs = table.of(head).filter((paradigm) => paradigm.kind === 'verb');
        if (verbs.length > 0) return verbs.slice(0, 1).map((paradigm) => withFront(paradigm, letters.slice(0, start).join(''), word));
      }
      return [];
    },
    lemmasOf: (form) => table.lemmasOf(form),
  };
}

function withFront(paradigm: Paradigm, front: string, word: string): Paradigm {
  return { ...paradigm, word, cells: new Map([...paradigm.cells].map(([name, form]) => [name, front + form])) };
}
