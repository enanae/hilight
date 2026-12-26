/**
 * Whether the reader sees this page: another tab or app is in front of it, or the phone is locked. A phone soon stops
 * the scripts of such a page, and closes the page when it holds much memory; a computer lets it go on.
 */
import { isPhoneOrTablet } from './device-kind';

/** Whether the page is out of sight now. */
export const isOutOfSight = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/** Whether heavy work waits until the reader sees the page again: on a phone or tablet, while it is out of sight. */
export const heavyWorkWaits = (): boolean => isOutOfSight() && isPhoneOrTablet();

/** Resolves once heavy work need not wait (any more). */
export async function untilHeavyWorkMayGoOn(): Promise<void> {
  while (heavyWorkWaits()) {
    await new Promise<void>((resolve) => document.addEventListener('visibilitychange', () => resolve(), { once: true }));
  }
}
