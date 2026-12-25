import { vi } from 'vitest';
import { DELETE_WAITS_MS } from '../../src/app/components/DeleteButton';

const now = Date.now;

/** From here on, a press comes long enough after a red button appeared to be meant (useDeliberatePress in DeleteButton.tsx). */
export function pressesAreDeliberate(): void {
  vi.spyOn(Date, 'now').mockImplementation(() => now() + DELETE_WAITS_MS);
}
