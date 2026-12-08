/**
 * A definition read off the sentence's translation, for a word the dictionary has no entry for (see sentence-help.ts).
 * It reads as a definition, in ink at the definition's size, so the reader gets an answer; the icon in front of it (a
 * word taken out of a line of the translation) and one short label under it show where it came from, so it is never
 * taken for the dictionary's word. Where there is room for one line only (the low word panel), the icon alone says it.
 */
import type { JSX } from 'preact';
import { Icon } from './Icon';

/** The label under a definition read off the sentence translation. */
export const FROM_SENTENCE = 'From the sentence translation';

export function FromSentence({ text, short = false, class: extra }: { text: string; short?: boolean; class?: string }): JSX.Element {
  return (
    <span class={`from-sentence${short ? ' from-sentence-short' : ''}${extra ? ` ${extra}` : ''}`}>
      <span class="from-sentence-text">
        <Icon name="from-sentence" size="1.1em" class="from-sentence-icon" />
        {short && <span class="visually-hidden">{FROM_SENTENCE}: </span>}
        {text}
      </span>
      {!short && <span class="from-sentence-label">{FROM_SENTENCE}</span>}
    </span>
  );
}
