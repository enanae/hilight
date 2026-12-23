/**
 * Which version of HiLight this page runs: the build's name, which the build writes into the page
 * (build-name-plugin.ts) and which changes with any change to the app. Whatever is kept for one version only goes by
 * it: the copy made before an update (update-copy.ts), the reads of books (keep-book-reads.ts, compare-books.ts).
 */

/** This version; on the development server, which writes no name, the name of this script. */
export function thisVersion(): string {
  const built = document.querySelector<HTMLMetaElement>('meta[name="build"]')?.content;
  return built || (new URL(import.meta.url).pathname.split('/').pop() ?? '');
}
