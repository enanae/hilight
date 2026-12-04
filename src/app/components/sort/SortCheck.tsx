/**
 * Check before they count (story SP5): every word of the pass with a short piece of its sentence and its answer in a
 * pick-one row, which can still be changed. Nothing is saved before this screen. The line above the button says how
 * many go where; "Save, then sort 2" saves and goes on to the Not sure cards, "Save" to the end when there are none.
 */
import type { JSX } from "preact";
import {
  ANSWERS,
  outcomeOf,
  tally,
  type Answer,
  type Sort,
} from "../../../pile/pile";
import { levels } from "../../state";
import { LevelMark, levelWord } from "../LevelMark";
import { Icon } from "../Icon";
import { Key, Snippet, TopLine } from "./sort-parts";

const ANSWER_NAMES: Record<Answer, string> = {
  know: "Know it",
  unsure: "Not sure",
  name: "A name",
  skip: "Not for me",
};

interface Props {
  sort: Sort;
  /** On a computer, where the list beside it is the check (SP12): only the heading, the line and Save. */
  compact?: boolean;
  onChange(index: number, answer: Answer): void;
  onSave(): void;
  onUndo(): void;
}

export function SortCheck({
  sort,
  compact = false,
  onChange,
  onSave,
  onUndo,
}: Props): JSX.Element {
  const count = tally(sort);
  if (compact) {
    return (
      <div class="sort-body sort-check sort-check-compact">
        <TopLine
          label=""
          count={sort.items.length}
          done={sort.items.length}
          last={null}
          onUndo={onUndo}
        />
        <h3 class="sort-heading">Check before they count</h3>
        <p class="sort-hint">
          Click a word in the list to switch Know it and Not sure.
        </p>
        <p class="sort-summary" role="status">
          {summaryLine(count)}
        </p>
        <button
          type="button"
          class="btn-primary sort-wide"
          data-key="Enter"
          aria-keyshortcuts="Enter"
          onClick={onSave}
        >
          {count.unsure > 0 ? `Save, then sort ${count.unsure}` : "Save"}
          <Key>Enter</Key>
        </button>
      </div>
    );
  }
  return (
    <>
      <div class="sort-body sort-check">
        <TopLine
          label="Check before they count"
          count={sort.items.length}
          done={sort.items.length}
          last={null}
          onUndo={onUndo}
        />
        {sort.items.map((item, i) => {
          const given = sort.answers[i] ?? "unsure";
          return (
            <div key={item.word} class="sort-check-row">
              <div class="sort-check-word">
                <AnswerMark answer={given} lang={sort.language}>
                  {item.word}
                </AnswerMark>
                <Snippet item={item} lang={sort.language} />
              </div>
              <div
                class="joined-row sort-check-answers"
                role="group"
                aria-label={`Answer for ${item.word}`}
              >
                {ANSWERS.map((a) => (
                  <button
                    type="button"
                    key={a}
                    aria-pressed={given === a}
                    onClick={() => onChange(i, a)}
                  >
                    {ANSWER_NAMES[a]}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div class="sort-band">
        <p class="sort-summary" role="status">
          {summaryLine(count)}
        </p>
        <button
          type="button"
          class="btn-primary sort-wide"
          data-key="Enter"
          aria-keyshortcuts="Enter"
          onClick={onSave}
        >
          {count.unsure > 0 ? `Save, then sort ${count.unsure}` : "Save"}
          <Key>Enter</Key>
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </div>
    </>
  );
}

/** The word as it will be: wearing the level its answer gives, a name's mark, or muted for Not for me. */
function AnswerMark({
  answer,
  lang,
  children,
}: {
  answer: Answer;
  lang: string;
  children: string;
}): JSX.Element {
  const outcome = outcomeOf(answer);
  if (outcome === "skip")
    return <span class="sort-check-head sort-outside-word">{children}</span>;
  if (outcome === "name")
    return <span class="sort-check-head sort-name-word">{children}</span>;
  return (
    <LevelMark
      level={outcome.level}
      class="sort-check-head book-lang"
      lang={lang}
    >
      {children}
    </LevelMark>
  );
}

/** "2 known, 1 name, 1 not for me. 2 to sort next." */
export function summaryLine(count: Record<Answer, number>): string {
  const parts = [
    count.know > 0 && `${count.know} ${levelWord(levels.value, 2)}`,
    count.name > 0 && `${count.name} ${count.name === 1 ? "name" : "names"}`,
    count.skip > 0 && `${count.skip} not for me`,
  ].filter(Boolean);
  const saved = parts.length > 0 ? parts.join(", ") : "Nothing saved yet";
  return count.unsure > 0
    ? `${saved}. ${count.unsure} to sort next.`
    : `${saved}.`;
}
