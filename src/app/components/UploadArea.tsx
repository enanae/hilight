import { useState } from 'preact/hooks';
import { openBookFile } from '../actions';

/** The start screen: click anywhere (or the button) to choose an epub, or drop one. */
export function UploadArea({ hidden, onBrowse }: { hidden: boolean; onBrowse(): void }) {
  const [dragOver, setDragOver] = useState(false);

  function onClick(event: MouseEvent): void {
    if (event.target instanceof Element && event.target.closest('a')) return;
    onBrowse();
  }

  function onDrop(event: DragEvent): void {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer?.files[0];
    if (file) void openBookFile(file);
  }

  return (
    <div
      id="upload-area"
      class={`upload-area${hidden ? ' hidden' : ''}${dragOver ? ' drag-over' : ''}`}
      onClick={onClick}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      <div class="upload-content">
        <div class="upload-icon" aria-hidden="true">
          📖
        </div>
        <h2>
          {/* The whole area opens the file chooser; the button makes it reachable by keyboard. */}
          <button type="button" class="upload-browse">
            Open an epub file
          </button>
        </h2>
        <p>tap to browse or drop a file</p>
        <div class="upload-hint">
          <p>
            Every word starts highlighted. <strong>Tap</strong> a word to cycle:
          </p>
          <span class="demo-word demo-unknown">unknown</span> →{' '}
          <span class="demo-word demo-learning">learning</span> →{' '}
          <span class="demo-word demo-known">known</span> → ...
          <p class="hint-secondary">
            <strong>Long-press</strong> any word, or <strong>right-click</strong> it, for a dictionary definition.
          </p>
        </div>
        <p class="upload-gutenberg">
          Need an epub? Browse free books at{' '}
          <a href="https://www.gutenberg.org/browse/languages/" target="_blank" rel="noopener">
            Project Gutenberg
          </a>
        </p>
      </div>
    </div>
  );
}
