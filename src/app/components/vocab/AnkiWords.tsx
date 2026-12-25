/** Words of an import from Anki, as its pages show them. */
import type { ComponentChildren, JSX } from 'preact';
import { bookText } from '../../../text/script';
import type { WordAtLevel } from '../../anki-import/plan';
import { formatCount } from '../../format';
import { LevelMark } from '../LevelMark';

/** How many words stand for all of them. */
const SAMPLE = 8;
/** The most a list shows: a longer one is only counted from there. */
const MOST_LISTED = 200;

/** Some of the words, spread over all of them, each with the look of its level. */
export function SomeWords({ words, language }: { words: readonly WordAtLevel[]; language: string }): JSX.Element {
  const step = Math.max(1, words.length / SAMPLE);
  const some = Array.from({ length: Math.min(SAMPLE, words.length) }, (_, i) => words[Math.floor(i * step)]!);
  return (
    <p class="anki-some" {...bookText(language)}>
      {some.map(({ shown, level }) => (
        <LevelMark key={shown} level={level}>
          {shown}
        </LevelMark>
      ))}
    </p>
  );
}

/** Words that are all named, up to a list's length. */
export const AllWords = ({ words, language }: { words: readonly WordAtLevel[]; language: string }): JSX.Element | null =>
  words.length === 0 ? null : (
    <p class="anki-some" {...bookText(language)}>
      {words.slice(0, MOST_LISTED).map(({ shown, level }) => (
        <LevelMark key={shown} level={level}>
          {shown}
        </LevelMark>
      ))}
    </p>
  );

interface FoldedProps {
  count: number;
  /** What follows the number, for one and for more. */
  one: string;
  more: string;
  /** The language of the texts, when they are the book's. */
  language?: string;
}

/** A line that says how many, which opens to show which. */
function Folded({ count, one, more, language, children }: FoldedProps & { children: readonly ComponentChildren[] }): JSX.Element | null {
  if (count === 0) return null;
  const line = `${formatCount(count)} ${count === 1 ? one : more}`;
  if (children.length === 0) return <p class="anki-folded">{line}</p>;
  return (
    <details class="anki-folded">
      <summary>{line}</summary>
      <ul {...(language ? bookText(language) : { dir: 'auto' as const })}>
        {children.map((child, i) => (
          <li key={i}>{child}</li>
        ))}
      </ul>
      {count > children.length && <p>{`and ${formatCount(count - children.length)} more`}</p>}
    </details>
  );
}

export const FoldedList = ({ texts, ...line }: FoldedProps & { texts: readonly string[] }): JSX.Element => <Folded {...line}>{texts.slice(0, MOST_LISTED)}</Folded>;

export const FoldedWords = ({ words, ...line }: FoldedProps & { words: readonly WordAtLevel[] }): JSX.Element => (
  <Folded {...line}>
    {words.slice(0, MOST_LISTED).map(({ shown, level }) => (
      <LevelMark level={level}>{shown}</LevelMark>
    ))}
  </Folded>
);
