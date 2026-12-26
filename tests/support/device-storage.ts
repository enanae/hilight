/**
 * A device's Cache API and network for tests of downloads: answers can be held back, cut off or refused, and the
 * device can run out of room. What is stored stays readable by URL, so a test can say what a download left behind.
 */
import { vi } from 'vitest';

const urlOf = (request: RequestInfo | URL): string => new URL(request instanceof Request ? request.url : String(request), location.href).href;

export interface StoredFile {
  bytes: Uint8Array;
  headers: Headers;
}

export class DeviceCache {
  readonly entries = new Map<string, StoredFile>();
  /** URLs containing one of these are refused for want of room. */
  noRoomFor: string[] = [];

  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    const hit = this.entries.get(urlOf(request));
    return hit && new Response(hit.bytes as BodyInit, { headers: hit.headers });
  }
  async put(request: RequestInfo | URL, response: Response): Promise<void> {
    const url = urlOf(request);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (this.noRoomFor.some((part) => url.includes(part))) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    this.entries.set(url, { bytes, headers: new Headers(response.headers) });
  }
  async delete(request: RequestInfo | URL): Promise<boolean> {
    return this.entries.delete(urlOf(request));
  }
  async keys(): Promise<Request[]> {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
}

export class Device {
  readonly caches = new Map<string, DeviceCache>();
  /** The site's files, by the end of their URL. */
  readonly site = new Map<string, Uint8Array>();
  readonly requests: string[] = [];
  offline = false;
  /** Requests whose URL ends with a key wait for its promise before they are answered. */
  readonly held = new Map<string, Promise<void>>();

  cache(name: string): DeviceCache {
    let cache = this.caches.get(name);
    if (!cache) this.caches.set(name, (cache = new DeviceCache()));
    return cache;
  }

  stored(name: string): string[] {
    return [...(this.caches.get(name)?.entries.keys() ?? [])].sort();
  }

  /** Hold back the answers to requests ending in `file`; the function given lets them through. */
  hold(file: string): () => void {
    let letThrough = () => {};
    this.held.set(file, new Promise((resolve) => (letThrough = resolve)));
    return () => {
      this.held.delete(file);
      letThrough();
    };
  }

  private async answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = urlOf(input);
    this.requests.push(url);
    const held = [...this.held].find(([file]) => url.endsWith(file))?.[1];
    if (held) await held;
    init?.signal?.throwIfAborted();
    if (this.offline) throw new TypeError('Failed to fetch');
    const bytes = [...this.site].find(([file]) => url.endsWith(file))?.[1];
    return bytes ? new Response(bytes as BodyInit, { headers: { 'Content-Length': String(bytes.length) } }) : new Response('', { status: 404 });
  }

  /** Put this device in the place of the browser's caches and network, until vi.unstubAllGlobals(). */
  use(): this {
    vi.stubGlobal('caches', {
      open: async (name: string) => this.cache(name),
      has: async (name: string) => this.caches.has(name),
      keys: async () => [...this.caches.keys()],
      delete: async (name: string) => this.caches.delete(name),
    });
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => this.answer(input, init)));
    return this;
  }
}
