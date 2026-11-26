import { useEffect, useRef } from 'preact/hooks';
import { openBookFile, reader } from './actions';
import { DefinitionPopup } from './components/DefinitionPopup';
import { Header } from './components/Header';
import { ReaderArea } from './components/ReaderArea';
import { Toasts } from './components/Toasts';
import { UploadArea } from './components/UploadArea';
import { lazyComponent } from './lazy';
import { handleKeydown } from './shortcuts';
import { focusMode, modal, panel, toolbarBottom } from './state';

// What a reader needs to open a book and read stays in the main chunk. The rest
// is fetched when first used (and fetched ahead, when idle, by preloadLazyParts).
const SettingsModal = lazyComponent(() => import('./components/SettingsModal').then((m) => m.SettingsModal));
const HelpModal = lazyComponent(() => import('./components/HelpModal').then((m) => m.HelpModal));
const AnalyserQuestion = lazyComponent(() => import('./components/AnalyserQuestion').then((m) => m.AnalyserQuestion));
const TocPanel = lazyComponent(() => import('./components/TocPanel').then((m) => m.TocPanel));
const VocabPanel = lazyComponent(() => import('./components/VocabPanel').then((m) => m.VocabPanel));
const PracticeView = lazyComponent(() => import('./components/PracticeView').then((m) => m.PracticeView));

// A part whose code could not be fetched shows nothing: what asked for it is reset, unless something else was opened meanwhile.
function closePanel(which: 'toc' | 'vocab'): void {
  if (panel.value === which) panel.value = null;
}
function closeModal(which: 'settings' | 'help' | 'analyser' | 'practice'): void {
  if (modal.value === which) modal.value = null;
}

/** The whole interface: the start screen or the reader, plus panels, dialogs, popup and toasts. */
export function App() {
  const fileInput = useRef<HTMLInputElement>(null);
  const hasBook = reader.book.value !== null;

  useEffect(() => {
    document.addEventListener('keydown', handleKeydown);
    return () => document.removeEventListener('keydown', handleKeydown);
  }, []);

  /** One file chooser for the start screen and the toolbar's "Open book". */
  const chooseBook = () => fileInput.current?.click();

  function onFileChosen(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void openBookFile(file);
  }

  return (
    <div class={'app' + (focusMode.value ? ' focus-mode' : '') + (toolbarBottom.value ? ' toolbar-bottom' : '')}>
      <Header />
      <main class="main-area">
        <UploadArea hidden={hasBook} onBrowse={chooseBook} />
        <ReaderArea open={hasBook} onOpenBook={chooseBook} />
        <TocPanel when={panel.value === 'toc'} onFail={() => closePanel('toc')} />
        <VocabPanel when={panel.value === 'vocab'} onFail={() => closePanel('vocab')} />
      </main>
      <input
        ref={fileInput}
        type="file"
        accept=".epub,application/epub+zip,application/octet-stream"
        hidden
        onChange={onFileChosen}
      />
      {modal.value === 'settings' && <SettingsModal onFail={() => closeModal('settings')} />}
      {modal.value === 'help' && <HelpModal onFail={() => closeModal('help')} />}
      {modal.value === 'analyser' && <AnalyserQuestion onFail={() => closeModal('analyser')} />}
      {modal.value === 'practice' && <PracticeView onFail={() => closeModal('practice')} />}
      <DefinitionPopup />
      <Toasts />
    </div>
  );
}
