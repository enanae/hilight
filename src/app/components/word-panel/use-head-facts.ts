/**
 * The head facts of the word in the low word panel (story WP4): its article, its German plural and its Korean hanja,
 * read from its Wiktionary page once and kept on the device. Asked for only for a noun in a language that shows one
 * of them, after its definition has arrived, so that the line never waits for them.
 */
import { useEffect, useState } from 'preact/hooks';
import { ARTICLE_LANGUAGES, articleFor, factsFor } from '../../../dictionary/head-facts';
import { fetchHeadFacts, keptHeadFacts } from '../../../dictionary/word-history';

export interface ShownHeadFacts {
  article: string | null;
  plural: string | null;
  hanja: string | null;
}

const NONE: ShownHeadFacts = { article: null, plural: null, hanja: null };

/** Whether the language's low line shows a head fact of a noun. */
const wanted = (language: string) => {
  const code = language.split('-')[0] ?? language;
  return ARTICLE_LANGUAGES.has(code) || code === 'ko';
};

/** `page`: the word's Wiktionary page (its dictionary form as the dictionary spells it); null while it is not known. */
export function useHeadFacts(language: string, page: string | null, partOfSpeech: string | null): ShownHeadFacts {
  const noun = partOfSpeech === null || /noun/i.test(partOfSpeech);
  const asked = page !== null && noun && wanted(language);
  const shown = (all: Parameters<typeof factsFor>[0] | null | undefined): ShownHeadFacts => {
    const facts = all ? factsFor(all, partOfSpeech) : null;
    if (!facts || !page) return NONE;
    const code = language.split('-')[0] ?? language;
    return {
      article: articleFor(language, page, facts.genders),
      plural: code === 'de' ? facts.plural : null,
      hanja: code === 'ko' ? facts.hanja : null,
    };
  };
  const [facts, setFacts] = useState<ShownHeadFacts>(() => (asked ? shown(keptHeadFacts(language, page)) : NONE));
  useEffect(() => {
    if (!asked) return setFacts(NONE);
    const kept = keptHeadFacts(language, page);
    if (kept) return setFacts(shown(kept));
    setFacts(NONE);
    const stop = new AbortController();
    void fetchHeadFacts(language, page, stop.signal).then((all) => {
      if (!stop.signal.aborted) setFacts(shown(all));
    });
    return () => stop.abort();
  }, [language, page, partOfSpeech, asked]);
  return facts;
}
