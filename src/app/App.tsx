import { useEffect, useRef } from 'preact/hooks';
import { openBookFile, reader } from './actions';
import { AnalyserQuestion } from './components/AnalyserQuestion';
import { DefinitionPopup } from './components/DefinitionPopup';
import { Header } from './components/Header';
import { HelpModal } from './components/HelpModal';
import { ReaderArea } from './components/ReaderArea';
import { SettingsModal } from './components/SettingsModal';
import { TocPanel } from './components/TocPanel';
import { Toasts } from './components/Toasts';
import { UploadArea } from './components/UploadArea';
import { VocabPanel } from './components/VocabPanel';
import { handleKeydown } from './shortcuts';
import { focusMode, modal } from './state';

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
        <TocPanel />
        <VocabPanel />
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
