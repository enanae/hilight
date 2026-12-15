/**
 * A message with a button (story MA6, "Reload to update"): the app's own (actionToast), or a request about words at
 * risk that waited too long for a chapter end. The page's slip shows it (Toasts.tsx); while a word's sheet lies over
 * the slip on a phone, the line just above the sheet shows it instead (PanelHead.tsx), as it shows the panel's own
 * messages.
 *
 * One shows at a time, and a message waiting behind another is kept, never dropped: a request about words at risk comes
 * first, then the app's own, then a change made to the word list, then the offer of a new version (R22 ruth-3: "A new version of HiLight is ready" took the
 * place of the backup warning, which never came back).
 */
import { signal, type Signal } from '@preact/signals';
import { answer, overdueRequest, putAway, type Request } from './requests';
import { actionToast, type ActionToast } from './state';

export interface Offer {
  message: string;
  detail?: string;
  label: string;
  act(): void;
  dismiss(): void;
}

/** A word's or a phrase's sheet lies over the slip (a phone): set by DefinitionPopup.tsx. */
export const sheetOverSlip = signal(false);

/**
 * A new version is ready (service-worker.ts): it waits behind every other message with a button, since reloading can
 * wait and a warning about the reader's words cannot.
 */
export const updateOffer = signal<ActionToast | null>(null);

function offerOf(toast: ActionToast, slot: Signal<ActionToast | null>): Offer {
  return {
    ...toast,
    act: () => {
      slot.value = null;
      toast.run();
    },
    dismiss: () => {
      slot.value = null;
      toast.dismissed?.();
    },
  };
}

/**
 * A change the app made to the reader's word list on its own, such as forms joined under their dictionary form (R23
 * nina-3): it stays until the reader looks at the words or puts it away with ×, and is never taken away by a step
 * elsewhere (a reader pressed Read on in another box, and the line saying 395 words were joined was gone for good).
 */
export const wordListOffer = signal<ActionToast | null>(null);

/** A request that waited 30 minutes of reading for a chapter end (story MA6): above the bottom bar, until answered or ×. */
function requestOffer(request: Request): Offer {
  return { message: request.message, detail: request.detail, label: request.label, act: () => answer(request), dismiss: () => putAway(request) };
}

/** The message with a button waiting now, if any: a request that waited too long, then the app's own, then a new version. */
export function waitingOffer(): Offer | null {
  const overdue = overdueRequest.value;
  if (overdue) return requestOffer(overdue);
  const app = actionToast.value;
  if (app) return offerOf(app, actionToast);
  const words = wordListOffer.value;
  if (words) return offerOf(words, wordListOffer);
  const update = updateOffer.value;
  return update ? offerOf(update, updateOffer) : null;
}

/** The message with a button that goes in the line above a word's sheet, if any. */
export const offerAboveSheet = (): Offer | null => (sheetOverSlip.value ? waitingOffer() : null);
