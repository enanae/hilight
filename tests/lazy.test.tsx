import { cleanup, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lazyComponent, preloadLazyParts } from '../src/app/lazy';
import { toasts } from '../src/app/state';

beforeEach(() => {
  toasts.value = [];
});
afterEach(cleanup);

function Hello({ name }: { name: string }) {
  return <p>Hello {name}</p>;
}

describe('lazyComponent', () => {
  it('renders nothing and fetches nothing until it is wanted, then renders with its props and stays', async () => {
    const load = vi.fn(async () => Hello);
    const Lazy = lazyComponent(load);
    const { rerender } = render(<Lazy when={false} name="Ane" />);
    expect(load).not.toHaveBeenCalled();
    rerender(<Lazy when name="Ane" />);
    expect(await screen.findByText('Hello Ane')).toBeTruthy();
    rerender(<Lazy when={false} name="Ane" />);
    expect(screen.getByText('Hello Ane')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('reports a failed load and tries again on the next use', async () => {
    const load = vi.fn<() => Promise<typeof Hello>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(Hello);
    const Lazy = lazyComponent(load);
    const first = render(<Lazy name="A" />);
    await waitFor(() => expect(toasts.value.length).toBe(1));
    first.unmount();
    render(<Lazy name="B" />);
    expect(await screen.findByText('Hello B')).toBeTruthy();
  });

  it('preloads the code of every lazy part when the browser is idle', async () => {
    const load = vi.fn(async () => Hello);
    lazyComponent(load);
    vi.useFakeTimers();
    preloadLazyParts();
    await vi.advanceTimersByTimeAsync(1500);
    vi.useRealTimers();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
