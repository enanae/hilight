/** Files dropped on the window from outside HiLight, which open as if chosen. Dragged text and links are left alone. */

/** An iPhone gives a dragged selection as a file of this kind. */
const SELECTION = /\.webarchive$/i;

const hasFiles = (event: DragEvent): boolean => event.dataTransfer?.types.includes('Files') === true;

/** Until the returned function is called. */
export function watchDroppedFiles(open: (files: File[]) => void): () => void {
  // On an iPhone, words dragged from the page itself came back as a file, and took the open book's place (Ane, 29 Dec 2026).
  let isOwnDrag = false;
  const stop = new AbortController();
  const { signal } = stop;
  // One that the page has stopped never ends, so it is not counted.
  window.addEventListener('dragstart', (event) => (isOwnDrag = !event.defaultPrevented), { signal });
  window.addEventListener('dragend', () => (isOwnDrag = false), { signal, capture: true });
  window.addEventListener('dragover', (event) => hasFiles(event) && event.preventDefault(), { signal });
  window.addEventListener(
    'drop',
    (event) => {
      if (!hasFiles(event)) return;
      // Not left to the browser either, which would open the file in HiLight's place.
      event.preventDefault();
      const files = isOwnDrag ? [] : [...(event.dataTransfer?.files ?? [])].filter(({ name }) => !SELECTION.test(name));
      isOwnDrag = false;
      if (files.length > 0) open(files);
    },
    { signal },
  );
  return () => stop.abort();
}
