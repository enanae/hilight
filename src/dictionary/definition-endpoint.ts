/**
 * Whether Wiktionary's REST definition endpoint is worth asking. Every definition used to come from it alone, and
 * Wikimedia has been retiring parts of that service (launch checklist S11). When it fails and the word's page, read
 * through the Action API, answers instead, the endpoint is left alone for a while: each word then costs the page's
 * requests only, not a failed request (up to 8 seconds) first. After the pause the endpoint is asked again.
 */

/** How long the endpoint is left alone after the page answered in its place. */
export const ENDPOINT_PAUSE_MS = 5 * 60_000;

let pausedUntil = 0;

/** Whether the endpoint is being left alone now. */
export function endpointPaused(now = Date.now()): boolean {
  return now < pausedUntil;
}

/** Leave the endpoint alone for ENDPOINT_PAUSE_MS: it failed where the page answered. */
export function pauseEndpoint(now = Date.now()): void {
  pausedUntil = now + ENDPOINT_PAUSE_MS;
}

/** Ask the endpoint again from the next lookup (for tests). */
export function resumeEndpoint(): void {
  pausedUntil = 0;
}
