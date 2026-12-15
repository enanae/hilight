/**
 * A line of app text with the book's words in it (book-pieces.ts): each book word in the book's face for its
 * language (.book-lang, style guide 6), the English around it in the face of the line. Used wherever a definition, a
 * label or a sentence of the app names a word of the book: the word panel, Define, Vocabulary, Practice and Sort.
 */
import type { JSX } from 'preact';
import { definitionPieces, markWords, type TextPiece } from '../book-pieces';

export function BookPieces({ pieces, lang }: { pieces: readonly TextPiece[]; lang: string }): JSX.Element {
  return (
    <>
      {pieces.map((piece, i) =>
        piece.book ? (
          <span key={i} class="book-lang" lang={lang}>
            {piece.text}
          </span>
        ) : (
          piece.text
        ),
      )}
    </>
  );
}

/** A definition of `word`, its book words in the book's face ("voks wax + barn child"). */
export function DefinitionText({ text, word, lang }: { text: string; word: string; lang: string }): JSX.Element {
  return <BookPieces pieces={definitionPieces(text, word)} lang={lang} />;
}

/** App text naming the book's `words` ("Now looked up as casa"), those words in the book's face. */
export function NamingText({ text, words, lang }: { text: string; words: readonly string[]; lang: string }): JSX.Element {
  return <BookPieces pieces={markWords(text, words)} lang={lang} />;
}

/** One book word inside app text. */
export function BookWord({ word, lang }: { word: string; lang: string }): JSX.Element {
  return (
    <span class="book-lang" lang={lang}>
      {word}
    </span>
  );
}
