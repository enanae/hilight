/**
 * Parts shared by the screens of a sort (stories SP4 to SP7): the top line with its dots and Undo, the word's
 * sentence and a short piece of it, the strip of where it is met, and the row of answers outside the levels.
 */
import type { JSX } from "preact";
import { tokenize, wordKey } from "../../../text/tokenizer";
import { standsFor } from "../../../vocab/stands-for";
import { metLine, type Outcome, type SortItem } from "../../../pile/pile";
import { levelName } from "../LevelMark";
import { levels } from "../../state";
import { BookTrack } from "../vocab/BookTrack";
import { SentenceText } from "../vocab/SentenceText";

/** Longer than this, a card's sentence is shown as a piece around the word. */
const LONG_SENTENCE_CHARS = 120;
/** The piece: this many words before the word, and the word with this many after it. */
const PIECE_BEFORE = 3;
const PIECE_WORDS = 7;

/** The top line: what this screen is, a dot per word, the last answer, and Undo (D8: near at hand, away from the thumb). */
export function TopLine({
  label,
  count,
  done,
  last,
  onUndo,
}: {
  label: string;
  count: number;
  done: number;
  last: string | null;
  onUndo: (() => void) | null;
}): JSX.Element {
  return (
    <div class="sort-top">
      {label && <span class="sort-top-label">{label}</span>}
      <span
        class="sort-dots"
        aria-label={`${Math.min(done, count)} of ${count} sorted`}
        role="img"
      >
        {Array.from({ length: count }, (_, i) => (
          <i
            key={i}
            class={i < done ? "done" : i === done ? "now" : undefined}
          />
        ))}
      </span>
      {last && <span class="sort-top-last">{last}</span>}
      <button
        type="button"
        class="btn-secondary btn-small sort-undo"
        data-key="z"
        aria-keyshortcuts="Z"
        disabled={onUndo === null}
        onClick={() => onUndo?.()}
      >
        Undo
        <Key>Z</Key>
      </button>
    </div>
  );
}

const matcher = (item: SortItem, lang: string) => (key: string) =>
  standsFor(key, item.word, lang);

/** The word's sentence wearing its level, whole when short, else the piece around it (D2). */
export function CardSentence({
  item,
  lang,
}: {
  item: SortItem;
  lang: string;
}): JSX.Element | null {
  if (!item.sentence) return null;
  const text =
    item.sentence.length > LONG_SENTENCE_CHARS
      ? pieceOf(item.sentence, lang, matcher(item, lang))
      : item.sentence;
  return (
    <p class="sort-sentence book-lang" lang={lang}>
      <SentenceText text={text} language={lang} matches={matcher(item, lang)} />
    </p>
  );
}

/** A short piece of the sentence around the word, the word in bold, for the check (D2). */
export function Snippet({
  item,
  lang,
}: {
  item: SortItem;
  lang: string;
}): JSX.Element | null {
  if (!item.sentence) return null;
  const matches = matcher(item, lang);
  const piece = pieceOf(item.sentence, lang, matches);
  return (
    <span class="sort-snippet book-lang" lang={lang}>
      {tokenize(piece, lang).map((token, i) =>
        token.isWord && matches(wordKey(token, lang)) ? (
          <b key={i}>{token.text}</b>
        ) : (
          token.text
        ),
      )}
    </span>
  );
}

/** "…pie sobre la almohada, un ratón muy…": a few words either side of the word, with ellipses where it was cut. */
export function pieceOf(
  sentence: string,
  lang: string,
  matches: (key: string) => boolean,
): string {
  const tokens = tokenize(sentence.replace(/^…/, ""), lang);
  const words = tokens.map((t, i) => (t.isWord ? i : -1)).filter((i) => i >= 0);
  const hit = words.findIndex((i) => matches(wordKey(tokens[i]!, lang)));
  if (hit < 0) return sentence;
  const first = words[Math.max(0, hit - PIECE_BEFORE)]!;
  const lastWord = Math.min(
    words.length - 1,
    Math.max(0, hit - PIECE_BEFORE) + PIECE_WORDS - 1,
  );
  const last = words[lastWord]!;
  const text = tokens
    .slice(first, last + 1)
    .map((t) => t.text)
    .join("");
  return `${first > 0 ? "…" : ""}${text}${last < tokens.length - 1 ? "…" : ""}`;
}

/** The word in large type, how often it was met, and the strip of where. */
export function WordHead({ item }: { item: SortItem }): JSX.Element {
  return (
    <>
      <div class="sort-word">{item.word}</div>
      <p class="sort-met">{metLine(item)}</p>
      {item.places.length > 0 && (
        <BookTrack
          places={item.places}
          current={-1}
          readTo={item.readTo}
          onPick={() => {}}
        />
      )}
    </>
  );
}

/** The row under the levels: A name and Not for me (SP11), each a cell of a pick-one row. */
export function OutsideRow({
  current,
  onChoose,
  keys = false,
}: {
  current: Outcome | null;
  onChoose(outcome: Outcome): void;
  keys?: boolean;
}): JSX.Element {
  return (
    <div class="joined-row sort-outside" role="group" aria-label="Not a level">
      <button
        type="button"
        data-key={keys ? "n" : undefined}
        aria-pressed={current === "name"}
        onClick={() => onChoose("name")}
      >
        <span>A name{keys && <Key>N</Key>}</span>
      </button>
      <button
        type="button"
        data-key={keys ? "x" : undefined}
        aria-pressed={current === "skip"}
        onClick={() => onChoose("skip")}
      >
        <span>Not for me{keys && <Key>X</Key>}</span>
      </button>
    </div>
  );
}

/** A key's chip on its button (story SP12); hidden where the pointer is a finger. */
export function Key({ children }: { children: string }): JSX.Element {
  return (
    <kbd class="key-chip" aria-hidden="true">
      {children}
    </kbd>
  );
}

/** An outcome's name: the level's own name, "A name" or "Not for me". */
export function outcomeName(outcome: Outcome): string {
  if (outcome === "name") return "A name";
  if (outcome === "skip") return "Not for me";
  return levelName(levels.value, outcome.level);
}
