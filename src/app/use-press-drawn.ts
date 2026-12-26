import { useEffect, useState } from 'preact/hooks';
import { afterFrame } from '../browser-turns';

/**
 * False in the first drawing of what a press opened, true from the frame after it: a long list draws no more than a
 * screenful at first, so that the press shows at once, and the rest right after.
 */
export function usePressDrawn(): boolean {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => void afterFrame().then(() => setDrawn(true)), []);
  return drawn;
}
