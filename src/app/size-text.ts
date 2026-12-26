/** Sizes in Settings, under Data. */

const MB = 1e6;
const GB = 1e9;

/** A size as a reader reads it, never split over two lines (a no-break space): "7 KB", "6.3 MB", "240 MB", "11 GB" (not
 * "10737 MB": design check, 17 Dec). */
export function sizeText(bytes: number): string {
  if (bytes < 0.1 * MB) return `${Math.max(1, Math.round(bytes / 1000))}\u00a0KB`;
  if (bytes >= GB) return bytes >= 10 * GB ? `${Math.round(bytes / GB)}\u00a0GB` : `${(bytes / GB).toFixed(1)}\u00a0GB`;
  return bytes >= 10 * MB ? `${Math.round(bytes / MB)}\u00a0MB` : `${(bytes / MB).toFixed(1)}\u00a0MB`;
}
