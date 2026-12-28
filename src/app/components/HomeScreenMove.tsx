import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { hasSavedWords, shelfBooks } from '../../vocab/db';
import { changeLanguage, openShelfBook } from '../later-actions';
import { currentPlace, hideHomeScreenNote, homeScreenNoteHidden } from '../../home-screen';
import { whileWorking } from '../while-working';
import { Icon } from './Icon';

/**
 * Moving words and books between Safari and the Home Screen app on an iPhone
 * or iPad, which keep separate storage (see home-screen.ts). A file made in
 * Safari carries them across: the empty Home Screen app's welcome (story O6)
 * opens it.
 */

/** The backup code is fetched only when a button needs it. */
const saveWordsAndBooks = whileWorking(() => import('../backup').then((m) => m.downloadBackup({ withBooks: true })));
/** On the start screen no book is open, so the restored language can be switched to at once (see restoreBackupFile). */
const restoreFile = (file: File, onStartScreen: boolean) =>
  import('../backup').then((m) => m.restoreBackupFile(file, onStartScreen ? changeLanguage : undefined));

const WHY = 'On iPhone and iPad, HiLight on the Home Screen keeps its words and books separate from HiLight in Safari.';

/** The steps from Safari to the Home Screen app. */
function MoveSteps() {
  return (
    <ol class="home-screen-steps start-tile-text">
      <li>In Safari, open HiLight and tap Back up now (on HiLight’s Home page, or in Help).</li>
      <li>Choose Save to Files, or Download if you see that instead. Either way, the file is then in the Files app.</li>
      <li>Open HiLight from the Home Screen and tap Choose the backup file.</li>
    </ol>
  );
}

/**
 * A button that asks for a backup file and restores it; `restored` runs once
 * it is done. `onStartScreen`: no book is open (Help may be open over one).
 */
function ChooseFileButton({ class: className, onStartScreen, restored }: { class: string; onStartScreen: boolean; restored?(): void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" class={className} onClick={() => input.current?.click()}>
        Choose the backup file
      </button>
      <input
        ref={input}
        type="file"
        accept=".json"
        hidden
        onChange={async (e) => {
          const target = e.currentTarget;
          const file = target.files?.[0];
          if (!file) return;
          await restoreFile(file, onStartScreen);
          target.value = '';
          restored?.();
        }}
      />
    </>
  );
}

/** Story O6, mockup 3B; reworded after the walks of 21 Dec 2026 (a reader who never made a backup got no hint how). */
const WELCOME = 'Welcome to HiLight on your Home Screen';
const STILL_IN_SAFARI = 'Your words are still in Safari';
const STARTS_EMPTY = 'Nothing is saved here yet. To bring your words and books here:';
export const OPEN_THE_FILE = 'Choose the backup file';
const FRESH = 'Starting fresh?';
const LEFT_IN_SAFARI = 'Your words in Safari are not moved here. If you don’t open HiLight in Safari for seven days, they may be deleted.';
export const GO_TO_START = 'Start fresh';
export const COPY_ADDRESS = 'Copy';

/** The welcome is put away for this visit with "Go to the start page". */
export const welcomePutAway = signal(false);

export type WelcomeState = 'checking' | 'shown' | 'hidden';

/**
 * Whether the Home Screen app's welcome shows (story O6): opened from the Home Screen of an iPhone or iPad, with no
 * word saved and no book kept. 'checking' while that is read, so that the start page does not show first.
 */
export function useHomeScreenWelcome(): WelcomeState {
  const [empty, setEmpty] = useState<boolean | null>(null);
  const place = currentPlace();
  useEffect(() => {
    if (place !== 'ios-home-screen') return;
    let current = true;
    Promise.all([hasSavedWords(), shelfBooks()]).then(
      ([words, books]) => current && setEmpty(!words && books.length === 0),
      () => current && setEmpty(false),
    );
    return () => {
      current = false;
    };
  }, [place]);
  if (place !== 'ios-home-screen' || welcomePutAway.value || empty === false) return 'hidden';
  return empty === null ? 'checking' : 'shown';
}

/** Restore the file made in Safari, then open the book read last there, at its place. */
async function bringFromSafari(file: File): Promise<void> {
  await restoreFile(file, true);
  const [latest] = await shelfBooks().catch(() => []);
  if (latest) {
    welcomePutAway.value = true;
    await openShelfBook(latest);
  } else {
    // Words only: the start page, with them.
    welcomePutAway.value = await hasSavedWords().catch(() => false);
  }
}

/** This copy of HiLight's address, as a reader would type it in Safari: a link would open a browser sheet, not Safari. */
function siteAddress(): string {
  return `${location.host}${location.pathname.replace(/[^/]*$/u, '')}`;
}

/** The three steps from Safari, each with a small drawing (21 Dec 2026 interviews: pictures over sentences). */
function WelcomeSteps() {
  const [copied, setCopied] = useState(false);
  const address = siteAddress();
  const copy = () =>
    void navigator.clipboard?.writeText(`https://${address}`).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  return (
    <ol class="home-screen-welcome-steps">
      <li>
        <Icon name="browser" size={28} class="home-screen-welcome-step-icon" />
        <span>
          Open HiLight in Safari:
          <span class="home-screen-welcome-address">
            <span class="home-screen-welcome-address-text">{address}</span>
            <button type="button" class="btn btn-secondary btn-small" onClick={copy}>
              {copied ? 'Copied' : COPY_ADDRESS}
            </button>
          </span>
        </span>
      </li>
      <li>
        <Icon name="back-up" size={28} class="home-screen-welcome-step-icon" />
        <span>In Backups, tap Back up now, then Save to Files.</span>
      </li>
      <li>
        <Icon name="import" size={28} class="home-screen-welcome-step-icon" />
        <span>Come back here and choose the file.</span>
      </li>
    </ol>
  );
}

/**
 * The Home Screen app's first open (story O6): why it is empty, the file from Safari first, and the start page for a
 * reader starting fresh. In place of the start page.
 */
export function HomeScreenWelcome() {
  const input = useRef<HTMLInputElement>(null);
  return (
    <section class="home-screen-welcome" aria-labelledby="home-screen-welcome-title">
      <h2 id="home-screen-welcome-title" class="home-screen-welcome-title">
        {WELCOME}
      </h2>
      <div class="home-screen-welcome-card">
        <p>
          <b>{STILL_IN_SAFARI}</b>
        </p>
        <p>{STARTS_EMPTY}</p>
        <WelcomeSteps />
        <button type="button" class="btn btn-primary" onClick={() => input.current?.click()}>
          {OPEN_THE_FILE}
        </button>
        <input
          ref={input}
          type="file"
          accept=".json"
          hidden
          onChange={(event) => {
            const target = event.currentTarget;
            const file = target.files?.[0];
            target.value = '';
            if (file) void bringFromSafari(file);
          }}
        />
      </div>
      <div class="home-screen-welcome-card">
        <p>
          <b>{FRESH}</b>
        </p>
        <p>{LEFT_IN_SAFARI}</p>
        <button type="button" class="btn btn-secondary" onClick={() => (welcomePutAway.value = true)}>
          {GO_TO_START}
        </button>
      </div>
    </section>
  );
}

/**
 * On the start screen in a Safari tab on an iPhone or iPad, before the reader
 * adds HiLight to the Home Screen: the words are kept there without the seven
 * days (backup-risk.ts), the Home Screen app has none at first, and the button
 * makes the file to bring them along. Hidden for good once put away.
 */
export function HomeScreenNote() {
  const [hidden, setHidden] = useState(homeScreenNoteHidden);
  if (currentPlace() !== 'ios-browser' || hidden) return null;
  const hide = () => {
    hideHomeScreenNote();
    setHidden(true);
  };
  return (
    <section class="start-tile home-screen-move home-screen-note" aria-labelledby="home-screen-note-title">
      <h2 id="home-screen-note-title" class="start-tile-title">
        Adding HiLight to your Home Screen?
      </h2>
      <p class="start-tile-text">
        On the Home Screen, your words are kept even if you don’t open HiLight for a week. At first there are no words or books there, because the ones in Safari stay in Safari. To have
        them on the Home Screen too, make a backup here in Safari, then restore it in HiLight on the Home Screen.
      </p>
      <button type="button" class="btn-secondary start-wide" onClick={saveWordsAndBooks}>
        Back up now
      </button>
      <button type="button" class="icon-btn start-book-remove home-screen-note-hide" title="Hide this note" aria-label="Hide this note" onClick={hide}>
        <Icon name="close" size={18} />
      </button>
    </section>
  );
}

/** Help's part about the Home Screen, on an iPhone or iPad only. */
export function HomeScreenHelp() {
  const place = currentPlace();
  if (place === 'elsewhere') return null;
  return (
    <div class="help-touch help-home-screen">
      <h3>On the Home Screen</h3>
      <p>{`${WHY} When you add HiLight to the Home Screen, it starts empty there. To bring your words and books along:`}</p>
      <MoveSteps />
      <p class="help-note">
        {place === 'ios-browser' ? (
          <button type="button" class="btn btn-secondary" onClick={saveWordsAndBooks}>
            Back up now
          </button>
        ) : (
          <ChooseFileButton class="btn btn-secondary" onStartScreen={false} />
        )}
      </p>
    </div>
  );
}
