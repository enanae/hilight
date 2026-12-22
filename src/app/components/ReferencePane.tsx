import { useEffect, useRef, useState } from 'preact/hooks';
import { openEpub } from '../../epub/epub';
import { sectionNoun } from '../../reader/reader';
import { createSectionView } from '../../reader/section-view';
import type { Book } from '../../types';
import { referenceOpen, referenceSplit, showError } from '../state';
import { Icon } from './Icon';

/** The open reference file: a PDF on a blob URL, or an epub and the section shown. */
type Reference = { kind: 'pdf'; name: string; url: string } | { kind: 'epub'; name: string; book: Book };

const MIN_SPLIT = 0.25;
const MAX_SPLIT = 0.75;
/** How far one arrow key moves the bar between the panes. */
const SPLIT_STEP = 0.05;

/**
 * A second, read-only document beside the book: an EPUB section by section
 * or a PDF in the browser's viewer. Unmounting it closes the file.
 */
export function ReferencePane() {
  const [reference, setReference] = useState<Reference | null>(null);
  const [resizing, setResizing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Release the file when it is replaced or the pane closes.
  useEffect(() => {
    if (!reference) return;
    return () => {
      if (reference.kind === 'pdf') URL.revokeObjectURL(reference.url);
      else reference.book.close();
    };
  }, [reference]);

  async function open(file: File): Promise<void> {
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (extension === 'pdf') {
      setReference({ kind: 'pdf', name: file.name, url: URL.createObjectURL(file) });
    } else if (extension === 'epub') {
      try {
        setReference({ kind: 'epub', name: file.name, book: await openEpub(file) });
      } catch (error) {
        console.error('[hilight] could not open reference epub:', error);
        showError('Could not open that reference file.');
      }
    } else {
      showError('Only an EPUB or PDF file can open beside your book. Choose one of those.');
    }
  }

  function onFileChosen(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void open(file);
  }

  return (
    <>
      <DragHandle dragging={resizing} onDragging={setResizing} />
      <div
        id="ref-pane"
        class={resizing ? 'ref-pane resizing' : 'ref-pane'}
        role="region"
        aria-label="Reference"
        style={{ flex: `0 0 ${(1 - referenceSplit.value) * 100}%` }}
      >
        <div class="ref-toolbar">
          <span class="ref-file-name">{reference?.name ?? 'No reference open'}</span>
          <button type="button" class="toolbar-btn" title="Open a second book or PDF side by side" onClick={() => fileInput.current?.click()}>
            <Icon name="open-book" /> Open
          </button>
          <button
            type="button"
            class="toolbar-btn btn-close-book"
            title="Close reference"
            aria-label="Close reference"
            onClick={() => (referenceOpen.value = false)}
          >
            <Icon name="close" />
          </button>
        </div>
        <div class="ref-viewer">
          {reference?.kind === 'pdf' && <iframe class="ref-pdf" src={reference.url} title={reference.name} />}
          {reference?.kind === 'epub' && <ReferenceBook key={reference.book} book={reference.book} />}
          {!reference && <DropZone onFile={open} onBrowse={() => fileInput.current?.click()} />}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".epub,.pdf,application/epub+zip,application/pdf"
          hidden
          onChange={onFileChosen}
        />
      </div>
    </>
  );
}

function DropZone({ onFile, onBrowse }: { onFile(file: File): Promise<void>; onBrowse(): void }) {
  const [dragOver, setDragOver] = useState(false);
  return (
    <button
      type="button"
      class={dragOver ? 'ref-drop-zone drag-over' : 'ref-drop-zone'}
      onClick={onBrowse}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer?.files[0];
        if (file) void onFile(file);
      }}
    >
      Drop an EPUB or PDF here
      <br />
      or click Open above
    </button>
  );
}

/** One section of a reference epub at a time, with buttons to the neighbouring sections. */
function ReferenceBook({ book }: { book: Book }) {
  const [index, setIndex] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<ReturnType<typeof createSectionView> | null>(null);

  useEffect(() => {
    view.current = createSectionView(host.current!);
    return () => view.current?.clear();
  }, []);

  useEffect(() => {
    let current = true;
    book.section(index).then((section) => {
      if (!current) return;
      view.current?.show(section);
      scroller.current?.scrollTo({ top: 0 });
    });
    return () => {
      current = false;
    };
  }, [book, index]);

  return (
    <div ref={scroller} class="ref-scroller">
      {index > 0 && (
        <button type="button" class="ref-chapter-btn" onClick={() => setIndex(index - 1)}>
          <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />
          Previous {sectionNoun(book)}
        </button>
      )}
      <div ref={host} />
      {index < book.sectionCount - 1 && (
        <button type="button" class="ref-chapter-btn" onClick={() => setIndex(index + 1)}>
          Next {sectionNoun(book)}
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      )}
    </div>
  );
}

/** The bar between the panes; dragging it sets the share of the width the book gets. */
function DragHandle({ dragging, onDragging }: { dragging: boolean; onDragging(dragging: boolean): void }) {

  function onPointerDown(event: PointerEvent): void {
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    onDragging(true);
  }

  function onPointerMove(event: PointerEvent): void {
    const handle = event.currentTarget as HTMLElement;
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const area = handle.parentElement!.getBoundingClientRect();
    const ratio = (event.clientX - area.left) / (area.width - handle.offsetWidth);
    referenceSplit.value = Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, ratio));
  }

  /** The arrow keys move the bar a step; the key does nothing else (no page turn). */
  function onKeyDown(event: KeyboardEvent): void {
    const step = event.key === 'ArrowLeft' ? -SPLIT_STEP : event.key === 'ArrowRight' ? SPLIT_STEP : 0;
    if (step === 0) return;
    event.preventDefault();
    event.stopPropagation();
    referenceSplit.value = Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, referenceSplit.value + step));
  }

  return (
    <div
      class={dragging ? 'ref-drag-handle dragging' : 'ref-drag-handle'}
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label="Resize reference pane"
      aria-valuemin={MIN_SPLIT * 100}
      aria-valuemax={MAX_SPLIT * 100}
      aria-valuenow={Math.round(referenceSplit.value * 100)}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => onDragging(false)}
      onPointerCancel={() => onDragging(false)}
    />
  );
}
