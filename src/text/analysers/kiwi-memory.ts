/**
 * What Kiwi's WebAssembly memory comes to once it is built with the KNLM model and has split text: 278 MB, measured
 * by counting its growth (22 Dec 2026). Some room on top, so that splitting long texts does not grow it again.
 */
export const KIWI_MEMORY_BYTES = 300 * 1024 * 1024;
const PAGE_BYTES = 64 * 1024;

/**
 * Kiwi starts with 16 MB of WebAssembly memory and grows it eight times while it is built, up to 278 MB. Where a
 * browser cannot grow memory in place (Safari on an iPhone), each growth makes a new, larger copy, and the copies
 * before it stay until they are collected: Kiwi took about 650 MB of an iPhone's page memory against 280 MB in Chrome
 * (22 Dec 2026). So its first growth goes straight to the full size, and nothing is copied again. Only Kiwi's memory
 * grows in this worker.
 */
export function growStraightToFullSize(memory: Pick<typeof WebAssembly.Memory.prototype, 'grow' | 'buffer'> = WebAssembly.Memory.prototype, fullBytes = KIWI_MEMORY_BYTES): void {
  const grow = memory.grow;
  let grown = false;
  memory.grow = function (this: WebAssembly.Memory, pages: number): number {
    if (grown) return grow.call(this, pages);
    grown = true;
    const wanted = Math.ceil(Math.max(0, fullBytes - this.buffer.byteLength) / PAGE_BYTES);
    return grow.call(this, Math.max(pages, wanted));
  };
}
