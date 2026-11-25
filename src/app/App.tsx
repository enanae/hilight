import { useEffect, useRef } from 'preact/hooks';
import { openBookFile, reader } from './actions';
import { DefinitionPopup } from './components/DefinitionPopup';
import { Header } from './components/Header';
import { ReaderArea } from './components/ReaderArea';
import { Toasts } from './components/Toasts';
import { UploadArea } from './components/UploadArea';
import { lazyComponent } from './lazy';
import { handleKeydown } from './shortcuts';
import { focusMode, modal, panel } from './state';

// What a reader needs to open a book and read stays in the main chunk. The rest
// is fetched when first used (and fetched ahead, when idle, by preloadLazyParts).
const SettingsModal = lazyComponent(() => import('./components/SettingsModal').then((m) => m.SettingsModal));
const HelpModal = lazyComponent(() => import('./components/HelpModal').then((m) => m.HelpModal));
const AnalyserQuestion = lazyComponent(() => import('./components/AnalyserQuestion').then((m) => m.AnalyserQuestion));
const TocPanel = lazyComponent(() => import('./components/TocPanel').then((m) => m.TocPanel));
const VocabPanel = lazyComponent(() => import('./components/VocabPanel').then((m) => m.VocabPanel));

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
    <div class={focusMode.value ? 'app focus-mode' : 'app'}>
      <Header />
      <main class="main-area">
        <UploadArea hidden={hasBook} onBrowse={chooseBook} />
        <ReaderArea open={hasBook} onOpenBook={chooseBook} />
        <TocPanel when={panel.value === 'toc'} />
        <VocabPanel when={panel.value === 'vocab'} />
      </main>
      <input
        ref={fileInput}
        type="file"
        accept=".epub,application/epub+zip,application/octet-stream"
        hidden
        onChange={onFileChosen}
      />
      {modal.value === 'settings' && <SettingsModal />}
      {modal.value === 'help' && <HelpModal />}
      {modal.value === 'analyser' && <AnalyserQuestion />}
      <DefinitionPopup />
      <Toasts />
    </div>
  );
}
