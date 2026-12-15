import { noteRequest } from './network';

const TIMEOUT_MS = 8000;

export type Fetched =
  | { kind: 'data'; data: unknown }
  | { kind: 'status'; status: number }
  | { kind: 'invalid' }
  | { kind: 'offline' }
  | { kind: 'timeout' };

/**
 * The JSON answer for a URL. The whole answer must arrive within 8 seconds,
 * or the result is a timeout; a failed connection and an abort through the
 * signal count as offline. `headers` are sent with the request.
 */
export async function fetchJson(url: string, signal?: AbortSignal, headers?: Record<string, string>): Promise<Fetched> {
  if (signal?.aborted) return { kind: 'offline' };
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  try {
    const res = await fetch(url, { signal: controller.signal, ...(headers && { headers }) });
    noteRequest('answered');
    if (!res.ok) return { kind: 'status', status: res.status };
    return { kind: 'data', data: await res.json() };
  } catch (err) {
    if (timedOut) return { kind: 'timeout' };
    if (err instanceof SyntaxError) return { kind: 'invalid' };
    // A request cancelled through the signal says nothing about the network.
    if (!signal?.aborted) noteRequest('unreachable');
    return { kind: 'offline' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
