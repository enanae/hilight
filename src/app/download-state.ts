/** How a download goes, whatever is downloaded, and how the reader is told: one shape and one wording for them all. */
import { DownloadError, type DownloadFailure } from '../downloads/download-failure';
import { percentText } from '../percent';

export type DownloadState =
  /** `progress`: 0 to 1, or null until it is known. */
  | { kind: 'loading'; progress: number | null }
  /** `reason`: null when the files arrived and could not be used. */
  | { kind: 'failed'; reason: DownloadFailure | null };

/** The state after a download, or the start of what it brought, ended with this error. */
export const failedWith = (error: unknown): Extract<DownloadState, { kind: 'failed' }> => ({ kind: 'failed', reason: error instanceof DownloadError ? error.reason : null });

/** "Downloading: 40%". */
export const downloadingText = (progress: number | null): string => (progress === null ? 'Downloading…' : `Downloading: ${percentText(progress)}`);

/** Why the download of `name` ("the Spanish dictionary") stopped, said over its Download button. */
export function downloadFailedText(reason: DownloadFailure | null, name: string): string {
  switch (reason) {
    case null:
      return `Could not load ${name}. Press Download to try again.`;
    case 'offline':
      return 'This device is offline. Connect to the internet and press Download again.';
    case 'no-room':
      return 'There is not enough room on this device. Remove other downloads and press Download again.';
    case 'not-kept':
      return 'HiLight cannot keep downloads in this browser.';
    case 'server':
    case 'mismatch':
      return `Could not download ${name} from HiLight’s website. Press Download again in a few minutes.`;
    case 'unreachable':
    case 'interrupted':
      return `Could not download ${name}. Press Download to try again.`;
  }
}

/** What a download's row says of it; undefined when there is nothing to say. */
export function downloadText(state: DownloadState | undefined, name: string): string | undefined {
  if (state?.kind === 'loading') return downloadingText(state.progress);
  return state && downloadFailedText(state.reason, name);
}
