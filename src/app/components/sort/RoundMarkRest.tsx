/**
 * Mark the rest at the end of a round from a chapter's end (study R3): the chapter end's own card, with its fresh count,
 * so that the reader can finish the job without going back. It asks as the chapter's card does (study C1): "Mark 296
 * Known" takes the pressed button's place, "Leave them unmarked" comes under it, and a double tap is not an answer.
 * Once marked, it says where to look the words over, and the chapter's own card says the same.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { markChapterKnown, reader } from '../../actions';
import { DOUBLE_TAP_MS, noteMarkedAtEnd } from '../../chapter-end';
import { formatCount } from '../../format';
import type { RoundAtEnd } from '../../sort';
import { levels, vocabularyVersion } from '../../state';

export function RoundMarkRest({ atEnd }: { atEnd: RoundAtEnd }): JSX.Element | null {
  const version = vocabularyVersion.value;
  const known = levels.value.at(-1)!.name;
  const [count, setCount] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [marked, setMarked] = useState<number | null>(null);
  // Counted again when a word on the list is changed.
  useEffect(() => {
    let live = true;
    void reader.countSectionUnknown(atEnd.part).then((n) => live && setCount(n));
    return () => {
      live = false;
    };
  }, [atEnd.part, version]);
  useEffect(() => {
    if (!asking) return setReady(false);
    const timer = setTimeout(() => setReady(true), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, [asking]);
  if (marked !== null) {
    return (
      <div class="sort-box sort-round-rest" role="status">
        <p>
          HiLight kept a note of {marked === 1 ? 'this word' : `these ${formatCount(marked)} words`}. When you have a minute, open Sort and choose "Marked all at once".
          Nothing reminds you.
        </p>
      </div>
    );
  }
  if (count === 0) return null;
  const words = count === 1 ? '1 word' : `${formatCount(count ?? 0)} words`;
  return (
    <div class="sort-box sort-round-rest">
      {asking ? (
        <p class="sort-round-rest-question" role="status">
          Mark {words} as {known}?
        </p>
      ) : (
        <p>{count === null ? 'Counting the words still unmarked…' : `${words} ${atEnd.where} ${count === 1 ? 'is' : 'are'} still unmarked.`}</p>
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
                const n = await markChapterKnown(atEnd.part);
                if (n > 0) {
                  noteMarkedAtEnd(section, atEnd.part === true ? undefined : atEnd.part, n);
                  setMarked(n);
                }
              } finally {
                setBusy(false);
                setAsking(false);
              }
            }}
          >
            Mark {formatCount(count ?? 0)} {known}
          </button>
          <button type="button" class="btn-secondary sort-wide sort-round-rest-keep" disabled={busy} onClick={() => setAsking(false)}>
            Leave them unmarked
          </button>
        </div>
      ) : (
        <button type="button" class="btn-secondary sort-wide sort-round-rest-btn" disabled={count === null} onClick={() => setAsking(true)}>
          Mark them {known}
        </button>
      )}
      <p class="sort-note">HiLight keeps a note of which words this marks, so you can check them later.</p>
    </div>
  );
}
