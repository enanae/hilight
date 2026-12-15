import { useEffect, useId, useRef } from 'preact/hooks';
import { homeScreenHowOpen } from '../light-surfaces';
import { Icon, type IconName } from './Icon';
import { focusBackToFootline, useSheet } from './use-sheet';
import { FrameHandle, FrameLastRow } from './frame/FrameParts';
import { useSwipeDownToClose } from '../swipe-close';
import { useBackCloses } from '../back-closes';

/** Placeholder text, for the writer. WHY was checked against WebKit's storage rules (3 Dec 2026): Safari deletes a
 * site's stored data after seven days of use without a visit; a Home Screen web app counts only the days it is used. */
const TITLE = 'HiLight on your Home Screen';
const WHY = "On the Home Screen, HiLight opens full screen, like an app. Safari can delete a website's saved data after seven days without a visit, but HiLight on the Home Screen keeps it.";
const STEPS: { icon: IconName; text: string }[] = [
  { icon: 'share', text: 'In Safari, tap Share' },
  { icon: 'add-square', text: 'Choose Add to Home Screen' },
  { icon: 'move', text: 'Open HiLight from your Home Screen, and restore your words from the backup file you make with the button below' },
];
export const MAKE_THE_FILE = 'Back up now';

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
  useSwipeDownToClose(sheet, close, open);
  useBackCloses(open, close);

  function close(): void {
    focusBackToFootline(sheet.current);
    homeScreenHowOpen.value = false;
  }

  return (
    <div ref={sheet} id="home-screen-how" class={open ? 'text-sheet frame-sheet home-screen-how open' : 'text-sheet frame-sheet home-screen-how'} role="group" aria-labelledby={titleId}>
      {open && (
        <>
          <FrameHandle />
          <div class="frame-head">
            <h2 id={titleId} class="frame-title sheet-title">
              {TITLE}
            </h2>
          </div>
          <div class="frame-body home-screen-how-body">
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
          </div>
          <FrameLastRow onClose={close} />
        </>
      )}
    </div>
  );
}
