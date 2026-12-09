import { useEffect, useRef } from 'preact/hooks';
import { keepFillingIn } from '../phrases/fill-in';
import { openBookFiles, reader } from './actions';
import { opening } from './opening';
import { openFailure } from './open-failure';
import { HomeScreenWelcome, useHomeScreenWelcome } from './components/HomeScreenMove';
import { Header } from './components/Header';
import { ReaderArea } from './components/ReaderArea';
import { Toasts } from './components/Toasts';
import { ChangedList } from './components/ChangedList';
import { frameIsDialog } from './components/practice/PracticeFrame';
import { LevelRing } from './components/LevelRing';
import { StartScreen } from './components/StartScreen';
import { lazyComponent } from './lazy';
import { handleKeydown } from './shortcuts';
import { startPageScrollReset } from './page-scroll';
import { language, modal, panel, readingScreen } from './state';
import { BeforeYouStartPage } from './sort-first';

// What a reader needs to open a book and read stays in the main chunk. The rest
// is fetched when first used (and fetched ahead, when idle, by preloadLazyParts).
// Settings, Help and Practice show their frame at once while their code is still on its way (lazy.tsx).
const closeFrame = () => (modal.value = null);
// The word panel needs a book and a tap: its code comes after the start page is drawn (felt speed, 9 Dec).
const DefinitionPopup = lazyComponent(() => import('./components/DefinitionPopup').then((m) => m.DefinitionPopup));
const SettingsBook = lazyComponent(() => import('./components/settings/SettingsBook').then((m) => m.SettingsBook), { frame: { title: 'Settings', onClose: closeFrame } });
const HelpModal = lazyComponent(() => import('./components/HelpModal').then((m) => m.HelpModal), { frame: { title: 'Help', onClose: closeFrame } });
const DiaryBook = lazyComponent(() => import('./components/diary/DiaryBook').then((m) => m.DiaryBook), { frame: { title: 'History', onClose: closeFrame } });
const CopiesPlace = lazyComponent(() => import('./components/CopiesPlace').then((m) => m.CopiesPlace), { frame: { title: 'Backups', onClose: closeFrame } });
const AnalyserQuestion = lazyComponent(() => import('./components/AnalyserQuestion').then((m) => m.AnalyserQuestion));
const TocPanel = lazyComponent(() => import('./components/TocPanel').then((m) => m.TocPanel));
const VocabPanel = lazyComponent(() => import('./components/VocabPanel').then((m) => m.VocabPanel));
const SortView = lazyComponent(() => import('./components/sort/SortView').then((m) => m.SortView), { frame: { title: 'Sort words', onClose: closeFrame } });
const PracticeView = lazyComponent(() => import('./components/PracticeView').then((m) => m.PracticeView), { frame: { title: 'Practice', onClose: closeFrame } });

// A part whose code could not be fetched shows nothing: what asked for it is reset, unless something else was opened meanwhile.
function closePanel(which: 'toc' | 'vocab'): void {
  if (panel.value === which) panel.value = null;
}
function closeModal(which: NonNullable<typeof modal.value>): void {
  if (modal.value === which) modal.value = null;
}

/** The whole interface: the start screen or the reader, plus panels, dialogs, popup and toasts. */
export function App() {
  const fileInput = useRef<HTMLInputElement>(null);
  // A book being opened shows the reading screen at once, with its title and the step (see opening).
  // So does a file that did not open, whose reason takes the page's place (story O4).
  const hasBook = reader.book.value !== null || opening.value !== null || openFailure.value !== null;
  const welcome = useHomeScreenWelcome();
  useEffect(() => {
    readingScreen.value = hasBook;
  }, [hasBook]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeydown);
    return () => document.removeEventListener('keydown', handleKeydown);
  }, []);

  // The page back at its top once a phone's keyboard has gone (iOS can leave it scrolled).
  useEffect(startPageScrollReset, []);

  // Saved phrases with no definition fill themselves in while a book is open (story PD5).
  const fillingIn = reader.book.value ? language.value : null;
  useEffect(() => (fillingIn ? keepFillingIn(() => fillingIn) : undefined), [fillingIn]);

  // A file dropped anywhere in the window opens as if chosen. Dragged text and links are not files: left alone.
  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') === true;
    const over = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      openBookFiles([...(event.dataTransfer?.files ?? [])]);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);

  /** One file chooser for the start screen and the shelf's "Open an epub". */
  const chooseBook = () => fileInput.current?.click();

  function onFileChosen(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    openBookFiles(files);
  }

  return (
    <div class="app">
      <Header />
      <main class="main-area">
        {/* An empty Home Screen app on an iPhone opens on its welcome, in the start page's place (story O6). */}
        {!hasBook && welcome === 'shown' && <HomeScreenWelcome />}
        <StartScreen hidden={hasBook || welcome !== 'hidden'} onBrowse={chooseBook} />
        <ReaderArea open={hasBook} onOpenBook={chooseBook} />
        <TocPanel when={panel.value === 'toc'} onFail={() => closePanel('toc')} />
        <VocabPanel when={panel.value === 'vocab'} onFail={() => closePanel('vocab')} />
        {/* In the column beside the book on a computer, a dialog on a phone (PracticeFrame.tsx). */}
        {modal.value === 'practice' && <PracticeView onFail={() => closeModal('practice')} />}
        {modal.value === 'sort' && <SortView onFail={() => closeModal('sort')} />}
      </main>
      <input
        ref={fileInput}
        type="file"
        // Kindle files and PDFs can be chosen too, so that the reader is told why they do not open (story O4).
        accept=".epub,application/epub+zip,application/octet-stream,.pdf,application/pdf,.mobi,.azw,.azw3"
        // One file only: with `multiple`, the iPhone's file chooser makes the reader tick a file and then
        // press Open, two taps where one opened the book. Several files can still arrive by a drop.
        hidden
        onChange={onFileChosen}
      />
      {modal.value === 'settings' && <SettingsBook onFail={() => closeModal('settings')} />}
      {modal.value === 'help' && <HelpModal onFail={() => closeModal('help')} />}
      {modal.value === 'analyser' && <AnalyserQuestion onFail={() => closeModal('analyser')} />}
      {modal.value === 'diary' && <DiaryBook onFail={() => closeModal('diary')} />}
      {modal.value === 'copies' && <CopiesPlace onFail={() => closeModal('copies')} />}
      {modal.value === 'before' && <BeforeYouStartPage />}
      <DefinitionPopup />
      <Toasts />
      <ChangedList />
      {/* The settings book, and practice or Sort on a phone, are modal dialogs above the page: each draws its own strip of
          levels (SettingsBook.tsx, PracticeFrame.tsx). */}
      {modal.value !== 'settings' && !frameIsDialog.value && <LevelRing />}
    </div>
  );
}
