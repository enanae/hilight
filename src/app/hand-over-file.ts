/** Giving the reader a file HiLight made: through the share sheet on a phone or tablet, or as a download. */
import { sendsCopies } from '../device-kind';

/** What came of the share sheet. 'not-shared': this device or browser has none for the file, so it is to be downloaded. */
export type Shared = 'sent' | 'cancelled' | 'not-shared';

/** Hand the file to the share sheet, on a phone or tablet whose browser can send it; `handedOver` is called once the sheet has it. */
export async function shareFile(file: File, handedOver: () => void = () => {}): Promise<Shared> {
  if (!sendsCopies() || typeof navigator.canShare !== 'function' || !navigator.canShare({ files: [file] })) return 'not-shared';
  try {
    // The file alone: with a title, iPhone's Save to Files also saved a small text file holding the name
    // ("text 3.txt" beside the backup, Ane's iPhone, 18 Dec).
    const sent = navigator.share({ files: [file] });
    handedOver();
    await sent;
    return 'sent';
  } catch (error) {
    // Closed by the reader, or refused by the browser.
    return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'not-shared';
  }
}

export function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  // Withdrawn a minute later, not at once: some browsers read the file only after the click has returned, and Safari
  // only once the reader has tapped Download in its question.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
