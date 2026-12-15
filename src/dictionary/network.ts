/**
 * Whether the dictionary can be reached, as far as this page can tell. The
 * browser's `navigator.onLine` and its `online` / `offline` events give a
 * first answer; a dictionary request that fails to connect overrules it
 * (onLine is often true behind a dead Wi-Fi), and one that gets any answer
 * at all sets it back to online. Aborted and timed-out requests say nothing.
 */

type Listener = (online: boolean) => void;

const listeners = new Set<Listener>();
let online = typeof navigator === 'undefined' || navigator.onLine !== false;
/** When a request last failed to connect, in ms since the epoch; 0 when none has. */
let failedAt = 0;

function set(next: boolean): void {
  if (next === online) return;
  online = next;
  for (const listener of [...listeners]) listener(next);
}

try {
  window.addEventListener('online', () => set(true));
  window.addEventListener('offline', () => set(false));
} catch {
  // No window to listen on.
}

export function isOnline(): boolean {
  return online;
}

/** When a dictionary request last failed to connect (ms since the epoch), or 0. */
export function lastConnectionFailure(): number {
  return failedAt;
}

/** Hear every change between online and offline. */
export function onNetworkChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Called by fetchJson: `answered` for any response, `unreachable` for a request that could not connect. */
export function noteRequest(outcome: 'answered' | 'unreachable'): void {
  if (outcome === 'unreachable') failedAt = Date.now();
  set(outcome === 'answered');
}

/** Back to what the browser says, for tests. */
export function resetNetworkState(): void {
  failedAt = 0;
  set(typeof navigator === 'undefined' || navigator.onLine !== false);
}
