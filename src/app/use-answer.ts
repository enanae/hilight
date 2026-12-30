/**
 * Something a part of the screen has to ask for before it can show it: a word's definition, a card's sentence, how many
 * words have a level. This is the one way to ask for it while drawing. About fifty parts of the app each did it by
 * themselves with useState and useEffect, and 31 of the 139 faults seen on 29 and 30 December 2026 came from that: what
 * was known already was drawn a picture late and pushed the rest down, or the answer about the word before stood there.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

interface Question<T> {
  /**
   * What it is about, such as the language and the word. The answer about something else is never shown. An object that is
   * made anew counts as something else, even with the same in it: such a one belongs in `again`.
   */
  about: readonly unknown[];
  /** It is asked anew when one of these changes, such as the reader's levels. The answer before stays until the new one comes. */
  again?: readonly unknown[];
  /** The answer, where it can be read without waiting. Then nothing is asked, and it is there in the first picture. */
  known?: T | undefined;
  /** Long work, such as reading through a book: begun once the screen is drawn, so that it does not hold it up. */
  isLong?: boolean;
  /** Asks. Null when there is nothing to ask: then the answer is taken away too. A failure it can expect, such as no connection, is for it to turn into an answer. */
  ask: ((signal: AbortSignal) => T | Promise<T>) | null;
}

interface Answer<T> {
  about: readonly unknown[];
  is: T;
}

const isSame = (one: readonly unknown[], other: readonly unknown[]): boolean => one.length === other.length && one.every((part, at) => Object.is(part, other[at]));

/**
 * The answer, or undefined while it is waited for and when nothing is asked. It is asked for before the screen is drawn,
 * so an answer that takes no waiting is in the first picture too.
 */
export function useAnswer<T>({ about, again = [], known, isLong = false, ask }: Question<T>): T | undefined {
  const lastAbout = useRef(about);
  if (!isSame(lastAbout.current, about)) lastAbout.current = about;
  const asked = lastAbout.current;
  const [answer, setAnswer] = useState<Answer<T> | null>(null);
  const isAsked = ask !== null && known === undefined;
  const useBegin = isLong ? useEffect : useLayoutEffect;
  useBegin(() => {
    if (!isAsked) return;
    const controller = new AbortController();
    const { signal } = controller;
    const show = (is: T) => signal.aborted || setAnswer({ about: asked, is });
    const found = ask(signal);
    if (found instanceof Promise)
      void found.then(show, (error: unknown) => {
        if (!signal.aborted) throw error;
      });
    else show(found);
    return () => controller.abort();
  }, [asked, isAsked, ...again]);
  if (known !== undefined) return known;
  return ask !== null && answer?.about === asked ? answer.is : undefined;
}
