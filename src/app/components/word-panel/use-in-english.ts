/** A marked phrase's sentence in English, with the words the phrase turned into, where this device translates without asking. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { phraseInEnglish, type Stretch } from '../../../phrases/words-in-english';
import type { ShownDefinition } from '../../../phrases/definition';
import { knownPiecesTranslation, knownTranslation, targetLanguage, translate, translatePieces, translationSupport, type TranslationSupport } from '../../../translate/translator';
import type { SentencePiece } from '../../../translate/marked';
import { textOf } from '../../marked-phrase';

export interface InEnglish {
  text: string;
  /** The words of it the phrase turned into, where they are certain; see phraseInEnglish. */
  bold: Stretch[];
}

/** Whether this device translates the language now; null while asking. `asked` changes when it may have become able to. */
export function useTranslationSupport(lang: string, asked: number): TranslationSupport | null {
  const [answer, setAnswer] = useState<{ lang: string; support: TranslationSupport } | null>(null);
  useEffect(() => {
    let current = true;
    void translationSupport(lang, targetLanguage(lang))
      .catch(() => 'none' as const)
      .then((support) => current && setAnswer({ lang, support }));
    return () => void (current = false);
  }, [lang, asked]);
  return answer?.lang === lang ? answer.support : null;
}

/** The sentences are translated once and kept (translator.ts); null while one is on its way, or could not be made. */
export function useInEnglish(sentences: readonly (readonly SentencePiece[])[], definition: ShownDefinition | null, lang: string, wanted: boolean): { all: (InEnglish | null)[]; working: boolean } {
  const to = targetLanguage(lang);
  // Bold words are borne out by the dictionary's definition, which is in English; a reader's own words may say anything.
  const against = definition?.source === 'Dictionary' && to === 'en' ? definition.text : null;
  const key = sentences.map(textOf).join('\n');
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    const made = sentences.flatMap((pieces) => [translate(textOf(pieces), lang, to), ...(against === null ? [] : [translatePieces(pieces, lang, to)])]);
    void Promise.allSettled(made).then(() => current && setSettled(key));
    return () => void (current = false);
  }, [key, lang, to, wanted, against === null]);
  const working = wanted && settled !== key;
  const all = useMemo(() => (working ? sentences.map(() => null) : sentences.map((pieces) => inEnglish(pieces, against, lang, to))), [key, working, against, lang, to]);
  return { all, working };
}

function inEnglish(pieces: readonly SentencePiece[], against: string | null, from: string, to: string): InEnglish | null {
  const text = knownTranslation(textOf(pieces), from, to);
  if (text === null) return null;
  const marked = against === null ? null : knownPiecesTranslation(pieces, from, to);
  return { text, bold: marked ? phraseInEnglish(marked.words, against!, text) : [] };
}
