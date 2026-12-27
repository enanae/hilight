import type { JSX } from 'preact';

/**
 * The app's icons, drawn for it on a 24-unit grid: lines in the text's colour,
 * 1.75 units wide with round ends, no fill (a few dots are filled circles).
 * One icon per action, wherever the action appears. An icon is decoration:
 * the button around it carries the name.
 */
const SHAPES = {
  contents: (
    <>
      <path d="M8.83 6.24h12.67M8.83 12h12.67M8.83 17.76h12.67" />
      <Dot x={3.94} y={6.24} r={1.44} />
      <Dot x={3.94} y={12} r={1.44} />
      <Dot x={3.94} y={17.76} r={1.44} />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  // Where the words are kept (motion round 12): a phone or tablet, and a laptop.
  // Lines of text with a check: every word of the chapter marked known.
  'mark-known': <path d="M3.5 6h13M3.5 10.5h13M3.5 15h6M12.5 17l2.75 2.75L20.5 14" />,
  // A word boxed in a line of text and an arrow on to the next: words one at a time.
  review: (
    <>
      <rect x="2.5" y="5" width="11" height="9" rx="2" />
      <path d="M5.5 9.5h5M16.5 9.5h5M8 18.5h10.5M16.25 16.25l2.25 2.25-2.25 2.25" />
    </>
  ),
  // A stack of word cards: the reader's words.
  vocabulary: (
    <>
      <path d="M7.5 3.5h9M5.5 6.5h13" />
      <rect x="3.5" y="9.5" width="17" height="11" rx="1.5" />
      <path d="M7 13.5h7M7 17h4" />
    </>
  ),
  more: (
    <>
      <Dot x={5} y={12} r={1.6} />
      <Dot x={12} y={12} r={1.6} />
      <Dot x={19} y={12} r={1.6} />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h8.75M17.25 7H20M4 12h2.75M11.25 12H20M4 17h10.75M19.25 17H20" />
      <circle cx="15" cy="7" r="2.25" />
      <circle cx="9" cy="12" r="2.25" />
      <circle cx="17" cy="17" r="2.25" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4" />
      <Dot x={12} y={16.9} r={1.1} />
    </>
  ),
  focus: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  // The focus corners turned inward: leaving focus mode.
  'exit-focus': <path d="M9 4v5H4M15 4v5h5M20 15h-5v5M4 15h5v5" />,
  reference: (
    <>
      <rect x="3" y="4.5" width="8" height="15" rx="1.5" />
      <rect x="13" y="4.5" width="8" height="15" rx="1.5" />
      <path d="M15.5 9h3M15.5 12h3M15.5 15h2" />
    </>
  ),
  'open-book': (
    <path d="M12 7c-1.6-1.4-4-2-8.5-2v13c4.5 0 6.9.6 8.5 2 1.6-1.4 4-2 8.5-2V5c-4.5 0-6.9.6-8.5 2zM12 7v13" />
  ),
  'close-book': <path d="M10 4H5.5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1H10M15 8l4 4-4 4M19 12H9.5" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  'back-up': <path d="M4 14.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3.5M12 4v11M7.5 10.5L12 15l4.5-4.5" />,
  import: <path d="M4 14.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3.5M12 15V4M7.5 8.5L12 4l4.5 4.5" />,
  // A web browser such as Safari, drawn as a compass, not Safari's own icon (the Home Screen welcome's first step).
  browser: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </>
  ),
  // Safari's Share: a box with an arrow up out of it (the Home Screen steps, story O5).
  share: <path d="M8.5 9.5H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7.5a2 2 0 0 0-2-2h-1.5M12 14V3.5M8.5 7L12 3.5 15.5 7" />,
  // Add to Home Screen: a plus in a rounded square.
  'add-square': (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8.5v7M8.5 12h7" />
    </>
  ),
  // A text the reader copied: a clipboard with lines on it.
  paste: <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 3.5h6v3.5H9zM9 12h6M9 16h4" />,
  // Words carried from one place to the other: two arrows, there and back.
  move: <path d="M4 8.5h14M14.5 5L18 8.5 14.5 12M20 15.5H6M9.5 12L6 15.5 9.5 19" />,
  language: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c-2.4 2.5-3.6 5.5-3.6 9s1.2 6.5 3.6 9c2.4-2.5 3.6-5.5 3.6-9S14.4 5.5 12 3z" />
    </>
  ),
  'chevron-right': <path d="M9.5 6l6 6-6 6" />,
  'chevron-left': <path d="M14.5 6l-6 6 6 6" />,
  'chevron-down': <path d="M6 9.5l6 6 6-6" />,
  'chevron-up': <path d="M6 14.5l6-6 6 6" />,
  // A level change drawn as before → after, in the message line (GR6).
  'arrow-right': <path d="M5 12h13.5M13.5 7l5 5-5 5" />,
  // The same arrow pointing up: words moved up a level (R21 D, Practice's "Move all up a level").
  'arrow-up': <path d="M12 19V5.5M7 10.5l5-5 5 5" />,
  // An arrow up and out to the right: the button opens a web page outside the app, in a new tab.
  out: <path d="M7.5 16.5l9-9M9.5 7.5h7v7" />,
  // Two devices and an arrow between them: moving to another device.
  'to-device': (
    <>
      <rect x="2.5" y="5" width="7" height="14" rx="1.6" />
      <rect x="14.5" y="5" width="7" height="14" rx="1.6" />
      <path d="M8 12h7M12.8 9.8L15 12l-2.2 2.2" />
    </>
  ),
  // Two drives, one on the other: what is stored on the device.
  storage: (
    <>
      <rect x="3.5" y="4.5" width="17" height="6.75" rx="1.6" />
      <rect x="3.5" y="12.75" width="17" height="6.75" rx="1.6" />
      <path d="M12 7.9h5M12 16.1h5" />
      <Dot x={7.2} y={7.9} r={1.1} />
      <Dot x={7.2} y={16.1} r={1.1} />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  undo: <path d="M9 13.5L4.5 9 9 4.5M4.5 9H15a5 5 0 0 1 0 10h-4" />,
  search: <path d="M15.2 15.2L20 20M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z" />,
  name: (
    <>
      <path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.4 7.4a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.4-7.4a1 1 0 0 1-.3-.7z" />
      <Dot x={8.5} y={8.5} r={1.3} />
    </>
  ),
  // Two word boxes either side of a dashed cut: where a word splits (cut it, or join it to the next).
  'fix-split': (
    <>
      <rect x="2.75" y="7" width="8" height="10" rx="1.9" fill="currentColor" fill-opacity=".14" />
      <rect x="13.25" y="7" width="8" height="10" rx="1.9" />
      <path d="M12 4v16" stroke-dasharray="2 2.5" />
    </>
  ),
  // A sheet with a folded corner and two lines: the reader's note.
  note: <path d="M4.93 2.75h9.25L19.07 7.65v13.6H4.93zM14.18 2.75V7.65H19.07M8.19 12.54h7.62M8.19 16.35h5.44" />,
  trash: <path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5" />,
  refresh: <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3l2.2 1.8M19.5 4v4.5H15" />,
  // Two arrows chasing each other, as a music player's repeat: how many times a phrase comes again in the book.
  repeat: <path d="M17 3l3 3-3 3M4 12v-1a5 5 0 0 1 5-5h11M7 21l-3-3 3-3M20 12v1a5 5 0 0 1-5 5H4" />,
  // A card with a tick, and one behind it: practice with cards.
  practice: <path d="M5 7h10.5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 5 7zM7.5 4H19a1.5 1.5 0 0 1 1.5 1.5V16M7 13.5l2 2 4-4" />,
  // The same with the front card filled green, once nothing is left to practise today.
  'practice-done': (
    <g class="icon-practice-done">
      <path d="M7.5 4H19a1.5 1.5 0 0 1 1.5 1.5V16" />
      <rect x="3.5" y="7" width="13.5" height="13" rx="1.5" />
      <path d="M7 13.5l2 2 4-4" />
    </g>
  ),
  // A calendar page: the reading diary, sittings by day.
  diary: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4M7.5 14h3M13.5 14h3M7.5 17.25h3" />
    </>
  ),
  // Two sheets, the front one with its lines: copies of your words (story KW5), and Settings' Data tab (SP7: one thing,
  // one picture). Fitted to the family's size (shared parts icons, 7 Dec).
  copies: (
    <>
      <path d="M8.11 6.17V4.71A1.46 1.46 0 0 1 9.57 3.25h8.75A1.46 1.46 0 0 1 19.78 4.71v11.66a1.46 1.46 0 0 1-1.46 1.46H15.89" />
      <rect x="4.22" y="6.17" width="11.66" height="14.58" rx="1.46" />
      <path d="M7.14 11.03h5.83M7.14 13.94h5.83M7.14 16.86h3.4" />
    </>
  ),
  // Two word cards, the front one with a highlighted word: practising your words (start page step 4, GT4). The word
  // takes its level's colour where the icon sits inside an element with data-level (start-screen.css).
  'word-cards': (
    <>
      <path d="M7.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h10.5A1.5 1.5 0 0 1 21 5v8a1.5 1.5 0 0 1-1.5 1.5H18" />
      <rect x="3" y="8.5" width="15" height="11" rx="1.5" />
      <rect class="icon-word" x="6.5" y="12.25" width="8" height="3.5" rx="0.75" fill="currentColor" fill-opacity=".14" stroke="none" />
    </>
  ),
  // The tabs' icons (shared parts SP2, SP7): one motif, the highlighted word, as a soft-filled box. Drawn in
  // shared-parts/icons/, fitted to one size and weight.
  // Reading: the open book with a highlighted word.
  'tab-reading': (
    <>
      <path d="M12 6.34c-1.65-1.44-4.12-2.06-8.75-2.06v13.38c4.63 0 7.1.62 8.75 2.06 1.65-1.44 4.12-2.06 8.75-2.06V4.28c-4.63 0-7.1.62-8.75 2.06zM12 6.34v13.38" />
      <rect x="14.06" y="9.43" width="4.73" height="3.91" rx="1.03" fill="currentColor" fill-opacity=".3" stroke="none" />
    </>
  ),
  // Edits: a page with the Fix tab's pencil.
  'tab-edits': (
    <>
      <path d="M16.67 10.97V7.88l-4.63-4.63H3.81v17.49h6.17" />
      <path d="M12.04 3.25V7.88H16.67" />
      <path d="M6.9 10.97h6.17M6.9 14.57h3.6" />
      <path d="M12.04 20.75l.62-2.68 5.04-5.04a1.44 1.44 0 0 1 2.06 2.06l-5.04 5.04z" />
    </>
  ),
  // In context: lines of text with the word highlighted in one.
  'tab-context': (
    <>
      <path d="M3.25 3.77h17.49M3.25 20.23h12.35M3.25 12h2.57" />
      <rect x="7.88" y="8.4" width="12.86" height="7.2" rx="2.06" fill="currentColor" fill-opacity=".14" />
      <path d="M10.46 12h7.72" />
    </>
  ),
  // Test: a card with a question mark, over a line.
  'tab-test': (
    <>
      <rect x="3.25" y="3.25" width="17.49" height="12.86" rx="2.26" fill="currentColor" fill-opacity=".14" />
      <path d="M9.94 7.47a2.06 2.06 0 1 1 2.78 1.96c-.51 .21-.82 .62-.82 1.13v.41" />
      <circle cx="12" cy="13.03" r="1.03" fill="currentColor" stroke="none" />
      <path d="M3.25 20.75h17.49" />
    </>
  ),
  // Forms: a table of forms, one cell highlighted.
  'tab-forms': (
    <>
      <rect x="3.25" y="3.25" width="17.49" height="17.49" rx="2.57" />
      <path d="M12 3.25v17.49M3.25 12h17.49" />
      <path d="M12 12h8.75v6.17a2.57 2.57 0 0 1-2.57 2.57h-6.17z" fill="currentColor" fill-opacity=".3" stroke="none" />
    </>
  ),
  // From the sentence translation: a word highlighted in a line of the translation, taken down out of it.
  'from-sentence': (
    <>
      <path d="M3.25 5.5h5.15" />
      <rect x="10.6" y="2.4" width="10.15" height="6.2" rx="1.9" fill="currentColor" fill-opacity=".14" />
      <path d="M15.68 11v4.75a2 2 0 0 1-2 2H5.25M8.25 14.75l-3 3 3 3" />
    </>
  ),
  // Lists: lines of a list and a plus, to put the word on one of the reader's lists (TP2).
  lists: <path d="M3.5 6h13M3.5 11h13M3.5 16h7.5M17.5 13.5v7M14 17h7" />,
  // Fix: a highlighted word and the pencil.
  'tab-fix': (
    <>
      <rect x="3.25" y="3.93" width="12.35" height="8.55" rx="1.9" fill="currentColor" fill-opacity=".14" />
      <path d="M6.1 8.2h6.65" />
      <path d="M10.38 20.07l.85-3.61 6.65-6.65a1.66 1.66 0 0 1 2.38 2.38l-6.65 6.65z" />
    </>
  ),
  // Keys: a key cap.
  'tab-keys': (
    <>
      <rect x="3.25" y="3.25" width="17.49" height="17.49" rx="3.6" />
      <path d="M3.25 16.63h17.49" />
      <path d="M8.4 11.49L12 7.88l3.6 3.6" />
    </>
  ),
  // Words: one highlighted word.
  'tab-word': (
    <>
      <rect x="3.25" y="3.25" width="17.5" height="17.5" rx="2.74" fill="currentColor" fill-opacity=".14" />
      <path d="M7.62 12h8.75" />
    </>
  ),
  // Phrases: a highlighted phrase over two lines.
  'tab-phrase': (
    <>
      <rect x="3.25" y="3.25" width="17.5" height="17.5" rx="2.74" fill="currentColor" fill-opacity=".14" />
      <path d="M7.08 9.27h9.85M7.08 14.73h6.02" />
    </>
  ),
  // The words of a phrase: word slips over a card.
  'tab-words': (
    <>
      <path d="M7.37 3.25h9.26M5.31 6.34h13.38" />
      <rect x="3.25" y="9.43" width="17.49" height="11.32" rx="1.54" />
      <path d="M6.86 13.54h7.2M6.86 17.14h4.12" />
    </>
  ),
  // Definitions: a highlighted headword over its indented definition lines.
  'tab-definitions': (
    <>
      <rect x="3.25" y="3.25" width="11.5" height="6.5" rx="1.9" fill="currentColor" fill-opacity=".14" />
      <path d="M6.5 6.5h5" />
      <path d="M6.5 13.5h14.25M6.5 17.25h14.25M6.5 21h8.5" />
    </>
  ),
  // Note: a page with its corner turned and a highlighted word.
  'tab-note': (
    <>
      <path d="M5.25 3.25h9.5l4 4v13.5H5.25z" />
      <path d="M14.75 3.25v4h4" />
      <rect x="8" y="10.75" width="8" height="4" rx="1.2" fill="currentColor" fill-opacity=".14" />
      <path d="M8 17.75h5.5" />
    </>
  ),
  // History: a clock with its hand turned back, the usual sign for "history" (a row of dots read as "more").
  'tab-history': (
    <>
      <path d="M3.25 12a8.75 8.75 0 1 0 8.75-8.75 9.5 9.5 0 0 0-6.55 2.66L3.25 8.1" />
      <path d="M3.25 3.6v4.5h4.5" />
      <path d="M12 7.5v4.5l3.2 1.9" />
    </>
  ),
  // Family: a highlighted word with the two words it comes from or leads to.
  'tab-family': (
    <>
      <rect x="8" y="3.25" width="8" height="5.5" rx="1.5" fill="currentColor" fill-opacity=".14" />
      <path d="M12 8.75v3M6 11.75h12M6 11.75v3.5M18 11.75v3.5" />
      <rect x="3.25" y="15.25" width="5.5" height="5.5" rx="1.5" />
      <rect x="15.25" y="15.25" width="5.5" height="5.5" rx="1.5" />
    </>
  ),
  // A big A and a small a: the Text sheet (size, scheme, spacing).
  text: (
    <>
      <path d="M2.5 19.11L7.62 4.89l5.12 14.22M4.43 13.99h6.37M21.5 12.28v6.83" />
      <circle cx="18.43" cy="15.98" r="3.07" />
    </>
  ),
  // A tray with a word slip going in: sorting the words passed without a mark (Sort). Ane's pick of the old Sort
  // (7 Dec), redrawn as a line icon and fitted to the family's size (shared parts SP7).
  sort: (
    <>
      <path d="M3.25 12.77h4.73l1.13 2.47h5.76l1.13-2.47h4.73v5.66a1.54 1.54 0 0 1-1.54 1.54H4.8a1.54 1.54 0 0 1-1.54-1.54z" />
      <path d="M7.27 11.95L6.13 5.98l9.57-1.96 1.44 7.1" />
      <path d="M8.81 8.04l4.73-.93" />
    </>
  ),
  // A play button's triangle, as a line drawing with soft corners: hear a sound or a word.
  play: <path d="M8.25 5.6v12.8a.75.75 0 0 0 1.13.65l10.1-6.4a.75.75 0 0 0 0-1.3L9.38 4.95a.75.75 0 0 0-1.13.65z" />,
  // Three slabs, the widest at the bottom: words marked all at once (R21 B), beside their count in Vocabulary's days.
  stack: (
    <g fill="currentColor" stroke="none">
      <rect x="3" y="15" width="18" height="5" rx="2" />
      <rect x="5" y="9.5" width="14" height="4" rx="2" opacity=".75" />
      <rect x="7" y="4.5" width="10" height="3.5" rx="1.75" opacity=".5" />
    </g>
  ),
  // A five-pointed star, as GitHub draws its Star button: star HiLight on GitHub (the website's Features page).
  star: <path d="M12 3.6l2.53 5.52 6.03.7-4.47 4.11 1.2 5.95L12 16.9l-5.29 2.98 1.2-5.95-4.47-4.11 6.03-.7z" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5" />
      <Dot x={12} y={16.6} r={1.1} />
    </>
  ),
} satisfies Record<string, JSX.Element>;

export type IconName = keyof typeof SHAPES;

/** A filled dot: a stroked dot of zero length is too small to see at 20 px. */
function Dot({ x, y, r = 1.25 }: { x: number; y: number; r?: number }) {
  return <circle cx={x} cy={y} r={r} fill="currentColor" stroke="none" />;
}

/** `<Icon name="contents" />`: 20 px by default; `size` takes a number of px or a length such as "1em". */
export function Icon({ name, size = 20, class: extraClass }: { name: IconName; size?: number | string; class?: string }) {
  return (
    <svg
      class={extraClass ? `icon ${extraClass}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {SHAPES[name]}
    </svg>
  );
}
