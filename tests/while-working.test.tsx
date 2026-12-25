/** A button keeps its pressed look until the work it started is over (src/app/while-working.ts). */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pressedFirst, whileWorking } from '../src/app/while-working';

afterEach(cleanup);

const busy = () => screen.getByRole('button').getAttribute('aria-busy');

/** Work that ends when told to. */
function work(): { promise: Promise<void>; end(): void } {
  let end = () => {};
  const promise = new Promise<void>((resolve) => (end = resolve));
  return { promise, end };
}

describe('a button that starts work', () => {
  it('looks pressed from the press until the work is over', async () => {
    const saving = work();
    render(<button onClick={whileWorking(() => saving.promise)}>Save</button>);
    fireEvent.click(screen.getByRole('button'));
    expect(busy()).toBe('true');
    saving.end();
    await vi.waitFor(() => expect(busy()).toBeNull());
  });

  it('takes a second press meanwhile, and looks pressed until both are over', async () => {
    const saves = [work(), work()];
    let presses = 0;
    render(<button onClick={whileWorking(() => saves[presses++]!.promise)}>Save</button>);
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByRole('button'));
    saves[0]!.end();
    await saves[0]!.promise;
    await Promise.resolve();
    expect(busy()).toBe('true');
    saves[1]!.end();
    await vi.waitFor(() => expect(busy()).toBeNull());
  });

  it('shows nothing extra for work that ends at once', () => {
    render(<button onClick={whileWorking(() => 'done')}>Save</button>);
    fireEvent.click(screen.getByRole('button'));
    expect(busy()).toBeNull();
  });

  it('loses the look when it is drawn as another button meanwhile', async () => {
    const saving = work();
    function TryAgain() {
      const [trying, setTrying] = useState(false);
      const run = () => (setTrying(true), saving.promise);
      return <button onClick={whileWorking(run)}>{trying ? 'Cancel' : 'Try again'}</button>;
    }
    render(<TryAgain />);
    fireEvent.click(screen.getByRole('button'));
    await screen.findByText('Cancel');
    await vi.waitFor(() => expect(busy()).toBeNull());
    saving.end();
  });
});

describe('a button whose work keeps the whole page busy', () => {
  it('looks pressed before the work begins', async () => {
    const lookedPressed: (string | null)[] = [];
    render(<button onClick={pressedFirst(() => lookedPressed.push(busy()))}>Split</button>);
    fireEvent.click(screen.getByRole('button'));
    expect(lookedPressed).toEqual([]);
    expect(busy()).toBe('true');
    await vi.waitFor(() => expect(lookedPressed).toEqual(['true']));
    await vi.waitFor(() => expect(busy()).toBeNull());
  });

  it('does the work once when pressed twice before it is over, and again after that', async () => {
    const work = vi.fn();
    render(<button onClick={pressedFirst(work)}>Split</button>);
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByRole('button'));
    await vi.waitFor(() => expect(busy()).toBeNull());
    expect(work).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button'));
    await vi.waitFor(() => expect(work).toHaveBeenCalledTimes(2));
  });
});
