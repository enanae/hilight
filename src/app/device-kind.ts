/**
 * The kind of device HiLight runs on, in the words readers use for it ("this iPhone", "saved on an iPad"): a web page
 * cannot read a device's own name, and a person's name never goes into a file (story KW8).
 */
export type DeviceKind = 'iPhone' | 'iPad' | 'Android phone' | 'Android tablet' | 'Mac' | 'Windows computer' | 'Chromebook' | 'computer';

export const DEVICE_KINDS: readonly DeviceKind[] = ['iPhone', 'iPad', 'Android phone', 'Android tablet', 'Mac', 'Windows computer', 'Chromebook', 'computer'];

/** The shortest side, in CSS px, of the smallest iPad (iPad mini, 744): every iPhone's is under 450. */
const IPAD_SHORT_SIDE = 600;

/**
 * From the browser's own description. A browser asking for the desktop site calls itself a Mac, but a Mac has no
 * touch screen: an iPad does so by default, and an iPhone does too when the reader asked Safari for desktop sites
 * (Ane's iPhone read "Kept on this iPad", 10 Dec). The screen's shortest side then tells the two apart.
 */
export function deviceKindOf(userAgent: string, maxTouchPoints = 0, shortSide?: number): DeviceKind {
  if (/iPhone|iPod/.test(userAgent)) return 'iPhone';
  if (/iPad/.test(userAgent)) return 'iPad';
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return shortSide !== undefined && shortSide < IPAD_SHORT_SIDE ? 'iPhone' : 'iPad';
  if (/Android/.test(userAgent)) return /Mobile/.test(userAgent) ? 'Android phone' : 'Android tablet';
  if (/CrOS/.test(userAgent)) return 'Chromebook';
  if (/Macintosh|Mac OS X/.test(userAgent)) return 'Mac';
  if (/Windows/.test(userAgent)) return 'Windows computer';
  return 'computer';
}

/** This device's kind. */
export function thisDevice(): DeviceKind {
  try {
    return deviceKindOf(navigator.userAgent, navigator.maxTouchPoints ?? 0, Math.min(screen.width, screen.height));
  } catch {
    return 'computer';
  }
}

/** "an iPad", "a Mac". */
export function withArticle(kind: DeviceKind): string {
  return `${/^[AEIOUi]/.test(kind) ? 'an' : 'a'} ${kind}`;
}

/** Whether the value names a device kind (a file's `device` field is checked before it is shown). */
export function isDeviceKind(value: unknown): value is DeviceKind {
  return typeof value === 'string' && (DEVICE_KINDS as readonly string[]).includes(value);
}

/** How the reader names this device in a sentence: "this iPhone", "this iPad", "this phone", "this computer". */
export function deviceHere(kind: DeviceKind = thisDevice()): string {
  switch (kind) {
    case 'iPhone':
    case 'iPad':
      return `this ${kind}`;
    case 'Android phone':
      return 'this phone';
    case 'Android tablet':
      return 'this tablet';
    default:
      return 'this computer';
  }
}

/** Phones and tablets send a saved copy on at once (their share sheet), since a copy left on the same device is not safe. */
export function sendsCopies(kind: DeviceKind = thisDevice()): boolean {
  return kind === 'iPhone' || kind === 'iPad' || kind === 'Android phone' || kind === 'Android tablet';
}

/**
 * Where a downloaded file lands, as the reader finds it (R16 D3): the Files app's Downloads on an iPhone or iPad, the
 * Downloads folder elsewhere. A browser set to ask where to save puts it where the reader chose.
 */
export function downloadsHere(kind: DeviceKind = thisDevice()): string {
  if (kind === 'iPhone' || kind === 'iPad') return 'Saved in the Files app, in Downloads.';
  if (kind === 'Android phone' || kind === 'Android tablet') return 'Saved in Downloads.';
  return 'Saved in your Downloads folder.';
}

/**
 * The first step of moving to another device: where to send the backup file, in the places this device has (R22
 * graham-5: an Android phone was told of iCloud Drive and AirDrop).
 */
export function sendFileStep(kind: DeviceKind = thisDevice()): string {
  if (kind === 'iPhone' || kind === 'iPad' || kind === 'Mac') return 'Back up now, then send the file: email it to yourself, save it in iCloud Drive, or send it with AirDrop.';
  if (kind === 'Android phone' || kind === 'Android tablet') return 'Back up now, then send the file: email it to yourself, save it in Google Drive, or share it to the other device.';
  return 'Back up now, then send the file: email it to yourself, or put it in your cloud drive or on a USB stick.';
}
