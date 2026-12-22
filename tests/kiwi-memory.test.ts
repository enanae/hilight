import { describe, expect, it } from 'vitest';
import { growStraightToFullSize } from '../src/text/analysers/kiwi-memory';

const PAGE = 64 * 1024;

/** A stand-in for WebAssembly memory that records each growth asked of it. */
function memoryOf(bytes: number) {
  const grown: number[] = [];
  const memory = {
    buffer: { byteLength: bytes } as ArrayBuffer,
    grow(pages: number) {
      grown.push(pages);
      const before = memory.buffer.byteLength / PAGE;
      memory.buffer = { byteLength: memory.buffer.byteLength + pages * PAGE } as ArrayBuffer;
      return before;
    },
  };
  return { memory, grown };
}

describe("Kiwi's memory", () => {
  it('grows straight to its full size the first time it grows', () => {
    const { memory, grown } = memoryOf(16 * 1024 * 1024);
    growStraightToFullSize(memory, 300 * 1024 * 1024);
    memory.grow(10);
    expect(memory.buffer.byteLength).toBe(300 * 1024 * 1024);
    expect(grown).toEqual([(284 * 1024 * 1024) / PAGE]);
  });

  it('grows as asked after that, and by as much as asked when that is more', () => {
    const { memory, grown } = memoryOf(16 * 1024 * 1024);
    growStraightToFullSize(memory, 300 * 1024 * 1024);
    memory.grow(8000);
    memory.grow(5);
    expect(grown).toEqual([8000, 5]);
  });
});
