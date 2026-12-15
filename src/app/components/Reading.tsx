/**
 * A word's reading as text, with any Zhuyin (ㄉㄧㄢˋ) in it marked as
 * Traditional Chinese: the interface font has no Zhuyin, and the browser's
 * fallback draws it small and thin next to pinyin, so it gets a Chinese font
 * and a size that matches the Latin letters (see .hl-zhuyin). The dot of the
 * neutral tone (˙ㄌㄜ) is drawn tiny in every font, so it is set larger.
 */
import type { JSX } from 'preact';

const ZHUYIN_RUN = /([㄀-ㄯㆠ-ㆿˊˇˋ˙]+(?: [㄀-ㄯㆠ-ㆿˊˇˋ˙]+)*)/u;

export function Reading({ text }: { text: string }): JSX.Element {
  const parts = text.split(ZHUYIN_RUN);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} class="hl-zhuyin" lang="zh-TW">
            {part.split(/(˙)/u).map((piece, j) => (piece === '˙' ? <span key={j} class="hl-zhuyin-neutral">˙</span> : piece))}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}
