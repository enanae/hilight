// First of all: a start after "Delete everything" deletes before any stored value is read (delete-everything.ts).
import './delete-everything';
// Then, on the first start of a new version, a copy of the reader's data from before it (docs/keeping-words-safe.md).
import './update-copy-start';
// Before any key handler: the keys of an input method's typing are the input method's (composing-keys.ts).
import './app/composing-keys';
// The book face is served with the app, so no font request leaves it (Literata, OFL; see Help > Credits).
import '@fontsource-variable/literata/opsz.css';
import '@fontsource-variable/literata/opsz-italic.css';
// Its stand-in while it loads, with its line heights, so that nothing moves when it arrives.
import './styles/literata-fallback.css';
import './styles/app.css';
import { render } from 'preact';
import { App } from './app/App';
import { readingPartWhenItComes } from './app/reading-part-loader';
import { dropExpectedBook, expectLastBook, lastTitle } from './app/opening';
import { skipLastBook, startCrashGuard, unexpectedClose } from './app/crash-guard';
import { PartGuard } from './app/components/PartGuard';
import { vocabulary } from './vocab/vocabulary';
import { settleLevelNames } from './app/level-names';
import { loadPractice } from './practice/store';
import { language, vocabularyVersion } from './app/state';
import { backupLeftUnderWay, backupOnceKept } from './app/backup-under-way';
import { changeLanguage } from './app/later-actions';
import { refreshShelf } from './app/shelf';
// The arrow keys in every pick-one row.
import './app/pick-one-keys';
// Registers the reader's word corrections before any text is split.
import './app/corrections';
// A note follows a dictionary form given by hand.
import './app/note-corrections';
import { storeNoteLeft } from './app/store-note-left';
import { keepStoredData, tellIfDataNotKept } from './app/persist';
import { prepareAhead } from './app/prepare-ahead';
import { registerServiceWorker, reportStarted } from './app/service-worker';
import { keepShelfOffline } from './app/keep-offline';
import { reportFailure } from './app/async-errors';
import { startTheme } from './app/theme';
import { startMarkStrength } from './app/mark-strength';
import { countVisit } from './app/visit-count';
import { readRemoteSwitches } from './dictionary/remote-switches';
import { startLevelMarks } from './app/word-levels';
import { startPressFeedback } from './app/press-feedback';
import { titleTapGoesToTop } from './app/title-to-top';
import { keepPressedButtonsInPlace } from './app/keep-under-finger';
import { guardPressesOnNewControls } from './app/press-guard';
import { startBookFonts } from './app/start-book-fonts';
import { afterFrame } from './browser-turns';

startPressFeedback();
titleTapGoesToTop();
keepPressedButtonsInPlace();
guardPressesOnNewControls();
startMarkStrength();
startLevelMarks();
startBookFonts();
registerServiceWorker();
keepShelfOffline();
void countVisit();

// The one place that reports failed async work; handlers do not catch their own errors.
window.addEventListener('unhandledrejection', (event) => {
  console.error('[hilight] unhandled async error:', event.reason);
  reportFailure(event.reason);
});

/** Short of the time after which index.html says that HiLight could not start (safe-start). */
const LONGEST_BEFORE_FIRST_SCREEN_MS = 15_000;

/** A big backup on a slow phone goes on being added behind the first screen. */
async function finishBackupLeftUnderWay(): Promise<void> {
  const finished = import('./app/backup').then((m) => m.finishBackup(changeLanguage));
  await Promise.race([finished, new Promise((resolve) => setTimeout(resolve, LONGEST_BEFORE_FIRST_SCREEN_MS))]).catch(reportFailure);
}

async function start(): Promise<void> {
  const root = document.querySelector('#app');
  if (!root) throw new Error('index.html has no #app element');
  void readRemoteSwitches();
  // Closed while a backup was being added: the rest first, before the reader can change anything.
  const backupLeft = backupLeftUnderWay();
  if (backupLeft) await finishBackupLeftUnderWay();
  // With a book stored from the last visit, the reading screen comes first, not the start screen, and the reader's
  // code is fetched at once. Otherwise the start page is drawn first and the reader comes right after it (felt speed).
  // After iOS closed the page while it was read: a light visit, or the start page after two closes in a row. Asked
  // without waiting, so that the first screen is drawn at once; decided before the last book is opened.
  const guarded = startCrashGuard();
  const returning = expectLastBook();
  const reading = returning ? readingPartWhenItComes() : null;
  // The last guard: an error no part caught leaves a plain message with Reload, not a blank page.
  render(
    <PartGuard name="HiLight" plain>
      <App />
    </PartGuard>,
    root,
  );
  // index.html has set the colours for the first frame. Followed only once the app knows which screen it shows: before
  // that, a book's desk tone behind the status bar gave way to the page's colour for a moment (Ane, 29 Dec 2026).
  startTheme();
  // The first screen is drawn: index.html's safe start screen is not needed (docs/keeping-words-safe.md, threat 1).
  window.__hilightStarted?.();
  refreshShelf();
  const vocabularyLoaded = vocabulary.load(language.value).then(() => {
    vocabularyVersion.value++;
  });
  // A book is on its way: no screen shows the records before it does.
  if (returning) prepareAhead('practice records', loadPractice);
  else void loadPractice();
  // A fetch that fails is tried again until the reader arrives (reading-part-loader.ts); the start page works meanwhile.
  const part = await (reading ?? afterFrame().then(readingPartWhenItComes));
  part.startReading();
  await guarded;
  // The book is read while the saved words are, and marked once both are there (showBook in open-book.ts).
  if (skipLastBook()) dropExpectedBook();
  else await part.restoreLastBook();
  await vocabularyLoaded;
  void settleLevelNames();
  void storeNoteLeft();
  if (unexpectedClose.peek()) {
    const actions = { reopen: () => void part.restoreLastBook(), resume: () => void import('./app/analysers').then((m) => m.resumeAnalyser(language.value)) };
    void import('./app/crash-message').then((m) => m.tellUnexpectedClose(lastTitle(), actions));
  }
  reportStarted();
  // The browser was closed before it wrote down that a backup was being added: only the database knows.
  if (!backupLeft && (await backupOnceKept())) void finishBackupLeftUnderWay();
  void keepStoredData().then((kept) => tellIfDataNotKept(kept, (at) => void import('./app/backup').then((m) => m.downloadBackup(undefined, at))));
  // Definitions the reader picked stay picked where HiLight has changed their text.
  void import('./app/reworded-picks').then((m) => m.followRewordedPicks());
  // Room on the device (R22 mats-2): copies of words no longer needed go, and a nearly full device is said before saves fail.
  void import('./app/space').then((m) => {
    m.dropOldWordCopies();
    void m.dropUnusedFiles();
    m.tellWhenNotKept();
    return m.warnIfNearlyFull();
  });
}

void start();
