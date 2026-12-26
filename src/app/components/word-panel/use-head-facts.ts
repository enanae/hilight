/**
 * The head facts of the word in the low word panel (story WP4): its article, its German plural and its Korean hanja,
 * read from its Wiktionary page once and kept on the device. The hanja shows only to a reader who reads them (WP2). Asked for only for a noun in a language that shows one
 * of them, after its definition has arrived, so that the line never waits for them; a noun's article and plural come
 * from the form tables on the device where they know the word.
 */
import { readingDescriptionOf } from '../../../languages/reading/all';
import { useEffect, useState } from 'preact/hooks';
import { loadedParadigms, loadParadigms, type ParadigmTable } from '../../../forms/paradigms';
import { nounFactsFromTable } from '../../../forms/noun-facts';
import { articleFor, factsFor, genderBehindArticle, isProperNoun, showsArticles, type HeadFacts } from '../../../dictionary/head-facts';
import { fetchHeadFacts, keptHeadFacts } from '../../../dictionary/word-history';
import { showsHanja } from '../../state';

export interface ShownHeadFacts {
  article: string | null;
  plural: string | null;
  hanja: string | null;
  /** What a dictionary prints after the word, in ink: a Polish noun's gender ("masculine"), a Spanish one's that its article does not show (el agua, "feminine"), a Polish verb's aspect
   * partner ("perfective zrobić"), an Arabic word's root ("ك ت ب"). */
  after: string | null;
}

const NONE: ShownHeadFacts = { article: null, plural: null, hanja: null, after: null };


/** What the language shows beside a word, besides its article. */
const besideTheWord = (language: string) => readingDescriptionOf(language)?.wordPage?.besideTheWord;

/** Whether the language's low line shows a head fact of a word of this part of speech (null: not known). */
const wanted = (language: string, partOfSpeech: string | null) => {
  const beside = besideTheWord(language);
  // "Pronoun" is no noun: Norwegian han, French ils had an article before them ("en han", "les ils"; 14 Dec 2026).
  const noun = partOfSpeech === null || /\bnoun\b/i.test(partOfSpeech);
  if (beside === 'root') return true;
  if (beside === 'gender or partner') return noun || /verb/i.test(partOfSpeech ?? '');
  if (beside === 'hanja') return noun;
  // A name's line has no article and no plural, so nothing to ask for: "Tomás", not "el Tomás" (17 Dec 2026).
  return noun && !isProperNoun(partOfSpeech) && showsArticles(language);
};

const GENDER_NAMES: Record<string, string> = { m: 'masculine', f: 'feminine', n: 'neuter' };

function afterFor(language: string, facts: HeadFacts): string | null {
  const beside = besideTheWord(language);
  if (beside === 'root') return facts.root ?? null;
  if (beside !== 'gender or partner') return null;
  if (facts.partner) return `${facts.partner.aspect} ${facts.partner.word}`;
  return facts.genders.length === 1 ? (GENDER_NAMES[facts.genders[0]!] ?? null) : null;
}

/** The language's form tables once fetched; asked for here, and drawn again when they arrive. */
function useLoadedParadigms(language: string, wantedNow: boolean): ParadigmTable | null {
  const [, arrived] = useState(0);
  const table = loadedParadigms(language);
  useEffect(() => {
    if (table || !wantedNow || !showsArticles(language)) return;
    let live = true;
    void loadParadigms(language).then((found) => live && found && arrived((n) => n + 1));
    return () => void (live = false);
  }, [language, table, wantedNow]);
  return table;
}

/**
 * `page`: the word's Wiktionary page (its dictionary form as the dictionary spells it); null while it is not known.
 * `name`: the panel shows the word as a name, which takes no article or plural.
 * `guess`: the word as the line shows it while the dictionary has not answered. A noun's article and German plural
 * come from the form tables on the device when they know the word, so that they stand beside it from the first
 * moment and the word never moves (Ane, 10 Dec); Wiktionary's headword line is asked only for what the tables lack.
 */
export function useHeadFacts(language: string, page: string | null, partOfSpeech: string | null, guess: string | null = null, name = false): ShownHeadFacts {
  const beside = besideTheWord(language);
  const word = page ?? guess;
  const table = useLoadedParadigms(language, word !== null);
  const local = word !== null && wanted(language, partOfSpeech) ? nounFactsFromTable(language, table, word, partOfSpeech) : undefined;
  const asked = page !== null && wanted(language, partOfSpeech) && local === undefined;
  const shown = (all: Parameters<typeof factsFor>[0] | null | undefined): ShownHeadFacts => {
    const facts = all ? (factsFor(all, partOfSpeech) ?? (beside === 'root' ? (all[0] ?? null) : null)) : null;
    if (!facts || !page) return NONE;
    // Worked out each time they are shown, so that facts kept before 17 Dec 2026 give a name no article either.
    const noun = !isProperNoun(facts.partOfSpeech) && !isProperNoun(partOfSpeech);
    return {
      article: noun ? articleFor(language, page, facts.genders, facts.pluralNoun === true) : null,
      plural: noun && beside === 'plural' ? facts.plural : null,
      hanja: beside === 'hanja' ? facts.hanja : null,
      after: noun ? (genderBehindArticle(language, page, facts.genders, facts.pluralNoun === true) ?? afterFor(language, facts)) : afterFor(language, facts),
    };
  };
  const key = `${language}|${page}|${partOfSpeech}`;
  const [fetched, setFetched] = useState<{ key: string; facts: ShownHeadFacts } | null>(null);
  // Facts kept on the device are read while drawing, so that they are there in the first frame, not one frame later.
  const kept = asked ? keptHeadFacts(language, page) : undefined;
  useEffect(() => {
    if (!asked || kept) return;
    const stop = new AbortController();
    void fetchHeadFacts(language, page, stop.signal).then((all) => {
      if (!stop.signal.aborted) setFetched({ key, facts: shown(all) });
    });
    return () => stop.abort();
  }, [key, asked, kept === undefined]);
  const found: ShownHeadFacts = local ? { ...NONE, ...local } : kept ? shown(kept) : fetched?.key === key ? fetched.facts : NONE;
  // A word the panel shows as a name (the reader named it, or the book's analyser or the sentence's translation reads
  // it as one) takes no article, whatever class the dictionary gives its page: Rosa is not "la Rosa".
  const facts = name && (found.article !== null || found.plural !== null) ? { ...found, article: null, plural: null, after: null } : found;
  // Hanja only for a reader who said they read them (WP2): to others they are characters they cannot read.
  return showsHanja.value === true || facts.hanja === null ? facts : { ...facts, hanja: null };
}
