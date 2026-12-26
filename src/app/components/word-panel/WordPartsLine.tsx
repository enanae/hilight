/**
 * The word's parts on one line of plain text (word parts round, WP1 and WP5, combined check K1): each part in the
 * book's face with its meaning muted after it, joined by "+" (Tasche + Lampe), or the syllable a Sino-Korean word
 * shares with another word, and that word's definition ("관 as in 도서관 library"). Plain text, not buttons: as pills they looked like the buttons
 * under them. A row too long for one line goes on to the next, between two parts, and is never cut (three simulated
 * readers pushed a cut one sideways to read the rest, 25 Dec 2026, and went to the next word). The low word panel shows it
 * above its buttons, Practice on the answer side of a card, so the word is split the same way on both.
 */
import { HanReading } from '../HanReading';
import type { JSX } from 'preact';
import { showsHanja } from '../../state';
import type { ShownParts } from './use-word-parts';
import { isRightToLeft } from '../../../languages/writing';

export function WordPartsLine({ parts, lang, class: extra }: { parts: NonNullable<ShownParts>; lang: string; class?: string }): JSX.Element {
  return (
    // A right-to-left book's parts run its way: وَ "and" first, on the right.
    <p class={'word-panel-low-parts' + (extra ? ` ${extra}` : '')} dir={isRightToLeft(lang) ? 'rtl' : undefined}>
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
