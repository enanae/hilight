/**
 * The word panel beside the columns of vertical text on a phone (story V1). While it is open, the footline's button
 * reads Close and closes it, where ⋯ was; the panel itself stops above the footline.
 */
import { signal } from '@preact/signals';

/** A word's or a phrase's panel stands beside the columns now. */
export const sidePanelOpen = signal(false);
