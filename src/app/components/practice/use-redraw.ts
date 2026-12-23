import { useCallback, useState } from 'preact/hooks';

/** Draws the component again when something it reads has changed in place (the practice records, a ref). */
export function useRedraw(): () => void {
  const [, setDrawn] = useState(0);
  return useCallback(() => setDrawn((n) => n + 1), []);
}
