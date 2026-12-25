import { useLayoutEffect } from 'preact/hooks';

/**
 * Puts a part of the screen back to how it starts when what it shows changes (another word, another phrase). It is done
 * before the new content is drawn, so before the reader can press anything. With `useEffect` it ran just after, on the
 * first drawing too, and a tab pressed in that moment went back to the first one (25 Dec 2026).
 */
export function useStartAgain(reset: () => void, whenChanged: readonly unknown[]): void {
  useLayoutEffect(reset, whenChanged);
}
