/**
 * Reference Reader: loads a second EPUB or PDF file for side-by-side reading.
 *
 * This is a read-only viewer with NO vocab, highlighting, or review features.
 * It exists purely as a reference companion to the main vocab reader.
 *
 * EPUB files are rendered via epubjs with dark-mode styling.
 * PDF files are rendered in a browser-native iframe.
 */
import ePub from 'epubjs';
import { state } from './app-state.js';
import { styleSection, addChapterBanners } from './book-view.js';

// Space above and below the text, which the reader gets from its banners.
const REFERENCE_CSS = '#hilight-dark-theme { padding-top: 16px !important; padding-bottom: 16px !important; }';

const reference = {
  book: null,           // epub.js Book (null for a PDF)
  rendition: null,
  fileType: null,       // 'epub' | 'pdf' | null
  pdfUrl: null,         // blob URL of a PDF, revoked on destroy
  scrollCleanup: null,
};

/** Clean up the current reference file. */
export function destroyReference() {
  const ref = reference;
  if (ref.scrollCleanup) {
    ref.scrollCleanup();
    ref.scrollCleanup = null;
  }
  if (ref.rendition) {
    ref.rendition.destroy();
    ref.rendition = null;
  }
  if (ref.book) {
    ref.book.destroy();
    ref.book = null;
  }
  if (ref.pdfUrl) {
    URL.revokeObjectURL(ref.pdfUrl);
    ref.pdfUrl = null;
  }
  ref.fileType = null;
}

/**
 * Load a reference file (EPUB or PDF) into the viewer container.
 * @param {File} file - the file to load
 * @param {HTMLElement} viewerEl - container element
 */
export async function loadReference(file, viewerEl) {
  destroyReference();
  viewerEl.innerHTML = '';

  const ext = file.name.split('.').pop().toLowerCase();

  if (ext === 'pdf') {
    await loadReferencePdf(file, viewerEl);
  } else {
    await loadReferenceEpub(file, viewerEl);
  }
}

async function loadReferencePdf(file, viewerEl) {
  reference.fileType = 'pdf';
  const url = URL.createObjectURL(file);
  reference.pdfUrl = url;

  const iframe = document.createElement('iframe');
  iframe.src = url;
  iframe.style.cssText = 'width:100%;height:100%;border:none;';
  viewerEl.appendChild(iframe);
}

async function loadReferenceEpub(file, viewerEl) {
  reference.fileType = 'epub';
  const book = ePub(await file.arrayBuffer());
  reference.book = book;
  await book.ready;

  // The reference pane has no word taps, so the book's scripts stay off.
  const rendition = book.renderTo(viewerEl, {
    width: '100%',
    height: '100%',
    spread: 'none',
    flow: 'scrolled-doc',
  });
  reference.rendition = rendition;
  rendition.hooks.content.register((contents) => styleSection(contents.document, state.fontSize, REFERENCE_CSS));
  await rendition.display();
  reference.scrollCleanup = addChapterBanners(rendition, viewerEl, {
    onPrevious: () => rendition.prev(),
    onNext: () => rendition.next(),
  });
}

/** Lay the reference epub out again after its pane changed size. */
export function resizeReference() {
  reference.rendition?.resize();
}
