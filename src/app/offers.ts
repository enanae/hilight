/**
 * A message with a button (story MA6, "Reload to update"): the app's own (actionToast), or a request about words at
 * risk that waited too long for a chapter end. The page's slip shows it (Toasts.tsx); while a word's sheet lies over
 * the slip on a phone, the line just above the sheet shows it instead (PanelHead.tsx), as it shows the panel's own
 * messages.
 */
import { signal } from '@preact/signals';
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

function offerOf(toast: ActionToast): Offer {
  return {
    ...toast,
    act: () => {
      actionToast.value = null;
      toast.run();
    },
    dismiss: () => {
      actionToast.value = null;
      toast.dismissed?.();
    },
  };
}

/** A request that waited 30 minutes of reading for a chapter end (story MA6): above the bottom bar, until answered or ×. */
function requestOffer(request: Request): Offer {
  return { message: request.message, detail: request.detail, label: request.label, act: () => answer(request), dismiss: () => putAway(request) };
}

/** The message with a button waiting now, if any: a request that waited too long comes first. */
export function waitingOffer(): Offer | null {
  const overdue = overdueRequest.value;
  if (overdue) return requestOffer(overdue);
  const app = actionToast.value;
  return app ? offerOf(app) : null;
}

/** The message with a button that goes in the line above a word's sheet, if any. */
export const offerAboveSheet = (): Offer | null => (sheetOverSlip.value ? waitingOffer() : null);
