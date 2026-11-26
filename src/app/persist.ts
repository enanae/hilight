/**
 * Ask the browser to keep this site's data (saved words, the open book)
 * when the device runs short of space. Browsers that grant it no longer
 * clear the data by themselves; where the request is unknown or refused,
 * nothing changes. Asked once per start; an answer already given is kept
 * by the browser.
 */
export async function keepStoredData(): Promise<boolean> {
  try {
    const storage = navigator.storage;
    if (typeof storage?.persist !== 'function') return false;
    if (typeof storage.persisted === 'function' && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}
