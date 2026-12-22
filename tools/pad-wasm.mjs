/**
 * A copy of a WebAssembly module with its largest functions padded with no-op instructions up to `padTo` bytes.
 * WebKit bug 304810 (https://bugs.webkit.org/show_bug.cgi?id=304810): Safari's optimising compiler can take very large
 * amounts of memory on very large functions, and leaves functions past its size limit to its plainer compiler. Kiwi,
 * the Korean pack, has one function of 57 KB; padded to 160,000 bytes, a long Korean book peaked at 539 MB in the
 * iPhone simulator instead of 936 MB (22 Dec 2026). Padding changes no behaviour: the no-ops come just before the
 * function's final `end`. Used by the build (padded-wasm-plugin.ts) and the iPhone probe (tools/ios-probe/server.mjs).
 */
const CODE_SECTION = 10;
const NOP = 0x01;
const END = 0x0b;

function readLeb(bytes, at) {
  let value = 0;
  let shift = 0;
  for (;;) {
    const byte = bytes[at++];
    value += (byte & 0x7f) * 2 ** shift;
    shift += 7;
    if (byte < 0x80) return { value, at };
  }
}

function leb(value) {
  const out = [];
  do {
    let byte = value % 128;
    value = Math.floor(value / 128);
    if (value > 0) byte |= 0x80;
    out.push(byte);
  } while (value > 0);
  return Uint8Array.from(out);
}

const joined = (parts) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

/** Pads every function body of at least `over` bytes to `padTo` bytes. Returns the new module and the bodies padded. */
export function padLargeFunctions(module, { over = 40_000, padTo = 160_000 } = {}) {
  const bytes = new Uint8Array(module);
  const parts = [bytes.subarray(0, 8)];
  const padded = [];
  let at = 8;
  while (at < bytes.length) {
    const id = bytes[at];
    const size = readLeb(bytes, at + 1);
    const start = size.at;
    const end = start + size.value;
    if (id !== CODE_SECTION) {
      parts.push(bytes.subarray(at, end));
    } else {
      const count = readLeb(bytes, start);
      const bodies = [leb(count.value)];
      let body = count.at;
      for (let i = 0; i < count.value; i++) {
        const length = readLeb(bytes, body);
        const code = bytes.subarray(length.at, length.at + length.value);
        if (code.length >= over && code.length < padTo && code[code.length - 1] === END) {
          const grown = new Uint8Array(padTo).fill(NOP);
          grown.set(code.subarray(0, code.length - 1), 0);
          grown[padTo - 1] = END;
          bodies.push(leb(padTo), grown);
          padded.push({ index: i, from: code.length });
        } else {
          bodies.push(bytes.subarray(body, length.at + length.value));
        }
        body = length.at + length.value;
      }
      const content = joined(bodies);
      parts.push(Uint8Array.of(CODE_SECTION), leb(content.length), content);
    }
    at = end;
  }
  return { module: joined(parts), padded };
}
