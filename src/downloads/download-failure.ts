/** How a download fails, and what the reader is told about it. */

/** Why a download failed. */
export type DownloadFailure =
  /** The device says it has no connection. */
  | 'offline'
  /** The server holding the files did not answer. */
  | 'unreachable'
  /** The server answered with an error status. */
  | 'server'
  /** The connection ended before the whole file arrived. */
  | 'interrupted'
  /** A file arrived whole but is not the one expected. */
  | 'mismatch'
  /** A file arrived that has to be kept to be of use, and the device has no room for it. */
  | 'no-room'
  /** The same, and the browser keeps no files (a private window, some browsers inside other apps). */
  | 'not-kept';

/** Where the browser keeps no files. */
export const NOT_KEPT_HERE = 'Downloads can’t be kept in a private window, or when HiLight is opened inside another app. To keep them, open HiLight in your browser in a normal window.';

/** What the reader is told, per failure, about files of the kind named ("translation files"). */
export function downloadFailureMessages(files: string): Record<DownloadFailure, string> {
  return {
    offline: 'This device is offline. Connect to the internet and try again.',
    unreachable: `Could not reach the server that holds the ${files}. Check your connection and try again.`,
    server: `The server that holds the ${files} could not send them. Try again in a few minutes.`,
    interrupted: 'The download stopped before it finished. Try again.',
    mismatch: 'The downloaded files were incomplete or damaged, so HiLight did not keep them. Try again in a few minutes.',
    'no-room': 'There is not enough room on this device. Remove other downloads and try again.',
    'not-kept': NOT_KEPT_HERE,
  };
}

/** A download that failed. `message` is for the reader; `detail` is for the console. */
export class DownloadError extends Error {
  constructor(
    readonly reason: DownloadFailure,
    readonly detail: string,
    message: string,
  ) {
    super(message);
    this.name = 'DownloadError';
  }
}

/** Makes the error of a failed download, for the kind of files it was of. */
export type DownloadFailed = (reason: DownloadFailure, detail: string) => DownloadError;

/** The same for the files named, as downloadFailureMessages names them. */
export function downloadFailed(files: string): DownloadFailed {
  const messages = downloadFailureMessages(files);
  return (reason, detail) => new DownloadError(reason, detail, messages[reason]);
}
