/**
 * HiLight on an iPhone or iPad's Home Screen. iOS gives a web app opened from
 * the Home Screen its own storage, apart from Safari's: words, books and
 * settings saved in Safari are not there, so the Home Screen app starts
 * empty. HiLight cannot share the two, so it says so before the reader adds
 * it (in a Safari tab, on the start screen and in Help) and, in an empty Home
 * Screen app, offers to bring the words in from a backup file made in Safari.
 * Android keeps one storage for the browser and its installed apps, so only
 * iOS needs this.
 */
import { readStored, writeStored } from '../storage';

/**
 * ios-browser: a Safari tab (or another browser's) on an iPhone or iPad.
 * ios-home-screen: opened from the Home Screen of an iPhone or iPad.
 * elsewhere: any other device, where browser and installed app share storage.
 */
export type HomeScreenPlace = 'ios-browser' | 'ios-home-screen' | 'elsewhere';

/** What the place is read from; the browser's own objects in use, stand-ins in tests. */
export interface PlaceClues {
  userAgent: string;
  maxTouchPoints: number;
  /** Safari's own flag: true when opened from the Home Screen. */
  standalone?: boolean;
  /** Whether the page fills the screen without browser bars, as an installed app does. */
  displayStandalone: boolean;
}

/** An iPad asks for the desktop site and calls itself a Mac, but a Mac has no touch screen. */
function isIos({ userAgent, maxTouchPoints }: PlaceClues): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function homeScreenPlace(clues: PlaceClues): HomeScreenPlace {
  if (!isIos(clues)) return 'elsewhere';
  return clues.standalone === true || clues.displayStandalone ? 'ios-home-screen' : 'ios-browser';
}

/** The clues of this page; elsewhere when they cannot be read. */
function browserClues(): PlaceClues {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone: nav.standalone,
    displayStandalone: typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches,
  };
}

/** Where this page runs. */
export function currentPlace(): HomeScreenPlace {
  try {
    return homeScreenPlace(browserClues());
  } catch {
    return 'elsewhere';
  }
}

/** Kept when the reader puts away the start screen's note in a Safari tab: it does not come back on this device. */
export const HOME_SCREEN_NOTE_KEY = 'hilight-home-screen-note';

export function homeScreenNoteHidden(): boolean {
  return readStored(HOME_SCREEN_NOTE_KEY) === 'hidden';
}

export function hideHomeScreenNote(): void {
  writeStored(HOME_SCREEN_NOTE_KEY, 'hidden');
}
