import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { useRef } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { useFoldOnScroll } from '../src/app/components/vocab/use-fold';

function List({ resetKey = 'a' }: { resetKey?: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [folded] = useFoldOnScroll(scroller, true, resetKey);
  return (
    <div ref={scroller} data-testid="list" data-folded={String(folded)}>
      rows
    </div>
  );
}

function scrollTo(list: HTMLElement, top: number, own: boolean): void {
  if (own) fireEvent.wheel(list);
  list.scrollTop = top;
  fireEvent.scroll(list);
}

afterEach(cleanup);

describe('the bars fold while the list scrolls (VT17)', () => {
  it('folds on the reader’s own scroll down, and opens again on any scroll up', () => {
    render(<List />);
    const list = screen.getByTestId('list');
    scrollTo(list, 200, true);
    expect(list.dataset.folded).toBe('true');
    scrollTo(list, 180, false);
    expect(list.dataset.folded).toBe('false');
  });

  it('stays open when the list is scrolled for the reader, or only a little way down', () => {
    render(<List />);
    const list = screen.getByTestId('list');
    scrollTo(list, 300, false);
    expect(list.dataset.folded).toBe('false');
    cleanup();
    render(<List />);
    const near = screen.getByTestId('list');
    scrollTo(near, 30, true);
    expect(near.dataset.folded).toBe('false');
  });

  it('opens again for another list', () => {
    const { rerender } = render(<List resetKey="a" />);
    const list = screen.getByTestId('list');
    scrollTo(list, 200, true);
    expect(list.dataset.folded).toBe('true');
    rerender(<List resetKey="b" />);
    expect(screen.getByTestId('list').dataset.folded).toBe('false');
  });
});
