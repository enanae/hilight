/**
 * Chinese text with its pinyin over each run of Han characters: 給 with gěi over it, ……了 with le over 了
 * (Ane, 18 Dec 2026: no pinyin over the particles of a pattern card or a row of endings). Other text, text with no
 * known reading and other languages stay as they are: Japanese particles are kana already, and a Japanese word's
 * reading goes over its kanji only (WordReading).
 */
import type { ComponentChildren, JSX } from 'preact';
import { readingOf } from '../../text/word-reading';
import { descriptionOf } from '../../languages/all';

const HAN_RUN = /(\p{Script=Han}+)/u;

export function HanReading({ text, lang, children }: { text: string; lang: string; children?: ComponentChildren }): JSX.Element {
  const reading = descriptionOf(lang)?.writing?.readingAboveCharacters === 'words' ? readingOf(text, lang) : undefined;
  // A tapped word marked inside the text keeps its mark: the reading goes over the whole run.
  if (children !== undefined) {
    return reading ? (
      <ruby>
        {children}
        <rt>{reading}</rt>
      </ruby>
    ) : (
      <>{children}</>
    );
  }
  if (!reading) return <>{text}</>;
  return (
    <>
      {text.split(HAN_RUN).map((piece, i) => {
        const over = HAN_RUN.test(piece) ? readingOf(piece, lang) : undefined;
        return over ? (
          <ruby key={i}>
            {piece}
            <rt>{over}</rt>
          </ruby>
        ) : (
          piece
        );
      })}
    </>
  );
}
