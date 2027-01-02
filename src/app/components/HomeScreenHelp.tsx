import { useRef } from 'preact/hooks';
import { currentPlace } from '../../home-screen';
import { restoreFile, saveWordsAndBooks } from './HomeScreenMove';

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

/** A button that asks for a backup file and restores it. A book may be open under Help, so the language stays. */
function ChooseFileButton() {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" class="btn btn-secondary" onClick={() => input.current?.click()}>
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
          await restoreFile(file, false);
          target.value = '';
        }}
      />
    </>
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
          <ChooseFileButton />
        )}
      </p>
    </div>
  );
}
