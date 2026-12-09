/**
 * The book's words inside a sentence of the app's own (R23 youssef-3, youssef-13). A sentence in English runs left to
 * right; a run of Arabic or Hebrew in it keeps its own direction only when it is set apart, or a mark at its end (the
 * "!" of "أُحِبُّ أَنْ أَقْرَأَ!") and the words beside it land on the wrong side. Each such run is put in a <bdi>.
 */
import type { ComponentChildren } from 'preact';

const LETTER = '\\p{Script=Arabic}\\p{Script=Hebrew}\\p{Script=Syriac}\\p{Script=Thaana}';
/** Inside a run: its letters, their marks, spaces, joiners and the Arabic comma, semicolon and question mark. */
const INSIDE = `${LETTER}\\p{M}\\s\\u200c\\u200d\\u060c\\u061b\\u061f`;
/** From the run's first letter to its last, and the marks that end a sentence after it. */
const RUN = new RegExp(`[${LETTER}](?:[${INSIDE}]*[${LETTER}\\p{M}])?[!?.…\\u061f]*`, 'gu');

/** The runs of right-to-left text in `text`, as [start, end] offsets. */
export function rightToLeftRuns(text: string): [number, number][] {
  return [...text.matchAll(RUN)].map((match) => [match.index, match.index + match[0].length]);
}

/** The text with each run of right-to-left words set apart, so that it runs right to left inside the sentence. */
export function withBookText(text: string): ComponentChildren {
  const runs = rightToLeftRuns(text);
  if (runs.length === 0) return text;
  const parts: ComponentChildren[] = [];
  let at = 0;
  for (const [start, end] of runs) {
    if (start > at) parts.push(text.slice(at, start));
    parts.push(<bdi key={start}>{text.slice(start, end)}</bdi>);
    at = end;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}
