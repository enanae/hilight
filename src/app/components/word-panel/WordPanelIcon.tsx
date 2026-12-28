import type { JSX } from 'preact';
import { Icon, LineDrawing, type IconLook, type IconName } from '../Icon';

/** The icons that only the word panel uses, apart from Icon.tsx so that the start page does not load them. */
const SHAPES = {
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
  // A piece of a puzzle: what a word is put together from.
  'word-parts': <path d="M4 8h4.25a2.4 2.4 0 1 1 4.5 0H17v4.25a2.4 2.4 0 1 1 0 4.5v4H4z" />,
} satisfies Record<string, JSX.Element>;

type OwnName = keyof typeof SHAPES;
export type WordPanelIconName = IconName | OwnName;

const isOwn = (name: WordPanelIconName): name is OwnName => name in SHAPES;

/** Any icon of the word panel: one of its own, or one of the app's. */
export function WordPanelIcon({ name, ...look }: { name: WordPanelIconName } & IconLook) {
  return isOwn(name) ? <LineDrawing {...look}>{SHAPES[name]}</LineDrawing> : <Icon name={name} {...look} />;
}
