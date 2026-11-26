import { useState } from 'preact/hooks';
import { openBookFile } from '../actions';
import { Icon } from './Icon';

/** The start screen: what the app is, a button to choose an epub, and an example of the marks. A file can be dropped anywhere on it. */
export function UploadArea({ hidden, onBrowse }: { hidden: boolean; onBrowse(): void }) {
  const [dragOver, setDragOver] = useState(false);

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
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        // Leaving for one of the area's own children is not leaving the area.
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setDragOver(false);
      }}
      onDrop={onDrop}
    >
      <div class="upload-content">
        <Icon name="open-book" size={32} class="upload-icon" />
        <h2 class="upload-headline">Read books in the language you are learning</h2>
        <p class="upload-lead">
          Open an epub book. New words start underlined—tap a word as you learn it, and press and hold (or right-click) to look up its meaning.
        </p>
        <button type="button" class="btn-primary upload-browse" onClick={onBrowse}>
          Open an epub
        </button>
        <p class="upload-drop">or drag and drop a book file anywhere on this page</p>
        {/* A line as a book shows it: two unknown words, one being learned, the rest known. */}
        <figure class="upload-example">
          <p class="upload-example-text" lang="es">
            La mañana era <span class="word-mark-unknown">gris</span> y la <span class="word-mark-learning">calle</span> estaba casi{' '}
            <span class="word-mark-unknown">vacía</span>.
          </p>
          <figcaption class="upload-example-caption">
            <span class="word-mark-unknown">Underlined</span>: unknown · <span class="word-mark-learning">Tinted</span>: learning · Plain:
            known
          </figcaption>
        </figure>
        <p class="upload-gutenberg">
          Don't have a book handy? Browse free epubs at{' '}
          <a href="https://www.gutenberg.org/browse/languages/" target="_blank" rel="noopener">
            Project Gutenberg
          </a>
        </p>
      </div>
    </div>
  );
}
