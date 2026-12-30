import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { openBookFiles } from './later-actions';
import { opening } from './opening';
import { cover, coverLong, coverSaysSteps } from './cover';
import { openFailure } from './open-failure';
import { HomeScreenWelcome, useHomeScreenWelcome } from './components/HomeScreenMove';
import { Header } from './components/Header';
import { OpeningPage } from './components/OpeningPage';
import { Toasts } from './components/Toasts';
import { PartGuard } from './components/PartGuard';
import { frameIsDialog, PracticeFrame } from './components/practice/PracticeFrame';
import { LevelRing } from './components/LevelRing';
import { ContentsWaiting, VocabularyWaiting } from './components/frame/PanelWaiting';
import { StartScreen } from './components/StartScreen';
import { lazyComponent } from './lazy';
import { startPageScrollReset } from './page-scroll';
import { definition, language, modal, panel, readingScreen, shownBook } from './state';
import { shownPhrase } from './definition-card';
import { loadPractice } from '../practice/store';
import { readingPart } from './reading-part-loader';
import { BOOKS_PLACE_NAME, PASTE_PLACE_NAME, PLACE_NAMES } from './place-names';

// The start page is in the main chunk. The reading app (reading-part.tsx) comes right after it, and the rest
// is fetched when first used (and fetched ahead, when idle, by preloadLazyParts).
// Settings, Help and Practice show their frame at once while their code is still on its way (lazy.tsx).
const closeFrame = () => (modal.value = null);
/** Sort's frame while its code is on the way: its low sheet on a phone, its wider column on a computer (SortView). */
const SortShell = (props: { title: string; onClose(): void; children: ComponentChildren; moves: boolean }) => <PracticeFrame {...props} columnClass="sort-column" low />;
// The word panel needs a book and a tap: its code comes after the start page is drawn (felt speed, 9 Dec).
const DefinitionPopup = lazyComponent(() => import('./components/DefinitionPopup').then((m) => m.DefinitionPopup), { neededFor: 'word panel' });
const SettingsBook = lazyComponent(() => import('./components/settings/SettingsBook').then((m) => m.SettingsBook), { frame: { title: PLACE_NAMES.settings, onClose: closeFrame } });
const HelpModal = lazyComponent(() => import('./components/HelpModal').then((m) => m.HelpModal), { frame: { title: PLACE_NAMES.help, onClose: closeFrame } });
const DiaryBook = lazyComponent(() => import('./components/diary/DiaryBook').then((m) => m.DiaryBook), { frame: { title: PLACE_NAMES.diary, onClose: closeFrame } });
const CopiesPlace = lazyComponent(() => import('./components/CopiesPlace').then((m) => m.CopiesPlace), { frame: { title: PLACE_NAMES.copies, onClose: closeFrame } });
const PastePlace = lazyComponent(() => import('./components/PastePlace').then((m) => m.PastePlace), { frame: { title: PASTE_PLACE_NAME, onClose: closeFrame } });
const HomeBooks = lazyComponent(() => import('./components/HomeBooks').then((m) => m.HomeBooks), { frame: { title: BOOKS_PLACE_NAME, onClose: closeFrame } });
const AnalyserQuestion = lazyComponent(() => import('./components/AnalyserQuestion').then((m) => m.AnalyserQuestion));
const TocPanel = lazyComponent(() => import('./components/TocPanel').then((m) => m.TocPanel), { waiting: ContentsWaiting });
const VocabPanel = lazyComponent(() => import('./components/VocabPanel').then((m) => m.VocabPanel), { waiting: VocabularyWaiting });
const SortView = lazyComponent(() => import('./components/sort/SortView').then((m) => m.SortView), { frame: { title: PLACE_NAMES.sort, onClose: closeFrame, shell: SortShell } });
// Drawn once the practice records are read (at the start, so nearly always before): a word answered before would lose its history.
const PracticeView = lazyComponent(() => Promise.all([import('./components/PracticeView'), loadPractice()]).then(([m]) => m.PracticeView), { frame: { title: PLACE_NAMES.practice, onClose: closeFrame, shell: PracticeFrame } });

// A part whose code could not be fetched shows nothing: what asked for it is reset, unless something else was opened meanwhile.
function closePanel(which: 'toc' | 'vocab'): void {
  if (panel.value === which) panel.value = null;
}
function closeModal(which: NonNullable<typeof modal.value>): void {
  if (modal.value === which) modal.value = null;
}

/** The places that open as a dialog of their own, one at a time. Practice and Sort stand in the main area instead. */
function DialogPlaces() {
  return (
    <>
      {modal.value === 'settings' && <SettingsBook onFail={() => closeModal('settings')} />}
      {modal.value === 'help' && <HelpModal onFail={() => closeModal('help')} />}
      {modal.value === 'analyser' && <AnalyserQuestion onFail={() => closeModal('analyser')} />}
      {modal.value === 'diary' && <DiaryBook onFail={() => closeModal('diary')} />}
      {modal.value === 'copies' && <CopiesPlace onFail={() => closeModal('copies')} />}
      {modal.value === 'paste' && <PastePlace onFail={() => closeModal('paste')} />}
      {modal.value === 'books' && <HomeBooks onFail={() => closeModal('books')} />}
    </>
  );
}

/** The whole interface: the start screen or the reader, plus panels, dialogs, popup and toasts. */
export function App() {
  const fileInput = useRef<HTMLInputElement>(null);
  // A book being opened shows the reading screen at once, with its title and the step (see opening), also while the
  // reader's code is still on its way. So does a file that did not open, whose reason takes the page's place (story O4).
  const hasBook = shownBook.value !== null || opening.value !== null || openFailure.value !== null;
  const welcome = useHomeScreenWelcome();
  const reading = readingPart.value;
  // Before the screen is drawn, so that the band behind the status bar changes in the same frame (theme.ts).
  useLayoutEffect(() => {
    readingScreen.value = hasBook;
  }, [hasBook]);
  // A book opened from the start page slides up over it (motion.css 4). The first screen is there already: index.html
  // drew the same page before the script ran, and moving it in again flashed (Ane, 17 Dec). The code for the move
  // comes with the reading screen: until that is there, there is no card to move.
  const hadBook = useRef(hasBook);
  useLayoutEffect(() => {
    if (hasBook && !hadBook.current) readingPart.peek()?.bookArrives();
    hadBook.current = hasBook;
  }, [hasBook]);

  // The page back at its top once a phone's keyboard has gone (iOS can leave it scrolled).
  useEffect(startPageScrollReset, []);

  // A file dropped anywhere in the window opens as if chosen. Dragged text and links are not files: left alone.
  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') === true;
    const over = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      void openBookFiles([...(event.dataTransfer?.files ?? [])]);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);

  /** One file chooser for the start screen and the shelf's "Open a book". */
  const chooseBook = () => fileInput.current?.click();

  function onFileChosen(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    void openBookFiles(files);
  }

  return (
    <div class="app">
      <PartGuard name="The toolbar">
        <Header />
      </PartGuard>
      <main class="main-area">
        {/* An empty Home Screen app on an iPhone opens on its welcome, in the start page's place (story O6). */}
        {!hasBook && welcome === 'shown' && (
          <PartGuard name="The Home Screen welcome">
            <HomeScreenWelcome />
          </PartGuard>
        )}
        <PartGuard name="The start page">
          <StartScreen hidden={hasBook || welcome !== 'hidden'} onBrowse={chooseBook} />
        </PartGuard>
        {reading && (
          <PartGuard name="The reading screen">
            <reading.ReaderArea open={hasBook} onOpenBook={chooseBook} />
          </PartGuard>
        )}
        <TocPanel when={panel.value === 'toc'} onFail={() => closePanel('toc')} />
        <VocabPanel when={panel.value === 'vocab'} onFail={() => closePanel('vocab')} />
        {/* In the column beside the book on a computer, a dialog on a phone (PracticeFrame.tsx). */}
        {modal.value === 'practice' && <PracticeView onFail={() => closeModal('practice')} />}
        {modal.value === 'sort' && <SortView onFail={() => closeModal('sort')} />}
      </main>
      {/* A book chosen while the reading screen's code is still on its way (a shaky first visit): its title and
          step show in the page's place, as they will on the reading screen, not a blank page. */}
      {!reading && cover.value && (
        // index.html's loading page, drawn by the app: the same frame and the same places (loading.css, "Frame before the script").
        <div class="opening-before-reader boot-book" aria-live="polite">
          <div class="boot-toolbar" />
          <div class={coverSaysSteps.value ? 'boot-page says-steps' : 'boot-page'}>
            <OpeningPage open={cover.value.open} long={coverLong.value} />
          </div>
          <div class="boot-bottom">
            <span class="boot-title" lang={language.value} dir="auto">
              {cover.value.open.title ?? cover.value.open.file?.name ?? ''}
            </span>
          </div>
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        // PDFs, Kindle books, text files and subtitles open too: HiLight makes each into an epub on the device.
        accept=".epub,application/epub+zip,application/octet-stream,.pdf,application/pdf,.mobi,.azw,.azw3,.txt,text/plain,.srt,.vtt,text/vtt"
        // One file only: with `multiple`, the iPhone's file chooser makes the reader tick a file and then
        // press Open, two taps where one opened the book. Several files can still arrive by a drop.
        hidden
        onChange={onFileChosen}
      />
      <DialogPlaces />
      {/* Fetched once a book is open, or when a word or a phrase is opened elsewhere (Vocabulary). */}
      <DefinitionPopup when={definition.value !== null || shownPhrase() !== null || (hasBook && opening.value === null)} />
      {/* Drawn plain if it fails: it is where every other failure is said. */}
      <PartGuard name="The messages" plain>
        <Toasts />
      </PartGuard>
      {reading && (
        <PartGuard name="The reading screen's extras">
          <reading.ReadingExtras />
        </PartGuard>
      )}
      {/* The settings book, and practice or Sort on a phone, are modal dialogs above the page: each draws its own strip of
          levels (SettingsBook.tsx, PracticeFrame.tsx). */}
      {modal.value !== 'settings' && !frameIsDialog.value && (
        <PartGuard name="The level ring">
          <LevelRing />
        </PartGuard>
      )}
    </div>
  );
}
