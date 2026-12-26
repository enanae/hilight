/**
 * A word with its reading set above it as ruby. In Japanese the reading stands over the kanji alone, as furigana do in
 * print (see furigana.ts): none over a word in kana, none over the kana after a kanji. In Chinese it stands over the
 * whole word, which is all characters.
 */
import type { JSX } from 'preact';
import { furigana } from '../../text/furigana';
import { descriptionOf } from '../../languages/all';

export function WordReading({ word, reading, lang }: { word: string; reading: string | undefined; lang: string }): JSX.Element {
  if (!reading) return <>{word}</>;
  if (descriptionOf(lang)?.writing?.readingAboveCharacters !== 'characters alone') {
    return (
      <ruby>
        {word}
        <rt>{reading}</rt>
      </ruby>
    );
  }
  return (
    <>
      {furigana(word, reading).map((piece, i) =>
        piece.reading ? (
          <ruby key={i}>
            {piece.text}
            <rt>{piece.reading}</rt>
          </ruby>
        ) : (
          piece.text
        ),
      )}
    </>
  );
}
