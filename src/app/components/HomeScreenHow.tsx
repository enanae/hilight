import { useEffect, useId, useRef } from 'preact/hooks';
import { homeScreenHowOpen } from '../light-surfaces';
import { Icon, type IconName } from './Icon';
import { focusBackToFootline, useSheet } from './use-sheet';

/** Placeholder text, for the writer. WHY was checked against WebKit's storage rules (3 Dec 2026): Safari deletes a
 * site's stored data after seven days of use without a visit; a Home Screen web app counts only the days it is used. */
const TITLE = 'HiLight on your Home Screen';
const WHY = "It opens like an app, full screen. Safari can clear a site's data when it hasn't been opened for a while; the Home Screen app keeps it.";
const STEPS: { icon: IconName; text: string }[] = [
  { icon: 'share', text: 'In Safari, tap Share' },
  { icon: 'add-square', text: 'Choose Add to Home Screen' },
  { icon: 'move', text: 'Open it there, and bring your words with the file HiLight makes now' },
];
export const MAKE_THE_FILE = 'Make the file for my words';

/** The backup code is fetched only when the button needs it; the file holds the books too, for the move. */
const makeTheFile = () => void import('../backup').then((m) => m.downloadBackup({ withBooks: true }));

/**
 * The sheet "HiLight on your Home Screen" (story O5), opened from the invitation's How: why, the three steps drawn,
 * and the button that makes the file the Home Screen app opens. It lies over the page above the footline, as the Text
 * sheet does (reading-screen.css); Escape or a click outside it closes it.
 */
export function HomeScreenHow() {
  const open = homeScreenHowOpen.value;
  const sheet = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => () => void (homeScreenHowOpen.value = false), []);
  useSheet(open, sheet, close);

  function close(): void {
    focusBackToFootline(sheet.current);
    homeScreenHowOpen.value = false;
  }

  return (
    <div ref={sheet} id="home-screen-how" class={open ? 'text-sheet home-screen-how open' : 'text-sheet home-screen-how'} role="group" aria-labelledby={titleId}>
      {open && (
        <>
          <h2 id={titleId} class="sheet-title">
            {TITLE}
          </h2>
          <p class="home-screen-why">{WHY}</p>
          <ol class="home-screen-howto">
            {STEPS.map(({ icon, text }) => (
              <li key={icon}>
                <span class="home-screen-step-icon" aria-hidden="true">
                  <Icon name={icon} size={22} />
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
          <button type="button" class="btn btn-primary home-screen-make" onClick={makeTheFile}>
            {MAKE_THE_FILE}
          </button>
        </>
      )}
    </div>
  );
}
