/**
 * A small Chrome DevTools Protocol client over one WebSocket (Node 22's
 * global WebSocket). Pages are reached through flattened sessions: a message
 * for a page carries its sessionId, so one connection serves the browser and
 * every tab.
 */

export class CdpError extends Error {}

/** How much of an unanswered command is shown: enough to find it in the test. */
const SHOWN_PARAMS = 300;

export class Connection {
  /** @param {string} url the browser's webSocketDebuggerUrl */
  static async open(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', () => reject(new CdpError(`could not connect to ${url}`)), { once: true });
    });
    return new Connection(socket);
  }

  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    /** id -> { resolve, reject, method, params, sentAt } */
    this.pending = new Map();
    /** `${sessionId}|${method}` -> Set of handlers; sessionId '' is the browser. */
    this.handlers = new Map();
    this.closed = false;
    socket.addEventListener('message', (event) => this.receive(JSON.parse(String(event.data))));
    socket.addEventListener('close', () => {
      this.closed = true;
      for (const { reject, method } of this.pending.values()) reject(new CdpError(`${method}: the connection closed`));
      this.pending.clear();
    });
  }

  receive(message) {
    if (message.id !== undefined) {
      const call = this.pending.get(message.id);
      if (!call) return;
      this.pending.delete(message.id);
      if (message.error) call.reject(new CdpError(`${call.method}: ${message.error.message}${message.error.data ? ` (${message.error.data})` : ''}`));
      else call.resolve(message.result);
      return;
    }
    const key = `${message.sessionId ?? ''}|${message.method}`;
    for (const handler of this.handlers.get(key) ?? []) {
      try {
        handler(message.params);
      } catch (error) {
        console.error(`[cdp] handler for ${message.method} threw:`, error);
      }
    }
  }

  /** Send a command; resolves with its result. */
  send(method, params = {}, sessionId = undefined) {
    if (this.closed) return Promise.reject(new CdpError(`${method}: the connection is closed`));
    const id = this.nextId++;
    const message = { id, method, params };
    if (process.env.E2E_DEBUG) console.log(`[cdp] ${Date.now() % 100000} → ${method} ${JSON.stringify(params).slice(0, 120)}`);
    if (sessionId) message.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method, params, sentAt: Date.now() });
      this.socket.send(JSON.stringify(message));
    });
  }

  /** The commands sent since `started` that the browser has not answered, one line each: where a test hangs. */
  unanswered(started) {
    const waiting = [...this.pending.values()].filter(({ sentAt }) => sentAt >= started);
    return waiting.map(({ method, params, sentAt }) => {
      const seconds = Math.round((Date.now() - sentAt) / 1000);
      return `${method} (sent ${seconds} s ago): ${JSON.stringify(params).slice(0, SHOWN_PARAMS)}`;
    });
  }

  /** Subscribe to an event; returns a function that unsubscribes. */
  on(method, handler, sessionId = '') {
    const key = `${sessionId}|${method}`;
    if (!this.handlers.has(key)) this.handlers.set(key, new Set());
    this.handlers.get(key).add(handler);
    return () => this.handlers.get(key)?.delete(handler);
  }

  /** The next event of this kind that passes `test`, or a rejection after `timeout` ms. */
  once(method, { sessionId = '', test = () => true, timeout = 10_000 } = {}) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new CdpError(`no ${method} event within ${timeout} ms`));
      }, timeout);
      const off = this.on(
        method,
        (params) => {
          if (!test(params)) return;
          clearTimeout(timer);
          off();
          resolve(params);
        },
        sessionId,
      );
    });
  }

  /** A view of this connection bound to one session. */
  session(sessionId) {
    return {
      sessionId,
      send: (method, params) => this.send(method, params, sessionId),
      on: (method, handler) => this.on(method, handler, sessionId),
      once: (method, options = {}) => this.once(method, { ...options, sessionId }),
    };
  }

  close() {
    if (!this.closed) this.socket.close();
  }
}
