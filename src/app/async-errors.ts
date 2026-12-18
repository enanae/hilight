/**
 * The one place that reports failed async work (handlers do not catch their own errors): the reader is told in
 * plain words what kind of thing failed, where that can be told from the error, and offered the one step that
 * helps: Reload when part of the app or the device's storage went away, Report a problem otherwise, with the
 * error filled in so that a report says what broke.
 */
import { REPORT_PROBLEM_URL } from './feedback';
import { STORAGE_MESSAGES, actionToast, backUpUnsaved, showError, unsavedWarning } from './state';

export type FailureKind = 'app-part' | 'network' | 'storage-full' | 'storage-lost' | 'unknown';

export interface FailureMessage {
  kind: FailureKind;
  message: string;
  /** The button beside the message, if any: what it says. */
  label?: 'Reload' | 'Report a problem' | 'Back up now';
}

const MESSAGES: Record<FailureKind, FailureMessage> = {
  'app-part': { kind: 'app-part', message: 'Part of HiLight could not load, perhaps because a new version just came out. Reload to get it.', label: 'Reload' },
  network: { kind: 'network', message: 'HiLight could not reach the internet just now. Check your connection, then try again.' },
  'storage-full': { kind: 'storage-full', message: STORAGE_MESSAGES.full, label: 'Back up now' },
  'storage-lost': { kind: 'storage-lost', message: 'HiLight can no longer save to this device. Reload the page so it can keep saving your words.', label: 'Reload' },
  unknown: { kind: 'unknown', message: 'Something went wrong. If it happens again, please tell us what you were doing.', label: 'Report a problem' },
};

const offline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;
const nameOf = (reason: unknown): string => (reason instanceof Error || reason instanceof DOMException ? reason.name : '');
const textOf = (reason: unknown): string => (reason instanceof Error || reason instanceof DOMException ? reason.message : String(reason));

/** What kind of thing failed, told from the error alone (each browser words these differently). */
export function failureKind(reason: unknown): FailureKind {
  const name = nameOf(reason);
  const text = textOf(reason);
  // Chrome: "Failed to fetch dynamically imported module"; Safari: "Importing a module script failed"; Firefox: "error loading dynamically imported module".
  // Offline, a part that did not come is the connection's doing, not a new version's (first-session break test, 17 Dec).
  if (/dynamically imported module|Importing a module script failed|Failed to load module script/i.test(text)) return offline() ? 'network' : 'app-part';
  if (name === 'QuotaExceededError') return 'storage-full';
  // Safari, after a phone puts the app away: "Connection to Indexed Database server lost. Refresh the page to try again".
  // Safari, when it dropped a transaction while the page was put away: "Attempt to delete range from database without an in-progress transaction".
  if (/Indexed ?D(ata)?B|without an in-progress transaction/i.test(text) || (name === 'InvalidStateError' && /transaction/i.test(text))) return 'storage-lost';
  // Chrome: "Failed to fetch"; Safari: "Load failed"; Firefox: "NetworkError when attempting to fetch resource."
  if (name === 'TypeError' && /^(Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?)$/.test(text)) return 'network';
  return 'unknown';
}

/** Said of an unknown failure while nothing waits unsaved: the reader's first worry is their words. */
export const UNKNOWN_WORDS_SAFE = 'Something went wrong. Your saved words are not affected. If it happens again, please tell us what you were doing.';

export function failureMessage(reason: unknown): FailureMessage {
  const message = MESSAGES[failureKind(reason)];
  // Only while no change waits unsaved: then the unsaved message says what is at risk, and this one does not promise more.
  if (message.kind === 'unknown' && unsavedWarning.peek() === null) return { ...message, message: UNKNOWN_WORDS_SAFE };
  return message;
}

/** Report a problem, with the error and the first lines of where it happened filled in under the reader's own words. */
export function reportUrl(reason: unknown, base: string = REPORT_PROBLEM_URL): string {
  const url = new URL(base);
  const stack = reason instanceof Error && reason.stack ? reason.stack.split('\n').slice(0, 6).join('\n') : '';
  const error = [`${nameOf(reason) || 'Error'}: ${textOf(reason)}`, stack].filter(Boolean).join('\n');
  const body = url.searchParams.get('body') ?? '';
  url.searchParams.set('body', `What I was doing:\n\n${body}\n\n\`\`\`\n${error}\n\`\`\``);
  return url.href;
}

/** Tell the reader about a failure no handler caught: the message alone, or with its button as a message that has one. */
export function reportFailure(reason: unknown, reload: () => void = () => location.reload(), open: (url: string) => void = (url) => window.open(url, '_blank', 'noopener')): void {
  const { message, label } = failureMessage(reason);
  if (!label) {
    showError(message);
    return;
  }
  const run = label === 'Reload' ? reload : label === 'Back up now' ? backUpUnsaved : () => open(reportUrl(reason));
  actionToast.value = { message, label, run };
}
