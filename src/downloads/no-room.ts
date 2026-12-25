/**
 * A download that arrived but could not be kept, for want of room on the device: it works this time and is downloaded
 * again the next. Every kind of download says so here, and the app tells the reader once a visit (app/space.ts).
 */
import { signal } from '@preact/signals';

/** Whether something downloaded in this visit could not be kept. */
export const notKept = signal(false);

/** Whether the browser refused to store something because its room is full. */
export const isNoRoom = (error: unknown): boolean => error instanceof DOMException && error.name === 'QuotaExceededError';

/** Storing a download failed with this error. Only a full device is told: a private window keeps nothing anyway. */
export function noteNotStored(error: unknown): void {
  if (isNoRoom(error)) notKept.value = true;
}
