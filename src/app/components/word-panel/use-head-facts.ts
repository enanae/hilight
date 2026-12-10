/**
 * The head facts of the word in the low word panel (story WP4): its article, its German plural and its Korean hanja,
 * read from its Wiktionary page once and kept on the device. The hanja shows only to a reader who reads them (WP2). Asked for only for a noun in a language that shows one
 * of them, after its definition has arrived, so that the line never waits for them.
 */
import { useEffect, useState } from 'preact/hooks';
import { ARTICLE_LANGUAGES, articleFor, factsFor, type HeadFacts } from '../../../dictionary/head-facts';
import { fetchHeadFacts, keptHeadFacts } from '../../../dictionary/word-history';
import { showsHanja } from '../../state';

export interface ShownHeadFacts {
  article: string | null;
  plural: string | null;
  hanja: string | null;
  /** What a dictionary prints after the word, in ink: a Polish noun's gender ("masculine"), a Polish verb's aspect
   * partner ("perfective zrobić"), an Arabic word's root ("ك ت ب"). */
  after: string | null;
}

const NONE: ShownHeadFacts = { article: null, plural: null, hanja: null, after: null };

const codeOf = (language: string) => language.split('-')[0] ?? language;

/** Whether the language's low line shows a head fact of a word of this part of speech (null: not known). */
const wanted = (language: string, partOfSpeech: string | null) => {
  const code = codeOf(language);
  const noun = partOfSpeech === null || /noun/i.test(partOfSpeech);
  if (code === 'ar') return true;
  if (code === 'pl') return noun || /verb/i.test(partOfSpeech ?? '');
  return noun && (ARTICLE_LANGUAGES.has(code) || code === 'ko');
};

const GENDER_NAMES: Record<string, string> = { m: 'masculine', f: 'feminine', n: 'neuter' };

function afterFor(code: string, facts: HeadFacts): string | null {
  if (code === 'ar') return facts.root ?? null;
  if (code !== 'pl') return null;
  if (facts.partner) return `${facts.partner.aspect} ${facts.partner.word}`;
  return facts.genders.length === 1 ? (GENDER_NAMES[facts.genders[0]!] ?? null) : null;
}

/** `page`: the word's Wiktionary page (its dictionary form as the dictionary spells it); null while it is not known. */
export function useHeadFacts(language: string, page: string | null, partOfSpeech: string | null): ShownHeadFacts {
  const asked = page !== null && wanted(language, partOfSpeech);
  const shown = (all: Parameters<typeof factsFor>[0] | null | undefined): ShownHeadFacts => {
    const facts = all ? (factsFor(all, partOfSpeech) ?? (codeOf(language) === 'ar' ? (all[0] ?? null) : null)) : null;
    if (!facts || !page) return NONE;
    const code = language.split('-')[0] ?? language;
    return {
      article: articleFor(language, page, facts.genders, facts.pluralNoun === true),
      plural: code === 'de' ? facts.plural : null,
      hanja: code === 'ko' ? facts.hanja : null,
      after: afterFor(code, facts),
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
  // Hanja only for a reader who said they read them (WP2): to others they are characters they cannot read.
  return showsHanja.value === true || facts.hanja === null ? facts : { ...facts, hanja: null };
}
