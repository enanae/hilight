import { cleanup, render as renderPart, screen, waitFor } from '@testing-library/preact';
import { render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PART_FAILED, PartGuard } from '../src/app/components/PartGuard';
import { actionToast } from '../src/app/state';

function Broken(): never {
  throw new Error('drawn wrong');
}

describe('a part of the screen that stops working', () => {
  const root = document.createElement('div');
  afterEach(() => {
    render(null, root);
    actionToast.value = null;
    vi.restoreAllMocks();
  });

  it('is left out, the rest stays, and the message line offers Reload', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.fn();
    const onFail = vi.fn();
    render(
      <div>
        <p id="rest">The book</p>
        <PartGuard name="Vocabulary" onFail={onFail} reload={reload}>
          <Broken />
        </PartGuard>
      </div>,
      root,
    );

    expect(root.querySelector('#rest')?.textContent).toBe('The book');
    expect(onFail).toHaveBeenCalledOnce();
    expect(actionToast.value?.message).toBe(PART_FAILED);
    actionToast.value?.run();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('draws a plain message with Reload where the message line itself failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.fn();
    render(
      <PartGuard name="The messages" plain reload={reload}>
        <Broken />
      </PartGuard>,
      root,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(root.querySelector('[role="alert"]')?.textContent).toContain(PART_FAILED);
    (root.querySelector('button') as HTMLButtonElement).click();
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('a part whose code is fetched later', () => {
  afterEach(cleanup);

  it('that stops working closes, and is drawn afresh at the next open', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { lazyComponent } = await import('../src/app/lazy');
    let breaks = true;
    const Part = lazyComponent(async () => () => {
      if (breaks) throw new Error('drawn wrong');
      return <p>Vocabulary</p>;
    });
    const onFail = vi.fn();
    const { rerender } = renderPart(<Part when onFail={onFail} />);
    await waitFor(() => expect(onFail).toHaveBeenCalledOnce());
    expect(actionToast.value?.message).toBe(PART_FAILED);

    breaks = false;
    rerender(<Part when={false} onFail={onFail} />);
    rerender(<Part when onFail={onFail} />);
    expect(await screen.findByText('Vocabulary')).toBeTruthy();
    actionToast.value = null;
  });
});
