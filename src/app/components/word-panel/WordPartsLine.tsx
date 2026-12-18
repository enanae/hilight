/**
 * The word's parts on one line of plain text (word parts round, WP1 and WP5, combined check K1): each part in the
 * book's face with its meaning muted after it, joined by "+" (Tasche + Lampe), or the syllable a Sino-Korean word
 * shares with another word, and that word's definition ("관 as in 도서관 library"). Plain text, not buttons: as pills they looked like the buttons
 * under them. One line: a row that would not fit is left out rather than wrapped or cut. The low word panel shows it
 * above its buttons, Practice on the answer side of a card, so the word is split the same way on both.
 */
import { HanReading } from '../HanReading';
import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { isRightToLeft } from '../../../text/script';
import { showsHanja } from '../../state';
import type { ShownParts } from './use-word-parts';

export function WordPartsLine({ parts, lang, class: extra }: { parts: NonNullable<ShownParts>; lang: string; class?: string }): JSX.Element | null {
  const row = useRef<HTMLParagraphElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    setFits(true);
  }, [parts]);
  useLayoutEffect(() => {
    const el = row.current;
    if (el && fits && el.scrollWidth > el.clientWidth + 1) setFits(false);
  });
  if (!fits) return null;
  return (
    // A right-to-left book's parts run its way: وَ "and" first, on the right.
    <p ref={row} class={'word-panel-low-parts' + (extra ? ` ${extra}` : '')} dir={isRightToLeft(lang) ? 'rtl' : undefined}>
      {parts.kind === 'parts' ? (
        parts.parts.map((part, i) => (
          <span key={i} class="word-panel-low-part">
            {i > 0 && <span class="word-panel-low-part-join">+</span>}
            {/* A verb form's row has its meaning alone (use-form-row.ts): no empty part to leave a gap before it. */}
            {part.text && (
              <span class="book-lang" lang={lang}>
                <HanReading text={part.text} lang={lang} />
              </span>
            )}
            {part.meaning && <span class="word-panel-low-part-meaning">{part.meaning}</span>}
          </span>
        ))
      ) : (
        <>
          <span class="book-lang" lang={lang}>
            {parts.shared.syllable}
          </span>
          {showsHanja.value === true && <span class="word-panel-low-hanja">({parts.shared.hanja})</span>}
          <span class="word-panel-low-part-meaning">as in</span>
          <span class="book-lang word-panel-low-part-example" lang={lang}>
            {parts.shared.example}
          </span>
          {parts.shared.exampleMeaning && <span class="word-panel-low-part-meaning">{parts.shared.exampleMeaning}</span>}
        </>
      )}
    </p>
  );
}
