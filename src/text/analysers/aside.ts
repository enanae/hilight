/**
 * Splitting the text of a book that is not open, such as one the start page compares with the book being read: a
 * language pack answers from the words it has seen so far, and its worker is asked for nothing. The text of a whole
 * book asked for in the usual way was split by the pack and kept with the book open, though nobody had opened it
 * (23 Dec 2026).
 */
let aside = false;

/** Split a text of a book that is not open. */
export function asideFromTheBook<T>(split: () => T): T {
  aside = true;
  try {
    return split();
  } finally {
    aside = false;
  }
}

/** Whether the text asked for now is of a book that is not open. */
export const isAside = (): boolean => aside;
