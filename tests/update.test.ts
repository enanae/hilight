import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UPDATED_ELSEWHERE, UPDATE_LABEL, UPDATE_MESSAGE, watchForUpdate } from '../src/app/service-worker';
import { updateOffer } from '../src/app/offers';
import source from '../src/service-worker.js?raw';

type Listener = () => void;

/** A fake worker, registration and container, enough for watchForUpdate. */
function fakeWorker(state = 'installing') {
  const listeners: Listener[] = [];
  return {
    state,
    postMessage: vi.fn(),
    addEventListener: (_type: string, listener: Listener) => listeners.push(listener),
    become(next: string) {
      this.state = next;
      for (const listener of listeners) listener();
    },
  };
}
type FakeWorker = ReturnType<typeof fakeWorker>;

function fakes(waiting: FakeWorker | null, controlled: boolean) {
  const on: Record<string, Listener[]> = {};
  const add = (type: string, listener: Listener) => (on[type] ??= []).push(listener);
  const registration = { waiting, installing: null as FakeWorker | null, addEventListener: add };
  const container = { controller: controlled ? {} : null, addEventListener: add };
  const reload = vi.fn();
  watchForUpdate(registration as unknown as ServiceWorkerRegistration, container as unknown as ServiceWorkerContainer, reload);
  const fire = (type: string) => on[type]?.forEach((listener) => listener());
  return { registration, container, reload, fire };
}

beforeEach(() => {
  updateOffer.value = null;
});

describe('a new version of the app', () => {
  it('asks the other open tabs to reload once one tab moved to it, and not a page opened without a worker', () => {
    const { reload, fire } = fakes(null, true);
    fire('controllerchange');
    expect(updateOffer.value).toMatchObject({ message: UPDATED_ELSEWHERE, label: 'Reload' });
    expect(reload).not.toHaveBeenCalled();
    updateOffer.value?.run();
    expect(reload).toHaveBeenCalledTimes(1);

    updateOffer.value = null;
    const first = fakes(null, false);
    first.fire('controllerchange');
    expect(updateOffer.value).toBeNull();
  });

  it('is offered when a worker is already waiting, and the page reloads once after the click', () => {
    const waiting = fakeWorker('installed');
    const { reload, fire } = fakes(waiting, true);
    expect(updateOffer.value).toMatchObject({ message: UPDATE_MESSAGE, label: UPDATE_LABEL });
    expect(UPDATE_MESSAGE).toBe('A new version of HiLight is ready.');
    expect(UPDATE_LABEL).toBe('Reload to update');
    expect(waiting.postMessage).not.toHaveBeenCalled();

    updateOffer.value?.run();
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'skip-waiting' });
    expect(reload).not.toHaveBeenCalled();
    fire('controllerchange');
    fire('controllerchange');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('is offered when a worker found later is installed while the page has a controller', () => {
    const { registration, reload, fire } = fakes(null, true);
    expect(updateOffer.value).toBeNull();
    const worker = fakeWorker();
    registration.installing = worker;
    fire('updatefound');
    expect(updateOffer.value).toBeNull();
    worker.become('installed');
    expect(updateOffer.value?.message).toBe(UPDATE_MESSAGE);
    fire('controllerchange');
    expect(reload).not.toHaveBeenCalled();
  });

  it('is not offered on the first install, and the first worker taking control reloads nothing', () => {
    const { registration, reload, fire } = fakes(null, false);
    const worker = fakeWorker();
    registration.installing = worker;
    fire('updatefound');
    worker.become('installed');
    expect(updateOffer.value).toBeNull();
    fire('controllerchange');
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('the worker', () => {
  it('takes over when the page asks it to skip waiting, and not for other messages', () => {
    const listeners: Record<string, (event: unknown) => void> = {};
    const self = {
      location: { href: 'https://example.test/hilight/sw.js' },
      addEventListener: (type: string, listener: (event: unknown) => void) => (listeners[type] = listener),
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn() },
    };
    new Function('self', source)(self);
    listeners.message?.({ data: { type: 'other' } });
    listeners.message?.({ data: null });
    expect(self.skipWaiting).not.toHaveBeenCalled();
    listeners.message?.({ data: { type: 'skip-waiting' } });
    expect(self.skipWaiting).toHaveBeenCalledTimes(1);
  });
});
