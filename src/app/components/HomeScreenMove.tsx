import { useEffect, useRef, useState } from 'preact/hooks';
import { getAllWords } from '../../vocab/db';
import { changeLanguage } from '../actions';
import { currentPlace, hideHomeScreenNote, homeScreenNoteHidden } from '../home-screen';
import { Icon } from './Icon';

/**
 * Moving words and books between Safari and the Home Screen app on an iPhone
 * or iPad, which keep separate storage (see home-screen.ts). A file made in
 * Safari carries them across. All text here is placeholder text, for the
 * writer's pass.
 */

/** The backup code is fetched only when a button needs it. */
const saveWordsAndBooks = () => void import('../backup').then((m) => m.downloadBackup({ withBooks: true }));
/** On the start screen no book is open, so the restored language can be switched to at once (see restoreBackupFile). */
const restoreFile = (file: File, onStartScreen: boolean) =>
  import('../backup').then((m) => m.restoreBackupFile(file, onStartScreen ? changeLanguage : undefined));

const WHY = 'On iPhone and iPad, HiLight on the Home Screen keeps its own words and books, apart from Safari’s.';

/** The steps from Safari to the Home Screen app. */
function MoveSteps() {
  return (
    <ol class="home-screen-steps start-tile-text">
      <li>In Safari, open HiLight and tap Save words and books (on the start screen, or in Help).</li>
      <li>Choose Download. The file goes to Downloads in the Files app.</li>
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

/** True once it is known that no word is saved in any language; false while that is read, or when it cannot be. */
function useNoSavedWords(): [boolean, () => void] {
  const [empty, setEmpty] = useState(false);
  const [checks, setChecks] = useState(0);
  useEffect(() => {
    let current = true;
    getAllWords().then(
      (rows) => current && setEmpty(rows.length === 0),
      () => current && setEmpty(false),
    );
    return () => {
      current = false;
    };
  }, [checks]);
  return [empty, () => setChecks((n) => n + 1)];
}

/**
 * On the start screen of an empty Home Screen app on an iPhone or iPad: why
 * it is empty, and how to bring the words from Safari. It goes once a word is saved.
 */
export function BringFromSafari() {
  const [empty, checkAgain] = useNoSavedWords();
  if (currentPlace() !== 'ios-home-screen' || !empty) return null;
  return (
    <section class="start-tile home-screen-move" aria-labelledby="home-screen-move-title">
      <h2 id="home-screen-move-title" class="start-tile-title">
        Bring your words from Safari
      </h2>
      <p class="start-tile-text">{`${WHY} That is why it starts empty here. To bring them along:`}</p>
      <MoveSteps />
      <ChooseFileButton class="btn-secondary start-wide" onStartScreen restored={checkAgain} />
    </section>
  );
}

/**
 * On the start screen in a Safari tab on an iPhone or iPad, before the reader
 * adds HiLight to the Home Screen: the Home Screen app starts empty, and the
 * button that makes the file to bring the words along. Hidden for good once put away.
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
        {`${WHY} The Home Screen app starts empty. Save your words and books to a file first, then open the file there.`}
      </p>
      <button type="button" class="btn-secondary start-wide" onClick={saveWordsAndBooks}>
        Save words and books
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
            Save words and books
          </button>
        ) : (
          <ChooseFileButton class="btn btn-secondary" onStartScreen={false} />
        )}
      </p>
    </div>
  );
}
