import { useEffect, useRef } from 'preact/hooks';
import { openBookFiles, reader } from './actions';
import { opening } from './opening';
import { DefinitionPopup } from './components/DefinitionPopup';
import { Header } from './components/Header';
import { ReaderArea } from './components/ReaderArea';
import { Toasts } from './components/Toasts';
import { LevelRing } from './components/LevelRing';
import { StartScreen } from './components/StartScreen';
import { lazyComponent } from './lazy';
import { handleKeydown } from './shortcuts';
import { focusMode, modal, panel, toolbarBottom } from './state';

// What a reader needs to open a book and read stays in the main chunk. The rest
// is fetched when first used (and fetched ahead, when idle, by preloadLazyParts).
// Settings, Help and Practice show their frame at once while their code is still on its way (lazy.tsx).
const closeFrame = () => (modal.value = null);
const SettingsBook = lazyComponent(() => import('./components/settings/SettingsBook').then((m) => m.SettingsBook), { frame: { title: 'Settings', onClose: closeFrame } });
const HelpModal = lazyComponent(() => import('./components/HelpModal').then((m) => m.HelpModal), { frame: { title: 'Help', onClose: closeFrame } });
const PrivacyModal = lazyComponent(() => import('./components/PrivacyModal').then((m) => m.PrivacyModal), { frame: { title: 'Privacy & data', onClose: closeFrame } });
const AnalyserQuestion = lazyComponent(() => import('./components/AnalyserQuestion').then((m) => m.AnalyserQuestion));
const TocPanel = lazyComponent(() => import('./components/TocPanel').then((m) => m.TocPanel));
const VocabPanel = lazyComponent(() => import('./components/VocabPanel').then((m) => m.VocabPanel));
const PracticeView = lazyComponent(() => import('./components/PracticeView').then((m) => m.PracticeView), { frame: { title: 'Practice', onClose: closeFrame } });

// A part whose code could not be fetched shows nothing: what asked for it is reset, unless something else was opened meanwhile.
function closePanel(which: 'toc' | 'vocab'): void {
  if (panel.value === which) panel.value = null;
}
function closeModal(which: 'settings' | 'help' | 'privacy' | 'analyser' | 'practice'): void {
  if (modal.value === which) modal.value = null;
}

/** The whole interface: the start screen or the reader, plus panels, dialogs, popup and toasts. */
export function App() {
  const fileInput = useRef<HTMLInputElement>(null);
  // A book being opened shows the reading screen at once, with its title and the step (see opening).
  const hasBook = reader.book.value !== null || opening.value !== null;

  useEffect(() => {
    document.addEventListener('keydown', handleKeydown);
    return () => document.removeEventListener('keydown', handleKeydown);
  }, []);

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

  /** One file chooser for the start screen and the toolbar's "Open book". */
  const chooseBook = () => fileInput.current?.click();

  function onFileChosen(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    openBookFiles(files);
  }

  return (
    <div class={'app' + (focusMode.value ? ' focus-mode' : '') + (toolbarBottom.value ? ' toolbar-bottom' : '')}>
      <Header />
      <main class="main-area">
        <StartScreen hidden={hasBook} onBrowse={chooseBook} />
        <ReaderArea open={hasBook} onOpenBook={chooseBook} />
        <TocPanel when={panel.value === 'toc'} onFail={() => closePanel('toc')} />
        <VocabPanel when={panel.value === 'vocab'} onFail={() => closePanel('vocab')} />
      </main>
      <input
        ref={fileInput}
        type="file"
        accept=".epub,application/epub+zip,application/octet-stream"
        // One file only: with `multiple`, the iPhone's file chooser makes the reader tick a file and then
        // press Open, two taps where one opened the book. Several files can still arrive by a drop.
        hidden
        onChange={onFileChosen}
      />
      {modal.value === 'settings' && <SettingsBook onFail={() => closeModal('settings')} />}
      {modal.value === 'help' && <HelpModal onFail={() => closeModal('help')} />}
      {modal.value === 'privacy' && <PrivacyModal onFail={() => closeModal('privacy')} />}
      {modal.value === 'analyser' && <AnalyserQuestion onFail={() => closeModal('analyser')} />}
      {modal.value === 'practice' && <PracticeView onFail={() => closeModal('practice')} />}
      <DefinitionPopup />
      <Toasts />
      {/* The settings book is a modal dialog, above the page: it draws its own strip of levels (SettingsBook.tsx). */}
      {modal.value !== 'settings' && <LevelRing />}
    </div>
  );
}
