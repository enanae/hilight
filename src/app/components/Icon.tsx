import type { JSX } from 'preact';

/**
 * The app's icons, drawn for it on a 24-unit grid: lines in the text's colour,
 * 1.75 units wide with round ends, no fill (a few dots are filled circles).
 * A capital A in an icon has the shape of the one in `text`: tall and narrow.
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
  // Two ticks: every word of the rest of the chapter marked known.
  'mark-known': <path d="M2.75 12.75l4.25 4.25L16 6.75M11.25 16.25l.75.75 9.25-10.25" />,
  // A word boxed in a line of text and an arrow on to the next: words one at a time.
  review: (
    <>
      <rect x="2.5" y="5" width="11" height="9" rx="2" />
      <path d="M5.5 9.5h5M16.5 9.5h5M8 18.5h10.5M16.25 16.25l2.25 2.25-2.25 2.25" />
    </>
  ),
  // A ring-bound notebook with a letter: the reader's words.
  vocabulary: (
    <>
      <rect x="6" y="3.25" width="14" height="17.5" rx="2" />
      <path d="M3.75 7.25H8M3.75 12H8M3.75 16.75H8M10.95 15.25l2.52-7 2.52 7M11.86 12.73h3.23" />
    </>
  ),
  more: (
    <>
      <Dot x={5} y={12} r={1.6} />
      <Dot x={12} y={12} r={1.6} />
      <Dot x={19} y={12} r={1.6} />
    </>
  ),
  // A cogwheel.
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M10.3 3.25h3.4l.5 2.5 1.9 1.1 2.4-.85 1.7 2.95-1.9 1.7v2.2l1.9 1.7-1.7 2.95-2.4-.85-1.9 1.1-.5 2.5h-3.4l-.5-2.5-1.9-1.1-2.4.85-1.7-2.95 1.9-1.7v-2.2l-1.9-1.7 1.7-2.95 2.4.85 1.9-1.1z" />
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
  // An arrow turning back round an arrow down: a saved copy brought back.
  import: <path d="M4 4.25v5.5h5.5M4.4 9.5a8.4 8.4 0 1 1-.7 4.5M12 8.5v7M9.25 12.9L12 15.65l2.75-2.75" />,
  // A web browser such as Safari, drawn as a compass, not Safari's own icon (the Home Screen welcome's first step).
  browser: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </>
  ),
  // Safari's Share: a box with an arrow up out of it (the Home Screen steps, story O5).
  'share-in-safari': <path d="M8.5 9.5H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7.5a2 2 0 0 0-2-2h-1.5M12 14V3.5M8.5 7L12 3.5 15.5 7" />,
  // Three joined circles: send to another app.
  share: (
    <>
      <circle cx="6" cy="12" r="2.75" />
      <circle cx="17.75" cy="5.75" r="2.5" />
      <circle cx="17.75" cy="18.25" r="2.5" />
      <path d="M8.45 10.7l7.05-3.75M8.45 13.3l7.05 3.75" />
    </>
  ),
  // Add to Home Screen: a plus in a rounded square.
  'add-square': (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8.5v7M8.5 12h7" />
    </>
  ),
  // A closed book with a plus: open a book of your own.
  'add-book': <path d="M4.75 18.25V5.5A2.25 2.25 0 0 1 7 3.25h12.25v17.5H7.1a2.35 2.35 0 0 1 0-4.7h12.15M12.25 6v6.5M9 9.25h6.5" />,
  // A clipboard with a letter: a text the reader copied.
  paste: (
    <>
      <path d="M8.5 5h-2a2 2 0 0 0-2 2v11.75a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="8.5" y="3" width="7" height="4" rx="1.25" />
      <path d="M9.41 17.2l2.59-7.2 2.59 7.2M10.34 14.61h3.32" />
    </>
  ),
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
  // An arrow out of a box: the button opens a web page outside the app, in a new tab.
  out: <path d="M10.5 5H6.25a2 2 0 0 0-2 2v10.75a2 2 0 0 0 2 2H17a2 2 0 0 0 2-2V13.5M14 3.75h6.25V10M20.25 3.75L11.5 12.5" />,
  // A laptop and a phone: moving to another device.
  'to-device': (
    <>
      <path d="M5.25 14.25V6.5a1.75 1.75 0 0 1 1.75-1.75h10.5a1.75 1.75 0 0 1 1.75 1.75V7.5M2.75 17.5h8.5" />
      <rect x="14" y="10.25" width="6.75" height="10" rx="1.5" />
      <path d="M16.9 17.6h1" />
    </>
  ),
  // A drive: what is kept on the device, and the Data tab in Settings.
  storage: (
    <>
      <rect x="3.25" y="12.25" width="17.5" height="7.5" rx="2" />
      <path d="M3.75 13L6.5 5.75a1.75 1.75 0 0 1 1.65-1.15h7.7a1.75 1.75 0 0 1 1.65 1.15L20.25 13M7 16h5" />
      <Dot x={16.75} y={16} r={1.15} />
    </>
  ),
  // A shield with a keyhole: privacy.
  privacy: (
    <>
      <path d="M12 3.25l7.25 2.6v5.4c0 4.6-2.9 7.9-7.25 9.5-4.35-1.6-7.25-4.9-7.25-9.5v-5.4z" />
      <Dot x={12} y={10.75} r={1.7} />
      <path d="M12 11.5v3.5" />
    </>
  ),
  undo: <path d="M9 13.5L4.5 9 9 4.5M4.5 9H15a5 5 0 0 1 0 10h-4" />,
  search: <path d="M15.2 15.2L20 20M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z" />,
  // A letter over the dotted underline that an ignored word gets in the book.
  ignore: (
    <>
      <path d="M7.53 15.75l4.5-12.5 4.5 12.5M9.14 11.25h5.76" />
      <Dot x={4.5} y={20} r={1.25} />
      <Dot x={9.5} y={20} r={1.25} />
      <Dot x={14.5} y={20} r={1.25} />
      <Dot x={19.5} y={20} r={1.25} />
    </>
  ),
  // Scissors: where a word is split.
  'fix-split': (
    <>
      <circle cx="6.25" cy="6.25" r="2.75" />
      <circle cx="6.25" cy="17.75" r="2.75" />
      <path d="M8.5 7.9L20.25 17.5M8.5 16.1L20.25 6.5" />
    </>
  ),
  // A sheet with its corner folded: the reader's own note.
  note: <path d="M20.25 13.5V5.75a2 2 0 0 0-2-2H5.75a2 2 0 0 0-2 2v12.5a2 2 0 0 0 2 2h7.75l6.75-6.75h-4.75a2 2 0 0 0-2 2v4.75M7.75 8.25h8.5M7.75 12h4" />,
  trash: <path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5" />,
  refresh: <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3l2.2 1.8M19.5 4v4.5H15" />,
  // Four squares, the last one a pencil: choosing what the word panel shows.
  'change-panel': (
    <>
      <rect x="3.25" y="3.25" width="7" height="7" rx="1.75" />
      <rect x="3.25" y="13.75" width="7" height="7" rx="1.75" />
      <rect x="13.75" y="13.75" width="7" height="7" rx="1.75" />
      <path d="M13.7 10.3l.64-2.67 5.61-5.61a1.43 1.43 0 0 1 2.02 2.02l-5.61 5.61z" />
    </>
  ),
  // An open eye: shows a definition that stays hidden until the reader has guessed.
  'show-definition': (
    <>
      <path d="M2.75 12C5 7.25 8.25 5.59 12 5.59S19 7.25 21.25 12C19 16.75 15.75 18.41 12 18.41S5 16.75 2.75 12z" />
      <circle cx="12" cy="12" r="2.75" />
    </>
  ),
  // An anchor: the basic form of a word.
  'basic-form': (
    <>
      <circle cx="12" cy="5.5" r="2.25" />
      <path d="M12 7.75v13M8.5 11h7M4 12.75a8 8 0 0 0 16 0" />
    </>
  ),
  // The signs for feminine and masculine: the article of a noun.
  article: (
    <>
      <circle cx="5.9" cy="9.5" r="3.15" />
      <circle cx="15.25" cy="13.5" r="3.15" />
      <path d="M5.9 12.65v6.85M3.25 16.5h5.3M17.5 11.25l3.75-3.75M17.25 7.25h4.25v4.25" />
    </>
  ),
  // A graduate's square cap: the grammar pattern in a phrase.
  'grammar-pattern': <path d="M12 4.5L2.5 9.25 12 14l9.5-4.75zM6.5 11.5v5c1.5 1.5 3.25 2.25 5.5 2.25s4-.75 5.5-2.25v-5M21.5 9.25v6" />,
  // Two letters, each over 文, the sign for translating: a phrase in translation, word by word.
  'word-by-word': (
    <>
      <path d="M2.42 10.75l3.06-8.5 3.06 8.5M3.53 7.69h3.92M15.43 10.75l3.06-8.5 3.06 8.5M16.53 7.69h3.92" />
      <path d="M1.5 15.44h7.75M5.38 13.5v1.94M7.7 15.44c-.78 2.71-3.1 4.65-6.2 5.81M3.05 15.44c.78 2.71 3.1 4.65 6.2 5.81" />
      <path d="M14.5 15.44h7.75M18.38 13.5v1.94M20.7 15.44c-.78 2.71-3.1 4.65-6.2 5.81M16.05 15.44c.78 2.71 3.1 4.65 6.2 5.81" />
    </>
  ),
  // Two arrows chasing each other, as a music player's repeat: how many times a phrase comes again in the book.
  repeat: <path d="M17 3l3 3-3 3M4 12v-1a5 5 0 0 1 5-5h11M7 21l-3-3 3-3M20 12v1a5 5 0 0 1-5 5H4" />,
  // Two cards, the front one with a question mark: practice, and the Test tab.
  practice: (
    <>
      <path d="M7.5 5.5L16.6 3.3a1.6 1.6 0 0 1 1.95 1.2l2.1 9.2a1.6 1.6 0 0 1-1.2 1.9l-1.5.35M7.35 12.4a1.85 1.85 0 1 1 2.6 1.7c-.5.25-.8.6-.8 1.15" />
      <rect x="3.25" y="7.75" width="11.75" height="13" rx="1.75" />
      <Dot x={9.15} y={17.8} r={1} />
    </>
  ),
  // The same with the front card filled green and ticked, once nothing is left to practise today.
  'practice-done': (
    <g class="icon-practice-done">
      <path d="M7.5 5.5L16.6 3.3a1.6 1.6 0 0 1 1.95 1.2l2.1 9.2a1.6 1.6 0 0 1-1.2 1.9l-1.5.35" />
      <rect x="3.25" y="7.75" width="11.75" height="13" rx="1.75" />
      <path d="M6.4 14.4l1.9 1.9 3.7-4" />
    </g>
  ),
  // A calendar page: the reading diary, sittings by day.
  diary: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4M7.5 14h3M13.5 14h3M7.5 17.25h3" />
    </>
  ),
  // A file with an arrow down: backups.
  copies: <path d="M13.5 3.25H6.75A1.75 1.75 0 0 0 5 5v14a1.75 1.75 0 0 0 1.75 1.75h10.5A1.75 1.75 0 0 0 19 19V8.75zM13.5 3.25v5.5H19M12 11v6M9.4 14.5l2.6 2.6 2.6-2.6" />,
  // Two word cards, the front one with a highlighted word: practising your words (start page step 4, GT4). The word
  // takes its level's colour where the icon sits inside an element with data-level (start-screen.css).
  'word-cards': (
    <>
      <path d="M7.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h10.5A1.5 1.5 0 0 1 21 5v8a1.5 1.5 0 0 1-1.5 1.5H18" />
      <rect x="3" y="8.5" width="15" height="11" rx="1.5" />
      <rect class="icon-word" x="6.5" y="12.25" width="8" height="3.5" rx="0.75" fill="currentColor" fill-opacity=".14" stroke="none" />
    </>
  ),
  // An open book with lines of text: settings and help for reading.
  'tab-reading': <path d="M12 6.6C10.3 5.2 7.9 4.6 3.25 4.6v13.2c4.65 0 7.05.6 8.75 2 1.7-1.4 4.1-2 8.75-2V4.6c-4.65 0-7.05.6-8.75 2zM12 6.6v13.2M14.9 9.7h3M14.9 13h3M6.1 9.7h3M6.1 13h3" />,
  // Edits: a page with the Fix tab's pencil.
  'tab-edits': (
    <>
      <path d="M16.67 10.97V7.88l-4.63-4.63H3.81v17.49h6.17" />
      <path d="M12.04 3.25V7.88H16.67" />
      <path d="M6.9 10.97h6.17M6.9 14.57h3.6" />
      <path d="M12.04 20.75l.62-2.68 5.04-5.04a1.44 1.44 0 0 1 2.06 2.06l-5.04 5.04z" />
    </>
  ),
  // Quotation marks: the sentences a word stands in.
  'tab-context': <path d="M10 7H5.75A1.75 1.75 0 0 0 4 8.75v3A1.75 1.75 0 0 0 5.75 13.5H10zM10 13.5c0 2.3-1.5 3.9-4 4.25M20 7h-4.25A1.75 1.75 0 0 0 14 8.75v3a1.75 1.75 0 0 0 1.75 1.75H20zM20 13.5c0 2.3-1.5 3.9-4 4.25" />,
  // A table: the forms of a word.
  'tab-forms': (
    <>
      <rect x="3.25" y="3.25" width="17.5" height="17.5" rx="2.25" />
      <path d="M3.25 8.75h17.5M3.25 14.75h17.5M9.25 8.75v12" />
    </>
  ),
  // A speech bubble with 文, the sign for translating known from other apps: the whole sentence in translation, and a
  // definition read off it.
  'translate-sentence': <path d="M5.5 3.5h13a2.25 2.25 0 0 1 2.25 2.25v9a2.25 2.25 0 0 1-2.25 2.25H11.5L7 20.75V17H5.5a2.25 2.25 0 0 1-2.25-2.25v-9A2.25 2.25 0 0 1 5.5 3.5zM7.6 7.8h8.8M12 5.6v2.2M14.82 7.8c-.7 3.08-3.52 5.72-6.69 6.6M9.36 7.8c0.88 3.08 3.08 5.28 6.16 6.6" />,
  // Lists: lines of a list and a plus, to put the word on one of the reader's lists (TP2).
  lists: <path d="M3.5 6h13M3.5 11h13M3.5 16h7.5M17.5 13.5v7M14 17h7" />,
  // A pencil: changing something, as a definition or the name of a list.
  'tab-fix': <path d="M4 20l1-4.4L15.9 4.7a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.4 19zM13.6 7l3.4 3.4" />,
  // A keyboard.
  'tab-keys': (
    <>
      <rect x="2.75" y="5.5" width="18.5" height="13" rx="2.25" />
      <path d="M8 15h8" />
      <Dot x={6.5} y={9.25} r={1.05} />
      <Dot x={10.2} y={9.25} r={1.05} />
      <Dot x={13.8} y={9.25} r={1.05} />
      <Dot x={17.5} y={9.25} r={1.05} />
      <Dot x={8.3} y={12} r={1.05} />
      <Dot x={12} y={12} r={1.05} />
      <Dot x={15.7} y={12} r={1.05} />
    </>
  ),
  // One letter: single words.
  'tab-word': <path d="M7.4 19l5.04-14 5.04 14M9.21 13.96h6.45" />,
  // Lines of text in brackets: phrases.
  'tab-phrase': <path d="M7.75 6.25h9.5M7.75 12h9.5M7.75 17.75h5M5.25 3.25h-2v17.5h2M18.75 3.25h2v17.5h-2" />,
  // Numbered lines: the definitions of a word.
  'tab-definitions': <path d="M4 4.9l1.75-1.15V9.5M3.9 15.6c.2-1.9 3.3-1.8 3.3.1 0 1.5-3.3 2.6-3.3 4.55h3.5M11.25 6.6h9.5M11.25 17.4h9.5" />,
  // A letter with roots: where a word comes from.
  'tab-origin': <path d="M7.95 13.75l3.96-11 3.96 11M9.38 9.79h5.07M3.25 16.25h17.5M12 16.25v4.5M8 16.25c0 2-1 3.25-2.75 4M16 16.25c0 2 1 3.25 2.75 4" />,
  // An open book and a clock: where the reader has been reading.
  'reading-log': (
    <>
      <path d="M12 6.6C10.3 5.2 7.9 4.6 3.25 4.6v13.2c3.9 0 6.2.4 7.8 1.35M12 6.6c1.7-1.4 4.1-2 8.75-2v5.15M12 6.6v5" />
      <circle cx="17" cy="16.25" r="4.5" />
      <path d="M17 14v2.5l1.6 1" />
    </>
  ),
  // One circle joined to two others: related words.
  'tab-family': (
    <>
      <circle cx="12" cy="6" r="2.75" />
      <circle cx="6" cy="18" r="2.75" />
      <circle cx="18" cy="18" r="2.75" />
      <path d="M12 8.75V12M6 15.25V12h12v3.25" />
    </>
  ),
  // The sign for "about equal": words with a similar meaning.
  'tab-similar': <path d="M3.75 9.5c2.75-3.25 5.5-3.25 8.25-1.25s5.5 2 8.25-1.25M3.75 16.5c2.75-3.25 5.5-3.25 8.25-1.25s5.5 2 8.25-1.25" />,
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
  // A loudspeaker: hear a word, a sentence or a sound.
  listen: <path d="M3.75 9.5v5h3.5l5 4.25V5.25l-5 4.25zM15.75 9a4.25 4.25 0 0 1 0 6M18.25 6.5a7.8 7.8 0 0 1 0 11" />,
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
  // A triangle with an exclamation mark: something is wrong.
  alert: (
    <>
      <path d="M10.5 4.5a1.75 1.75 0 0 1 3 0l7 12.9a1.75 1.75 0 0 1-1.5 2.6H5a1.75 1.75 0 0 1-1.5-2.6zM12 9.25v4.5" />
      <Dot x={12} y={16.75} r={1.1} />
    </>
  ),
  // A highlighter over a line: marking words, and their levels and colours (the website).
  highlighter: <path d="M3.25 20.25h17.5M9 16.25l-1.75-1.75 8.5-10a1.9 1.9 0 0 1 2.9 2.5L10.25 15.5zM7.25 14.5l-2 2.75h3L9 16.25M13.1 7.7l2.8 2.35" />,
  // A cloud and an arrow down: downloaded, for reading without a connection (the website).
  offline: <path d="M7.25 17.25a4.25 4.25 0 0 1-.6-8.45 5.75 5.75 0 0 1 11.1 1.2 3.7 3.7 0 0 1 .25 7.25M12 11.5v8.75M9 17.5l3 3 3-3" />,
  // A person: an account (the website).
  account: (
    <>
      <circle cx="12" cy="8" r="4.25" />
      <path d="M4.25 20.25c.9-3.75 3.9-5.5 7.75-5.5s6.85 1.75 7.75 5.5" />
    </>
  ),
  // A moon: dark colours (the website).
  dark: <path d="M20.25 14.25A8.75 8.75 0 1 1 9.75 3.75a7 7 0 0 0 10.5 10.5z" />,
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
