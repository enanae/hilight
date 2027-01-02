/**
 * What a Ukrainian, Russian or Polish verb is made of, on one line (verb-parts.ts; drawings Ane saw on 28 Dec 2026):
 * "ви- finished (perfective) + пити", or "взяти finished (perfective) form of брати". It has the look of a Korean
 * verb's endings (WordPartsLine), since it says the same kind of thing: grammar, not another word. The ongoing verb
 * wears its level and opens its page. The low word panel and the word's page in Vocabulary show it.
 */
import type { JSX } from 'preact';
import { verbParts, type VerbParts } from '../../../families/verb-parts';
import { showsWordParts } from '../../state';
import { WordLink } from '../vocab/WordLink';
import { useFamilyFile } from '../../use-language-file';

const FINISHED = 'finished (perfective)';

/** `word`: a verb's dictionary form; null when no line is wanted. */
export function useVerbParts(language: string, word: string | null): VerbParts | null {
  const wanted = word !== null && showsWordParts.value;
  const data = useFamilyFile(language, wanted);
  return wanted && data ? verbParts(data, word) : null;
}

export function VerbPartsLine({ parts, lang, inBook, onOpen, class: extra }: { parts: VerbParts; lang: string; inBook: boolean; onOpen(word: string): void; class?: string }): JSX.Element {
  const piece = (text: string, says: string) => (
    <>
      <span class="book-lang" lang={lang}>
        {text}
      </span>{' '}
      <span class="word-panel-low-part-meaning">{says}</span>
    </>
  );
  const verb = (
    <>
      <WordLink word={parts.verb} language={lang} inBook={inBook} onOpen={onOpen} />{' '}
      {parts.pronoun && (
        <span class="book-lang" lang={lang}>
          {parts.pronoun}
        </span>
      )}
    </>
  );
  const plus = <span class="word-panel-low-part-join">+</span>;
  const look = 'word-panel-low-parts verb-parts' + (extra ? ` ${extra}` : '');
  // A sentence, which goes on to the next line between any two words of it on a small phone.
  if (parts.kind === 'form of')
    return (
      <p class={`${look} verb-parts-sentence`}>
        {piece([parts.word, parts.pronoun].filter(Boolean).join(' '), `${FINISHED} form of`)} {verb}
      </p>
    );
  return (
    <p class={look}>
      {parts.prefix && <span class="word-panel-low-part">{piece(parts.prefix, FINISHED)}</span>}
      <span class="word-panel-low-part">
        {parts.prefix && plus}
        {verb}
      </span>
      {parts.yourself && (
        <span class="word-panel-low-part">
          {plus}
          {piece(parts.yourself, 'yourself')}
        </span>
      )}
    </p>
  );
}
