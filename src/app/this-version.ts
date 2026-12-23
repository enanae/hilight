/**
 * Which version of HiLight this page runs, as the build writes it into the page. Whatever is kept for one version only
 * goes by it, such as the copy made before an update (update-copy.ts).
 */

const written = (name: string): string | undefined => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content;

/**
 * The build's name (build-name-plugin.ts), which changes with any change to the app; on the development server, which
 * writes none, the name of this script.
 */
export function thisVersion(): string {
  return written('build') || (new URL(import.meta.url).pathname.split('/').pop() ?? '');
}

/**
 * The code and lists that split text into words in this version (splitting-code-plugin.ts): what is kept of a book's
 * words (keep-book-reads.ts, compare-books.ts) is used again by a later version for which this is the same.
 */
export function splittingCode(): string {
  return written('splitting') || thisVersion();
}
