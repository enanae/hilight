import { act, render } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import { useAnswer } from '../src/app/use-answer';

/** An answer that comes when the test says so, and what it was asked with. */
function later<T>() {
  const asked: { signal: AbortSignal; answer(is: T): Promise<void>; fail(error: Error): Promise<void> }[] = [];
  const ask = (signal: AbortSignal) =>
    new Promise<T>((resolve, reject) => {
      asked.push({ signal, answer: (is) => act(async () => resolve(is)), fail: (error) => act(async () => reject(error)) });
    });
  return { asked, ask };
}

/** Everything the part showed, one entry for each time it was drawn. */
function drawing<P extends object>(useShown: (props: P) => string | undefined) {
  const shown: (string | undefined)[] = [];
  function Part(props: P): null {
    shown.push(useShown(props));
    return null;
  }
  return { Part, shown };
}

describe('useAnswer', () => {
  it('never shows the answer about something else, not for one drawing', async () => {
    const { asked, ask } = later<string>();
    const { Part, shown } = drawing(({ word }: { word: string }) => useAnswer({ about: [word], ask }));
    const { rerender } = render(<Part word="casa" />);
    await asked[0]!.answer('house');
    expect(shown.at(-1)).toBe('house');
    shown.length = 0;
    rerender(<Part word="perro" />);
    expect(shown).toEqual([undefined]);
    await asked[1]!.answer('dog');
    expect(shown.at(-1)).toBe('dog');
  });

  it('leaves out an answer that comes after the next question, and tells the search to stop', async () => {
    const { asked, ask } = later<string>();
    const { Part, shown } = drawing(({ word }: { word: string }) => useAnswer({ about: [word], ask }));
    const { rerender } = render(<Part word="casa" />);
    rerender(<Part word="perro" />);
    expect(asked[0]!.signal.aborted).toBe(true);
    await asked[1]!.answer('dog');
    await asked[0]!.answer('house');
    expect(shown.at(-1)).toBe('dog');
  });

  it('has an answer that needs no waiting before the screen is drawn', () => {
    const { Part, shown } = drawing(() => useAnswer({ about: ['casa'], ask: () => 'house' }));
    act(() => void render(<Part />));
    expect(shown.at(-1)).toBe('house');
  });

  it('shows what is known in the first drawing, and asks nothing', () => {
    const ask = vi.fn(() => 'looked up');
    const { Part, shown } = drawing(() => useAnswer({ about: ['casa'], known: 'house', ask }));
    render(<Part />);
    expect(shown).toEqual(['house']);
    expect(ask).not.toHaveBeenCalled();
  });

  it('keeps the answer while the same thing is asked again', async () => {
    const { asked, ask } = later<string>();
    const { Part, shown } = drawing(({ levels }: { levels: number }) => useAnswer({ about: ['part 3'], again: [levels], ask }));
    const { rerender } = render(<Part levels={1} />);
    await asked[0]!.answer('12 words');
    rerender(<Part levels={2} />);
    expect(shown.at(-1)).toBe('12 words');
    await asked[1]!.answer('11 words');
    expect(shown.at(-1)).toBe('11 words');
  });

  it('asks once for all drawings with the same question', async () => {
    const ask = vi.fn(async () => 'house');
    const { Part } = drawing(() => useAnswer({ about: ['es', 'casa'], ask: () => ask() }));
    const { rerender } = render(<Part />);
    await act(async () => rerender(<Part />));
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('shows nothing while there is nothing to ask', async () => {
    const { Part, shown } = drawing(({ isOpen }: { isOpen: boolean }) => useAnswer({ about: ['casa'], ask: isOpen ? () => 'house' : null }));
    const { rerender } = render(<Part isOpen />);
    await act(async () => {});
    rerender(<Part isOpen={false} />);
    expect(shown.at(-1)).toBeUndefined();
  });

  it('begins long work once the screen is drawn', () => {
    const order: string[] = [];
    function Part(): null {
      useAnswer({ about: [], isLong: true, ask: () => order.push('long') });
      useAnswer({ about: [], ask: () => order.push('short') });
      return null;
    }
    act(() => void render(<Part />));
    expect(order).toEqual(['short', 'long']);
  });
});
