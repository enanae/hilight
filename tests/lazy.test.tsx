import { cleanup, render, screen, waitFor } from '@testing-library/preact';
import { render as preactRender } from 'preact';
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

/** Long enough for each part's turn: they are fetched one after another, those of the tests before included. */
const EVERY_PART_MS = 120_000;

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

  it('calls onFail when the code cannot be fetched, and tries again when wanted again while mounted', async () => {
    const load = vi.fn<() => Promise<typeof Hello>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(Hello);
    const Lazy = lazyComponent(load);
    const onFail = vi.fn();
    const { rerender } = render(<Lazy when name="A" onFail={onFail} />);
    await waitFor(() => expect(onFail).toHaveBeenCalledOnce());
    // The caller resets what asked for the part; a later request fetches again.
    rerender(<Lazy when={false} name="A" onFail={onFail} />);
    expect(screen.queryByText('Hello A')).toBeNull();
    rerender(<Lazy when name="A" onFail={onFail} />);
    expect(await screen.findByText('Hello A')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shows a dialog frame with its title and close button while the code is on its way, then the dialog', async () => {
    let arrive: (c: typeof Hello) => void = () => {};
    const load = vi.fn(() => new Promise<typeof Hello>((resolve) => (arrive = resolve)));
    const onClose = vi.fn();
    const Lazy = lazyComponent(load, { frame: { title: 'Settings', onClose } });
    const { container } = render(<Lazy name="Ane" />);
    const frame = container.querySelector('dialog.modal-frame');
    expect(frame?.querySelector('h2')?.textContent).toBe('Settings');
    expect(frame?.querySelectorAll('.hl-ph-line').length).toBeGreaterThan(0);
    expect(frame?.textContent).toContain('Loading');
    screen.getByRole('button', { name: 'Close' }).click();
    expect(onClose).toHaveBeenCalledOnce();
    arrive(Hello);
    expect(await screen.findByText('Hello Ane')).toBeTruthy();
    expect(container.querySelector('dialog.modal-frame')).toBeNull();
  });

  it('preloads the code of every lazy part when the browser is idle', async () => {
    const load = vi.fn(async () => Hello);
    lazyComponent(load);
    vi.useFakeTimers();
    preloadLazyParts();
    await vi.advanceTimersByTimeAsync(EVERY_PART_MS);
    vi.useRealTimers();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("shows the part when its code arrives after its frame is drawn but before the frame's effects run (a preload landing then)", async () => {
    let arrive: (c: typeof Hello) => void = () => {};
    const load = vi.fn(() => new Promise<typeof Hello>((resolve) => (arrive = resolve)));
    const Lazy = lazyComponent(load, { frame: { title: 'Sort words', onClose: () => {} } });
    // The code is already on its way (as the idle preload starts it) when the part is first drawn.
    await lazyLoadersStart();
    const box = document.createElement('div');
    document.body.append(box);
    // Drawn outside act: its effects wait for the next frame, as in the browser.
    preactRender(<Lazy name="Ane" />, box);
    expect(box.querySelector('dialog.modal-frame')).not.toBeNull();
    arrive(Hello);
    await Promise.resolve();
    await waitFor(() => expect(box.textContent).toContain('Hello Ane'));
    preactRender(null, box);
    box.remove();
  });
});

/** Starts every registered loader, as the idle preload does. */
async function lazyLoadersStart(): Promise<void> {
  vi.useFakeTimers();
  preloadLazyParts();
  await vi.advanceTimersByTimeAsync(EVERY_PART_MS);
  vi.useRealTimers();
}
