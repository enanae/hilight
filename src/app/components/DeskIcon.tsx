/**
 * The desk's drawn objects (story R3, round 2 icons, "desk objects" chosen 3 Dec): a line drawing in the text's
 * colour with a soft fill (.f the learning tint, .f2 the selected grey, .f3 a wash of the accent), so the seven
 * places are told apart at a glance in every scheme (style.css, .desk-icon).
 */
import type { JSX } from 'preact';

export type DeskIconName = 'vocabulary' | 'warm-up' | 'diary' | 'contents' | 'text' | 'settings' | 'help' | 'sort' | 'copies';

const PATHS: Record<DeskIconName, JSX.Element> = {
  vocabulary: (
    <>
      <rect class="f" x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8.5 3v18M11 8h5M11 12h5M11 16h3" />
    </>
  ),
  'warm-up': (
    <>
      <path class="f" d="M5 10h11v4.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5z" />
      <path d="M16 11.5h1.2a2.3 2.3 0 0 1 0 4.6H16M9 3.5c-.9 1.2.9 2.3 0 3.5M12.5 3.5c-.9 1.2.9 2.3 0 3.5" />
    </>
  ),
  // A notebook with a ribbon and a dated line: the reading diary.
  diary: (
    <>
      <rect class="f2" x="5" y="3" width="14" height="18" rx="1.5" />
      <path d="M8 7.5h8M8 11h6M8 14.5h4M15.5 3v6l1.5-1.2L18.5 9V3" />
    </>
  ),
  contents: (
    <>
      <path d="M9 7h11M9 12h11M9 17h7" />
      <circle class="f" cx="5" cy="7" r="1.3" />
      <circle class="f" cx="5" cy="12" r="1.3" />
      <circle class="f" cx="5" cy="17" r="1.3" />
    </>
  ),
  text: (
    <>
      <path d="M3.5 18.5L8 6l4.5 12.5M5.2 14h5.6" />
      <circle class="f" cx="17.5" cy="15.5" r="2.7" />
      <path d="M20.2 12.5v6" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h16M4 12h16M4 17h16" />
      <circle class="f" cx="9" cy="7" r="2" />
      <circle class="f" cx="15" cy="12" r="2" />
      <circle class="f" cx="7" cy="17" r="2" />
    </>
  ),
  help: (
    <>
      <circle class="f" cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.8v.1" />
    </>
  ),
  // A tray with a slip of paper in it: the sorting pile (story SP2).
  sort: (
    <>
      <rect class="f2" x="4" y="13" width="16" height="7" rx="1.5" />
      <path class="f" d="M6.5 6.5l9-2 1.6 7.3-9 2z" />
      <path d="M4 13h4.5l1 2h5l1-2H20" />
    </>
  ),
  // Two sheets, one over the other, the top one with its lines: copies of your words (story KW5, step 1 walk).
  copies: (
    <>
      <rect class="f2" x="8" y="3" width="12" height="15" rx="1.5" />
      <rect class="f" x="4" y="6" width="12" height="15" rx="1.5" />
      <path d="M7 11h6M7 14h6M7 17h4" />
    </>
  ),
};

export function DeskIcon({ name }: { name: DeskIconName }) {
  return (
    <svg class="desk-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}
