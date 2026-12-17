/**
 * Telling a file HiLight could not read from code HiLight could not load (promise N-reading-02). The readers for PDFs
 * and Kindle books, and the code that turns a file into a book, are stored for offline use only once used: the first
 * such file opened offline fails to load them, and the file itself is fine.
 */

/** Loading a part of HiLight's own code failed: a file fetched from the app's address did not arrive. */
export class CodeNotLoadedError extends Error {
  constructor(cause: unknown) {
    super('A part of HiLight could not be loaded', { cause });
    this.name = 'CodeNotLoadedError';
  }
}

/** What browsers and pdf.js say when a script or a worker did not load (Chrome, Firefox, Safari; pdf.js's worker). */
const NOT_LOADED = /dynamically imported module|Importing a module script failed|Failed to fetch|Unable to preload|fake worker|Load failed|NetworkError/iu;

/** Load code with `load`; a failure is a CodeNotLoadedError. */
export async function loadCode<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    throw new CodeNotLoadedError(error);
  }
}

/** Whether an error came from code that did not load, rather than from the file being read. */
export function isCodeLoadFailure(error: unknown): boolean {
  if (error instanceof CodeNotLoadedError) return true;
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return NOT_LOADED.test(message);
}
