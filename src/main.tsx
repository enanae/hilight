// First of all: a start after "Delete everything" deletes before any stored value is read (delete-everything.ts).
import './delete-everything';
// The book face is served with the app, so no font request leaves it (Literata, OFL; see Help > Credits).
import '@fontsource-variable/literata/opsz.css';
import '@fontsource-variable/literata/opsz-italic.css';
import './styles/style.css';
import './styles/panel-tap-hint.css';
import './styles/known-share.css';
import './styles/reading-screen.css';
import './styles/start-screen.css';
import './styles/vocab-panel.css';
import './styles/practice.css';
import './styles/sort.css';
import './styles/settings-book.css';
import './styles/sizes.css';
import './styles/diary.css';
import './styles/copies.css';
import './styles/panel-frame.css';
// After it: on a laptop, the book and the places as paper cards side by side on the desk.
import './styles/laptop-layers.css';
// Last: the iPhone-native controls (segmented rows, filled buttons, the one greyed-out look).
import './styles/iphone-controls.css';
// After it: one hover look for every control, with a mouse.
import './styles/hover.css';
// The one motion rule: how places, sheets, pages and screens come and go.
import './styles/motion.css';
import { effect, untracked } from '@preact/signals';
import { render } from 'preact';
import { App } from './app/App';
import { loadVocabulary, reader, restoreLastBook, saveReadingPosition } from './app/actions';
import { expectLastBook } from './app/opening';
import { refreshShelf } from './app/shelf';
// Registers the reader's word corrections before any text is split.
import './app/corrections';
// A note follows a dictionary form given by hand.
import './app/note-corrections';
import { preloadLazyParts } from './app/lazy';
import { keepStoredData, tellIfDataNotKept } from './app/persist';
import { registerServiceWorker } from './app/service-worker';
import { reportFailure } from './app/async-errors';
import { startTheme } from './app/theme';
import { startMarkStrength } from './app/mark-strength';
import { startUseRecord } from './app/use-record';
import { countVisit } from './app/visit-count';
import { readRemoteSwitches } from './dictionary/remote-switches';
import { startLevelMarks } from './app/word-levels';
import { startEndHandles } from './app/end-handles';
import { startSoundFeedback } from './sound/feedback';
import { startTipEvents } from './app/tip-events';
import { startDiary } from './app/diary';
import { watchForBeginners } from './app/beginner-slip';
import { startPressFeedback } from './app/press-feedback';
import { foldTabLabelsOnScroll } from './app/fold-tab-labels';
import { watchReading } from './app/reading-tracker';
import { watchReadPast } from './app/read-past';
import { watchStoryEdges } from './app/story-range';
import { watchReadingTime } from './app/requests';
import { keepPressedButtonsInPlace } from './app/keep-under-finger';
import { saveWhenLeaving } from './app/save-when-leaving';

startTheme();
startPressFeedback();
foldTabLabelsOnScroll();
keepPressedButtonsInPlace();
startMarkStrength();
startLevelMarks();
startEndHandles();
startSoundFeedback();
watchForBeginners();
startTipEvents();
startUseRecord({ book: reader.book });
startDiary(reader);
watchStoryEdges();
watchReading();
// Words read past become Known, where the reader turned that on (R19 Q4).
watchReadPast();
// Reading time, for a request about words at risk that waits too long for a chapter end (story MA6).
watchReadingTime(() => reader.book.peek() !== null);
registerServiceWorker();
void countVisit();

// The one place that reports failed async work; handlers do not catch their own errors.
window.addEventListener('unhandledrejection', (event) => {
  console.error('[hilight] unhandled async error:', event.reason);
  reportFailure(event.reason);
});

// Keep the reading position, so that a reload reopens the book where it was left. Phones hide a page more
// reliably than they fire pagehide; and a second after scrolling stops, so that a killed tab loses little.
saveWhenLeaving(saveReadingPosition);
let scrollSave: ReturnType<typeof setTimeout> | undefined;
// Scroll events do not bubble; the reader's scroller is reached in the capture phase.
window.addEventListener(
  'scroll',
  () => {
    clearTimeout(scrollSave);
    scrollSave = setTimeout(saveReadingPosition, 1000);
  },
  { capture: true, passive: true },
);
effect(() => {
  void reader.sectionIndex.value;
  untracked(saveReadingPosition);
});

async function start(): Promise<void> {
  const root = document.querySelector('#app');
  if (!root) throw new Error('index.html has no #app element');
  void readRemoteSwitches();
  // With a book stored from the last visit, the reading screen comes first, not the start screen.
  expectLastBook();
  render(<App />, root);
  refreshShelf();
  await loadVocabulary();
  await restoreLastBook();
  void keepStoredData().then((kept) => tellIfDataNotKept(kept, (at) => void import('./app/backup').then((m) => m.downloadBackup(undefined, at))));
  // Room on the device (R22 mats-2): copies of words no longer needed go, and a nearly full device is said before saves fail.
  void import('./app/space').then((m) => {
    m.dropOldWordCopies();
    return m.warnIfNearlyFull();
  });
  preloadLazyParts();
}

void start();
