/**
 * Mark the rest at the end of a round from a chapter's end (study R3): the chapter end's own card, with its fresh count,
 * so that the reader can finish the job without going back. It asks as the chapter's card does (study C1): "Mark 296
 * Known" takes the pressed button's place, "Leave them unmarked" comes under it, and a double tap is not an answer.
 * Once marked, it says where to look the words over, and the chapter's own card says the same.
 */
import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { markChapterKnown, reader } from "../../actions";
import { DOUBLE_TAP_MS, noteMarkedAtEnd } from "../../chapter-end";
import { formatCount } from "../../format";
import type { RoundAtEnd } from "../../sort";
import { levels, messageAt, vocabularyVersion } from "../../state";
import { Icon } from "../Icon";
import { PlacedMessage } from "../PlacedMessage";

/** Where this card's Mark them Known message goes (MA4). */
const SORT_ROUND = "sort-round";

interface Props {
  atEnd: RoundAtEnd;
  /** While it asks, its answer is the one ink button on the screen (Mateus, round SF8b). */
  onAsking(asking: boolean): void;
  /** The rest marked: Sort N more has nothing left to offer from the chapter. */
  onMarked(): void;
}

export function RoundMarkRest({
  atEnd,
  onAsking,
  onMarked,
}: Props): JSX.Element | null {
  const version = vocabularyVersion.value;
  const known = levels.value.at(-1)!.name;
  const [count, setCount] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [marked, setMarked] = useState<number | null>(null);
  const [noteClosed, setNoteClosed] = useState(false);
  // The question takes the line's place at the line's height, so that the answer is where the button was (Ines, SF8b).
  const line = useRef<HTMLParagraphElement>(null);
  const [lineHeight, setLineHeight] = useState<number | null>(null);
  // Counted again when a word on the list is changed.
  useEffect(() => {
    let live = true;
    void reader
      .countSectionUnknown(atEnd.part)
      .then((n) => live && setCount(n));
    return () => {
      live = false;
    };
  }, [atEnd.part, version]);
  useEffect(() => {
    onAsking(asking);
    if (!asking) return setReady(false);
    const timer = setTimeout(() => setReady(true), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, [asking]);
  if (marked !== null) {
    // Just marked: the card says so, with Undo, until the reader's next step (MA4); then the note about Sort.
    if (messageAt("mark-rest", SORT_ROUND)) {
      return (
        <div class="sort-box sort-round-rest">
          <PlacedMessage place="mark-rest" itemKey={SORT_ROUND} />
        </div>
      );
    }
    if (noteClosed) return null;
    return (
      <div class="sort-box sort-round-rest placed-message" role="status">
        <p>
          HiLight kept a note of{" "}
          {marked === 1 ? "this word" : `these ${formatCount(marked)} words`}.
          To look them over, open Sort and choose "Marked Known at a chapter end".
        </p>
        {/* Every message can be closed (R19). */}
        <button type="button" class="placed-message-close" aria-label="Dismiss" title="Dismiss" onClick={() => setNoteClosed(true)}>
          <Icon name="close" size={18} />
        </button>
      </div>
    );
  }
  if (count === 0) return null;
  const words = count === 1 ? "1 word" : `${formatCount(count ?? 0)} words`;
  return (
    <div class="sort-box sort-round-rest">
      {asking ? (
        <p
          class="sort-round-rest-question"
          role="status"
          style={lineHeight ? { minHeight: `${lineHeight}px` } : undefined}
        >
          Mark {words} as {known}?
        </p>
      ) : (
        <p ref={line}>
          {count === null
            ? "Counting the words still unknown…"
            : `${words} ${atEnd.where} ${count === 1 ? "is" : "are"} still unknown.`}
        </p>
      )}
      {asking ? (
        <div class="sort-round-rest-stack">
          <button
            type="button"
            class="btn-primary sort-wide sort-round-rest-yes"
            data-ready={ready || undefined}
            disabled={busy}
            onClick={async () => {
              if (!ready) return;
              setBusy(true);
              try {
                const section = reader.sectionIndex.peek();
                const n = await markChapterKnown(atEnd.part, { place: "mark-rest", key: SORT_ROUND });
                if (n > 0) {
                  noteMarkedAtEnd(
                    section,
                    atEnd.part === true ? undefined : atEnd.part,
                    n,
                  );
                  setMarked(n);
                  onMarked();
                }
              } finally {
                setBusy(false);
                setAsking(false);
              }
            }}
          >
            Mark {formatCount(count ?? 0)} {known}
          </button>
          <button
            type="button"
            class="btn-secondary sort-wide sort-round-rest-keep"
            disabled={busy}
            onClick={() => setAsking(false)}
          >
            {count === 1 ? "Leave it unknown" : "Leave them unknown"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          class="btn-secondary sort-wide sort-round-rest-btn"
          disabled={count === null}
          onClick={() => {
            setLineHeight(line.current?.getBoundingClientRect().height ?? null);
            setAsking(true);
          }}
        >
          Mark {count === 1 ? "it" : "them"} {known}
        </button>
      )}
      <p class="sort-note">
        {count === 1
          ? "If you mark it, HiLight keeps a list so that you can check it later."
          : "If you mark them, HiLight keeps a list so that you can check them later."}
      </p>
    </div>
  );
}
