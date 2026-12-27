import { vi } from 'vitest';
import { PRESS_GUARD_MS } from '../../src/app/press-guard';

const now = Date.now;

/** From here on, a press comes long enough after a red button appeared to be meant (useDeliberatePress in DeleteButton.tsx). */
export function pressesAreDeliberate(): void {
  vi.spyOn(Date, 'now').mockImplementation(() => now() + PRESS_GUARD_MS);
}
