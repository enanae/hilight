/**
 * A page with nothing on it yet (grey-text story GT6): one drawing, one short line in ink at body size, and one
 * button that moves the reader on. No paragraph of grey text: the drawing says what will fill the page.
 *
 * The drawings are larger members of the line-icon family (Icon.tsx): lines 1.75 wide with round ends, in second
 * ink, and at most one patch of a level colour.
 */
import type { JSX } from 'preact';

export type EmptyDrawing = 'diary' | 'practice' | 'sort' | 'vocabulary' | 'phrases';

interface Props {
  drawing: EmptyDrawing;
  line: string;
  button?: { label: string; onClick(): void } | null;
}

export function EmptyPage({ drawing, line, button }: Props): JSX.Element {
  return (
    <div class="empty-page">
      <Drawing name={drawing} />
      <p class="empty-page-line">{line}</p>
      {button && (
        <button type="button" class="btn-secondary empty-page-button" onClick={button.onClick}>
          {button.label}
        </button>
      )}
    </div>
  );
}

const DRAWINGS: Record<EmptyDrawing, JSX.Element> = {
  // An open book with a highlighted word on the left page and lines on the right: a page of the diary.
  diary: (
    <>
      <rect x="18" y="26" width="16" height="7" rx="2" class="empty-page-learning" />
      <path d="M10 12c10-4 20-3 34 4 14-7 24-8 34-4v48c-10-4-20-3-34 4-14-7-24-8-34-4Z M44 16v48" />
      <path d="M52 28h18 M52 36h14" opacity=".5" />
    </>
  ),
  // Two word cards, the front one with a highlighted word: words to practise.
  practice: (
    <>
      <path d="M26 12h44a4 4 0 0 1 4 4v34" opacity=".5" />
      <rect x="14" y="20" width="52" height="42" rx="4" />
      <rect x="24" y="33" width="22" height="8" rx="2" class="empty-page-learning" />
      <path d="M24 50h28" opacity=".5" />
    </>
  ),
  // A list of three rows, the first word highlighted, each row ending in ›: words saved in Vocabulary.
  vocabulary: (
    <>
      <rect x="10" y="8" width="68" height="56" rx="5" />
      <rect x="18" y="16" width="22" height="8" rx="2" class="empty-page-learning" />
      <path d="M48 20h12 M70 17l3 3-3 3" opacity=".5" />
      <path d="M10 32h68 M10 48h68" opacity=".5" />
      <path d="M18 40h18 M48 40h12 M70 37l3 3-3 3 M18 56h24 M48 56h10 M70 53l3 3-3 3" opacity=".5" />
    </>
  ),
  // A line of text with two words highlighted as one, and a short line under it: a saved phrase.
  phrases: (
    <>
      <path d="M8 22h12 M68 22h12 M8 50h50" opacity=".5" />
      <rect x="24" y="16" width="40" height="12" rx="3" class="empty-page-learning" />
      <path d="M28 22h12 M46 22h14" />
      <path d="M8 36h72" opacity=".5" />
    </>
  ),
  // A word card, its word underlined as an Unknown word, above two piles with an arrow down to each: words to sort.
  sort: (
    <>
      <rect x="28" y="4" width="32" height="22" rx="3" />
      <path d="M38 12h12" opacity=".5" />
      <path d="M36 18h16" stroke-width="2" class="empty-page-unknown" />
      <path d="M36 30l-12 12M24 34v8h8M52 30l12 12M64 34v8h-8" />
      <path d="M12 46h22M54 46h22" opacity=".5" />
      <rect x="8" y="50" width="30" height="16" rx="3" />
      <rect x="50" y="50" width="30" height="16" rx="3" />
    </>
  ),
};

function Drawing({ name }: { name: EmptyDrawing }): JSX.Element {
  return (
    <svg
      class="empty-page-drawing"
      width="88"
      height="72"
      viewBox="0 0 88 72"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {DRAWINGS[name]}
    </svg>
  );
}
